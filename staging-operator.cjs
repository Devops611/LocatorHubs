// Exercises the staged API and UI. Only the board's clock is advanced for midnight cases.
const {chromium,_android}=require('playwright');
const assert=require('node:assert/strict');
const {email,password,fixture,saturday,cleanup}=require('./staging-operator-fixture.cjs');
(async()=>{
  let browser,device;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    let page;
    if(process.env.ANYDOOR_ANDROID_TEST){
      const serial=process.env.ANYDOOR_ANDROID_SERIAL || '127.0.0.1:5569';
      device=(await _android.devices()).find(candidate=>candidate.serial()===serial);
      assert.ok(device,'Connect the staging Android device through ADB: '+serial);
      page=await (await device.webView({pkg:'qa.anydoor.operator',timeout:15000})).page();
      await page.context().clearCookies();
    }else{
      page=await browser.newPage({ignoreHTTPSErrors:true,timezoneId:'America/Chicago'});
    }
    const midnight=Date.parse(saturday+'T00:00:00+03:00')+86400000;
    let clock=midnight-4200, epoch=Date.now();
    function setClock(offset){clock=midnight+offset;epoch=Date.now()}
    let offline=false;
    await page.route('**/api/board',async route=>{
      if(offline)return route.abort();
      const response=await route.fetch();
      if(response.status()!==200)return route.fulfill({response});
      const board=await response.json();
      const real=Date.parse(board.server_now);
      const simulated=clock+Date.now()-epoch;
      board.server_now=new Date(simulated).toISOString();
      for(const s of board.shifts){
        for(const field of ['paused_until','resume_at']){
          if(s[field])s[field]=new Date(simulated+Date.parse(s[field])-real).toISOString();
        }
      }
      await route.fulfill({response,json:board});
    });
    await page.goto('https://localhost:8443');
    await page.getByLabel('Email',{exact:true}).fill(email);
    await page.getByLabel('Password',{exact:true}).fill(password);
    setClock(-5000);
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    const marker=page.getByTestId('sim-marker');
    await page.getByText('Waiting for an assigned shift.').waitFor();
    await marker.waitFor({timeout:8000});
    const first=await marker.getAttribute('cy');
    await page.waitForTimeout(2400);
    assert.ok(Number(await marker.getAttribute('cy'))<Number(first));
    await page.getByText('Waiting for an assigned shift.').waitFor({timeout:7000});
    assert.equal(await marker.count(),0);
    fixture(`db.execute("UPDATE shifts SET ends='00:00:30' WHERE org=(SELECT id FROM organizations WHERE name=%s)",(email,))`);
    setClock(3000);
    await page.reload();
    await marker.waitFor();
    await page.getByRole('button',{name:'Pause for 30 minutes'}).click();
    await page.getByText('Simulation paused · Night shift').waitFor();
    assert.equal(await marker.count(),0);
    await page.getByRole('button',{name:'Resume simulation'}).click();
    await marker.waitFor();
    const resumedDistance=Number(await marker.getAttribute('data-distance'));
    await page.waitForFunction(distance=>Number(document.querySelector('[data-testid="sim-marker"]')?.dataset.distance)>distance+1,resumedDistance);
    fixture(`
uid=db.execute("SELECT id FROM members WHERE email=%s",(email,)).fetchone()["id"]
db.execute("DELETE FROM shift_pauses WHERE member=%s",(uid,))
db.execute("UPDATE licenses SET expires=expires-1 WHERE member=%s",(uid,))
`);
    setClock(-1700);
    await page.reload();
    await marker.waitFor();
    await page.getByText('Simulation stopped · no active license.').waitFor({timeout:5000});
    assert.equal(await marker.count(),0);
    console.log('PASS: automatic start, Qatar midnight marker movement, shift end, Pause, Resume and license midnight cutoff.');

    const manager=await browser.newContext({ignoreHTTPSErrors:true});
    const api=manager.request;
    const base='https://localhost:8443/api/';
    const headers={Origin:'https://localhost:8443'};
    async function post(path,data,status){
      const response=await api.post(base+path,{data,headers});
      assert.equal(response.status(),status,await response.text());
      return response.json();
    }
    await post('login',{email:'manager-'+email,password},200);
    const team=await (await api.get(base+'board')).json();
    const member=team.members.find(m=>m.email===email).id;
    const night=team.presets[0].id;
    await post('presets',{name:'Morning route',points:[[25.29,51.53],[25.28,51.53]]},201);
    const morning=(await (await api.get(base+'board')).json()).presets.find(p=>p.name==='Morning route').id;
    const days=[6,7,1,2,3,4];
    const personal={name:'Morning',member,preset:morning,days,starts:'08:00',ends:'12:00'};
    const teamShift={...personal,name:'Team overlap',member:null,preset:night,starts:'08:00',ends:'18:00'};
    const overlap=await post('shifts',teamShift,201);
    const morningShift=await post('shifts',personal,201);
    await post('shifts',{...personal,name:'Afternoon',starts:'13:00',ends:'18:00'},201);
    setClock(8*3600000+5000-86400000);
    const routeName=name=>page.getByRole('heading',{name:name+' · Simulation',exact:true});
    await routeName('Morning route').waitFor();
    const distance=Number(await marker.getAttribute('data-distance'));
    await page.evaluate(()=>{
      const original=Date.now;
      Date.now=()=>original()-86400000;
    });
    await page.waitForFunction(before=>Number(document.querySelector('[data-testid=sim-marker]')?.dataset.distance)>before+1,distance);
    await post('shifts/'+morningShift.id+'/update',{...personal,preset:night},200);
    await routeName('Night route').waitFor({timeout:12000});
    await post('shifts/'+morningShift.id+'/update',personal,200);
    await routeName('Morning route').waitFor({timeout:12000});
    setClock(12.5*3600000-86400000);
    await routeName('Night route').waitFor();
    await post('shifts/'+overlap.id+'/update',{...teamShift,ends:'12:00'},200);
    await page.getByText('Waiting for an assigned shift.').waitFor();
    assert.equal(await marker.count(),0);
    setClock(13*3600000+5000-86400000);
    await routeName('Morning route').waitFor();
    setClock(18*3600000+5000-86400000);
    await page.getByText('Waiting for an assigned shift.').waitFor();
    assert.equal(await marker.count(),0);
    setClock(8*3600000+5000-86400000);
    await marker.waitFor();
    offline=true;
    await page.getByText(/Simulation stopped · last sync/).waitFor({timeout:22000});
    assert.equal(await marker.count(),0);
    offline=false;
    await marker.waitFor({timeout:12000});
    console.log('PASS: Saturday split shifts, overlap priority, Manager route update without reload, clock rollback, stale sync and recovery.');
  } finally{
    if(browser)await browser.close();
    if(device)await device.close();
    cleanup();
  }
})().catch(e=>{console.error(e);process.exitCode=1});
