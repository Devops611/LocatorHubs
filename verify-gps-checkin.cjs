const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {accounts}=JSON.parse(fs.readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,''));

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    async function login(role,options={}){
      const page=await browser.newPage({ignoreHTTPSErrors:true,...options});
      await page.goto('https://localhost:8443/');
      await page.getByLabel('Email',{exact:true}).fill(accounts[role].email);
      await page.getByLabel('Password',{exact:true}).fill(accounts[role].password);
      await page.getByRole('button',{name:'Sign in',exact:true}).click();
      return page;
    }
    const denied=await login('operator');
    await denied.getByRole('button',{name:'Get current location'}).click();
    await denied.getByText(/Location permission was denied/).waitFor();
    assert.equal(await denied.getByRole('button',{name:'Share GPS check-in'}).count(),0);
    await denied.close();

    const operator=await login('operator',{
      permissions:['geolocation'],geolocation:{latitude:25.2854,longitude:51.531,accuracy:12}
    });
    let posted=0;
    operator.on('request',req=>{if(req.method()==='POST'&&req.url().endsWith('/api/check-ins'))posted++});
    await operator.getByRole('button',{name:'Get current location'}).click();
    await operator.getByText('Preview · not shared yet',{exact:true}).waitFor();
    await operator.getByText(/25\.28540, 51\.53100 · ±12 m/).last().waitFor();
    assert.equal(posted,0);
    await operator.getByRole('button',{name:'Discard reading'}).click();
    assert.equal(posted,0);
    await operator.getByRole('button',{name:'Get current location'}).click();
    await operator.getByRole('button',{name:'Share GPS check-in'}).click();
    await operator.getByText('GPS check-in shared.').waitFor();
    assert.equal(posted,1);
    await operator.reload();
    await operator.getByText('Last shared check-in').waitFor();

    const manager=await login('manager');
    await manager.getByRole('link',{name:'GPS check-ins'}).click();
    const gpsList=manager.locator('section').filter({has:manager.getByRole('button',{name:'Refresh check-ins',exact:true})});
    const row=gpsList.locator('article').filter({hasText:accounts.operator.email});
    await row.getByText(/25\.28540, 51\.53100 · ±12 m/).waitFor();
    const status=await manager.evaluate(async()=> (await fetch('/api/check-ins',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({latitude:25.2854,longitude:51.531,accuracy_m:12,captured_at:new Date().toISOString()})
    })).status);
    assert.equal(status,403);
    await operator.getByRole('button',{name:'Withdraw shared check-in',exact:true}).click();
    await operator.getByRole('button',{name:'Keep check-in',exact:true}).click();
    await operator.getByText('Last shared check-in').waitFor();
    await operator.getByRole('button',{name:'Withdraw shared check-in',exact:true}).click();
    await operator.getByRole('button',{name:'Confirm withdrawal',exact:true}).click();
    await operator.getByText('Shared check-in withdrawn.').waitFor();
    await operator.getByText('Last shared check-in').waitFor({state:'hidden'});
    await manager.getByRole('button',{name:'Refresh check-ins',exact:true}).click();
    await row.waitFor({state:'hidden'});
    console.log('PASS: denied permission, discard, share, persistence, manager visibility and confirmed withdrawal.');
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
