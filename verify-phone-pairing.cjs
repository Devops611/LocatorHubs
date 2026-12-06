const {chromium,_android}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const demo=JSON.parse(fs.readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,''));

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  let androidDevice;
  try{
    async function login(role,userAgent,page){
      page=page||await browser.newPage({ignoreHTTPSErrors:true,userAgent});
      await page.goto('https://localhost:8443');
      const {email,password}=demo.accounts[role];
      await page.getByLabel('Email',{exact:true}).fill(email);
      await page.getByLabel('Password',{exact:true}).fill(password);
      await page.getByRole('button',{name:'Sign in'}).click();
      return page;
    }
    const manager=await login('manager');
    const nav=manager.getByRole("navigation",{name:"Portal navigation"});
    await nav.getByRole("link",{name:"Plans and licenses"}).click();
    const phoneName='Staging phone '+Date.now();
    await manager.getByLabel('Device name').fill(phoneName);
    await manager.getByRole('button',{name:'Create phone code'}).click();
    const field=manager.getByLabel('One-time phone code',{exact:false});
    await field.waitFor();
    const code=await field.inputValue();
    let androidPage;
    if(process.env.ANYDOOR_ANDROID_TEST){
      const devices=await _android.devices();
      const device=devices.find(d=>d.serial()==='127.0.0.1:5569');
      assert.ok(device,'Connect Windows ADB to the test emulator');
      androidDevice=device;
      const webview=await device.webView({pkg:'qa.anydoor.operator'});
      androidPage=await webview.page();
    }
    const operatorPage=androidPage||await browser.newPage({ignoreHTTPSErrors:true,userAgent:'AnyDoorOperator/1.0'});
    const mapLoaded=operatorPage.waitForResponse(response=>
      response.url().startsWith('https://tile.openstreetmap.org/')&&response.ok(),{timeout:20000})
      .then(()=>true,()=>false);
    const operator=await login('operator',undefined,operatorPage);
    await operator.getByLabel('One-time code').fill(code);
    await operator.getByRole('button',{name:'Connect phone'}).click();
    await operator.getByText('Phone connected',{exact:false}).waitFor();
    await nav.getByRole('link',{name:'Devices'}).click();
    const first=await operator.getByText('Phone connected',{exact:false}).innerText();
    const tile=operator.locator('svg image').first();
    await tile.waitFor({state:'attached'});
    assert.match(await tile.getAttribute('href'),/^https:\/\/tile\.openstreetmap\.org\//);
    await manager.getByRole('button',{name:'Refresh device status'}).click();
    const device=manager.locator('article').filter({hasText:phoneName}).filter({hasText:'Last contact'});
    await device.getByText(/Last contact/).waitFor();
    const before=await device.innerText();
    await operator.waitForFunction(previous=>Array.from(document.querySelectorAll('[role=status]'))
      .some(el=>el.textContent.includes('Phone connected')&&el.textContent!==previous),first,{timeout:25000});
    await manager.getByRole('button',{name:'Refresh device status'}).click();
    await manager.waitForFunction(({phoneName,before})=>Array.from(document.querySelectorAll('article'))
      .some(el=>el.innerText.includes(phoneName)&&el.innerText.includes("Last contact")&&el.innerText!==before),{phoneName,before});
    const replay=await operator.evaluate(async code=>(await fetch('/api/device/connect',
      {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})})).status,code);
    assert.equal(replay,403);
    if(!androidPage){
      await operator.context().grantPermissions(['geolocation']);
      await operator.context().setGeolocation({latitude:25.28541,longitude:51.53101,accuracy:9});
      await nav.getByRole('link',{name:'Map view'}).click();
      const liveMap=manager.getByRole('region',{name:'Live phone locations'});
      const marker=liveMap.getByTestId('live-gps-marker');
      await liveMap.getByText('No phones are sharing live GPS.').waitFor();
      await operator.getByRole('button',{name:'Start live GPS'}).click();
      await marker.waitFor({timeout:15000});
      await liveMap.getByText(/25\.28541, 51\.53101 · ±9 m/).waitFor();
      const deviceId=await marker.getAttribute('data-device');
      const x=await marker.getAttribute('cx');
      await operator.context().setGeolocation({latitude:25.28544,longitude:51.53110,accuracy:11});
      await liveMap.getByText(/25\.28544, 51\.53110 · ±11 m/).waitFor({timeout:18000});
      assert.equal(await marker.getAttribute('data-device'),deviceId);
      assert.notEqual(await marker.getAttribute('cx'),x);
      const restricted=await operator.evaluate(async ()=>(await fetch('/api/live-gps')).status);
      assert.equal(restricted,403);
      await operator.getByRole('button',{name:'Stop live GPS'}).click();
      await marker.waitFor({state:'detached',timeout:12000});
      await operator.getByText(/Phone connected/).waitFor();
      await operator.getByRole('button',{name:'Start live GPS'}).click();
      await marker.waitFor();
      await operator.route('**/live/stop',route=>route.abort());
      await operator.route('**/live/sample',route=>route.abort());
      const disconnected=Date.now();
      await operator.reload();
      await operator.getByRole('button',{name:'Start live GPS'}).waitFor();
      await marker.waitFor({state:'detached',timeout:55000});
      console.log('Lost connection: marker removed after '+(Date.now()-disconnected)+' ms; reopened app requires Start.');
      await nav.getByRole('link',{name:'Devices'}).click();
      await device.getByText(/Last contact/).waitFor();
      console.log('PASS: consent, same-device marker movement and accuracy, Operator read denied, Stop clears marker, heartbeat remains.');
    }
    manager.once('dialog',dialog=>dialog.accept());
    await device.getByRole('button',{name:'Revoke device'}).click();
    await device.getByText(/Revoked/).waitFor();
    const revokedHeartbeat=await operator.evaluate(async ()=>
      (await fetch('/api/device/app-heartbeat',{method:'POST'})).status);
    assert.equal(revokedHeartbeat,403);
    console.log('Road map server returned a tile: '+await mapLoaded);
    console.log('PASS: pairing, replay denied, two automatic heartbeats, Manager Last contact advanced, and revoked phone denied.');
  }finally{await browser.close();if(androidDevice)await androidDevice.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
