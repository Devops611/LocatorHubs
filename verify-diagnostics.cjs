const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const demo=JSON.parse(fs.readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,''));

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    for(const [role,account] of Object.entries(demo.accounts)){
      const page=await browser.newPage({ignoreHTTPSErrors:true});
      await page.goto('https://localhost:8443/#diagnostics');
      await page.getByLabel('Email',{exact:true}).fill(account.email);
      await page.getByLabel('Password',{exact:true}).fill(account.password);
      await page.getByRole('button',{name:'Sign in',exact:true}).click();
      const panel=page.getByRole('region',{name:'Portal diagnostics'});
      await panel.getByText('Ready',{exact:true}).waitFor();
      await panel.getByText(process.env.EXPECTED_APP_BUILD || 'diagnostics-staging',{exact:true}).waitFor();
      await panel.getByText('Web browser',{exact:true}).waitFor();
      if(role==='operator'){
        assert.match(await panel.innerText(),/Last operator sync[\s\S]+Qatar time/);
        assert.match(await panel.innerText(),/Simulation status/);
        assert.doesNotMatch(await panel.innerText(),/GPS check-in shared|25\.28540|31\.53100/);
      }
      await page.route('**/api/health',route=>route.fulfill({status:503,json:{detail:'Service temporarily unavailable'}}));
      await panel.getByRole('button',{name:'Check connection again'}).click();
      await panel.getByText('Unavailable',{exact:true}).waitFor();
      await page.unroute('**/api/health');
      await panel.getByRole('button',{name:'Check connection again'}).click();
      await panel.getByText('Ready',{exact:true}).waitFor();
      await page.close();
      console.log('Diagnostics ready, unavailable and recovery verified for '+role);
    }
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
