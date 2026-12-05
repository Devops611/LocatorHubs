// Runs against an installed debug APK and desktop Chrome. Only the board time is shifted.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const demoFile=process.env.ANYDOOR_PARITY_DEMO;
const demo=demoFile&&JSON.parse(fs.readFileSync(demoFile,'utf8').replace(/^\uFEFF/,''));
const {email,password,fixture,saturday,cleanup}=demo
  ? demo.accounts.operator
  : require('../staging-operator-fixture.cjs');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function androidSession(){
  const pages=await (await fetch('http://127.0.0.1:9228/json/list')).json();
  const target=pages.find(p=>p.url.startsWith('https://localhost:8443/'));
  assert.ok(target,'Android WebView must have the staging portal open');
  const endpoint=new URL(target.webSocketDebuggerUrl);
  endpoint.hostname='127.0.0.1';
  const ws=new WebSocket(endpoint);
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{ws.close();reject(Error('Android WebView connection timed out'))},10000);
    ws.onopen=()=>{clearTimeout(timer);resolve()};
    ws.onerror=()=>{clearTimeout(timer);reject(Error('Android WebView connection failed'))};
  });
  let sequence=0;
  const pending=new Map();
  ws.onmessage=event=>{
    const msg=JSON.parse(event.data);
    const task=pending.get(msg.id);
    if(!task)return;
    pending.delete(msg.id);
    if(msg.error)task.reject(Error(msg.error.message));else task.resolve(msg.result);
  };
  return {close:()=>ws.close(),send:(method,params={})=>new Promise((resolve,reject)=>{
    const id=++sequence;
    const timer=setTimeout(()=>{
      pending.delete(id);
      reject(Error('Android WebView command timed out: '+method));
    },12000);
    pending.set(id,{resolve:value=>{clearTimeout(timer);resolve(value)},reject:error=>{clearTimeout(timer);reject(error)}});
    ws.send(JSON.stringify({id,method,params}));
  })};
}
async function evaluate(session,expression){
  const reply=await session.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(reply.exceptionDetails)throw Error(reply.exceptionDetails.text);
  return reply.result.value;
}
async function until(check,timeout=18000){
  const deadline=Date.now()+timeout;
  while(Date.now()<deadline){if(await check())return;await sleep(150)}
  throw Error('Timed out: '+check.toString());
}
// Use the very same offset on both clients and preserve all database data and API authorization.
function clockHarness(){
  const original=window.fetch;
  window.fetch=async(...args)=>{
    const response=await original(...args);
    if(!response.ok||new URL(response.url).pathname!=='/api/board')return response;
    const board=await response.json();
    const offset=Number(sessionStorage.getItem('testOffset'));
    const shift=date=>new Date(Date.parse(date)+offset).toISOString();
    board.server_now=shift(board.server_now);
    for(const s of board.shifts)for(const k of ['resume_at','paused_until'])if(s[k])s[k]=shift(s[k]);
    return new Response(JSON.stringify(board),{headers:{'content-type':'application/json'}});
  };
}
const marker=`(()=>{const m=document.querySelector('[data-testid=sim-marker]');return m&&[+m.dataset.distance,+m.dataset.lat,+m.dataset.lon]})()`;
async function login(session){
  await until(()=>evaluate(session,"!!document.querySelector('input[name=email]')"));
  await evaluate(session,`(()=>{
    for(const [name,value] of Object.entries(${JSON.stringify({email,password})})){
      const el=document.querySelector('input[name='+name+']');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value);
      el.dispatchEvent(new Event('input',{bubbles:true}));
    }
    document.querySelector('form button').click();
  })()`);
  await until(()=>evaluate(session,"document.body.innerText.includes('My assignments')"));
}
(async()=>{
  let browser,android;
  try{
    android=await androidSession();
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    const page=await browser.newPage({ignoreHTTPSErrors:true,timezoneId:'America/Chicago'});
    await page.goto('https://localhost:8443/');
    const desktop=await page.context().newCDPSession(page);
    const clients=[android,desktop];
    const midnight=demo
      ? Math.floor((Date.now()+10800000)/86400000)*86400000-10800000
      : Date.parse(saturday+'T00:00:00+03:00')+86400000;
    async function bothTime(relative){
      const offset=midnight+relative-Date.now();
      await Promise.all(clients.map(c=>evaluate(c,`sessionStorage.setItem('testOffset','${offset}')`)));
      await Promise.all(clients.map(c=>c.send('Page.reload')));
    }
    async function bothStatus(text){
      await until(async()=>(await Promise.all(clients.map(c=>evaluate(c,
        'document.body.innerText.includes('+JSON.stringify(text)+') && !document.querySelector("[data-testid=sim-marker]")')))).every(Boolean));
    }
    for(const c of clients)await c.send('Page.addScriptToEvaluateOnNewDocument',{source:'('+clockHarness.toString()+')()'});
    if(demo){
      // The provisioned demo starts at 00:00 Qatar time. Compare early route samples
      // with one shared clock offset, without provisioning while Android is running.
      await android.send('Network.clearBrowserCookies');
      await bothTime(15000);
      await Promise.all(clients.map(login));
      await until(async()=>(await Promise.all(clients.map(c=>evaluate(c,marker)))).every(Boolean));
      const first=await sample();
      await sleep(1400);
      assert.ok(await sample()>first+1);
      console.log('PASS: paired Android WebView and desktop Chrome route positions and timing.');
      return;
    }
    fixture(`db.execute("UPDATE shifts SET starts='23:59:40',ends='00:00:30' WHERE org=(SELECT id FROM organizations WHERE name=%s)",(email,))`);
    await bothTime(-40000);
    await Promise.all(clients.map(login));
    await bothStatus('Waiting for an assigned shift');
    await bothTime(-24000);
    await bothStatus('Waiting for an assigned shift');
    await until(async()=>(await Promise.all(clients.map(c=>evaluate(c,marker)))).every(Boolean));
    async function sample(){
      const [a,w]=await Promise.all(clients.map(c=>evaluate(c,marker)));
      assert.ok(a&&w);
      const longitudeScale=Math.cos((a[1]+w[1])*Math.PI/360);
      const metres=Math.hypot(a[1]-w[1],(a[2]-w[2])*longitudeScale)*111195;
      const seconds=Math.abs(a[0]-w[0])/2;
      assert.ok(metres<=2&&seconds<=1.0,JSON.stringify({a,w,metres,seconds}));
      console.log(JSON.stringify({android:a,web:w,metres,seconds}));
      return a[0];
    }
    const first=await sample();
    await sleep(1400);
    assert.ok(await sample()>first+1);
    await bothTime(5000);
    await until(async()=>(await Promise.all(clients.map(c=>evaluate(c,marker)))).every(Boolean));
    assert.ok(await sample()>48);
    await evaluate(android,"Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Pause for 30 minutes').click()");
    await bothStatus('Simulation paused');
    fixture(`db.execute("DELETE FROM shift_pauses WHERE member=(SELECT id FROM members WHERE email=%s)",(email,))`);
    await bothTime(26000);
    await until(async()=>(await Promise.all(clients.map(c=>evaluate(c,marker)))).every(Boolean));
    await bothStatus('Waiting for an assigned shift');
    const manager=await browser.newContext({ignoreHTTPSErrors:true});
    const base='https://localhost:8443/api/';
    async function post(path,data,status){
      const response=await manager.request.post(base+path,{data,headers:{Origin:'https://localhost:8443'}});
      assert.equal(response.status(),status,await response.text());
      return response.json();
    }
    async function bothRoute(name){
      await until(async()=>(await Promise.all(clients.map(c=>evaluate(c,
        'Array.from(document.querySelectorAll("h2")).some(h=>h.textContent==='+JSON.stringify(name+' · Simulation')+') && !!document.querySelector("[data-testid=sim-marker]")')))).every(Boolean));
    }
    await post('login',{email:'manager-'+email,password},200);
    const board=async()=> (await manager.request.get(base+'board')).json();
    const team=await board();
    const member=team.members.find(m=>m.email===email).id;
    const night=team.presets[0].id;
    await post('presets',{name:'Morning route',points:[[25.29,51.53],[25.28,51.53]]},201);
    const morning=(await board()).presets.find(p=>p.name==='Morning route').id;
    const days=[6,7,1,2,3,4];
    const personal={name:'Morning',member,preset:morning,days,starts:'08:00',ends:'12:00'};
    const teamShift={...personal,name:'Team overlap',member:null,preset:night,ends:'13:00'};
    const overlap=await post('shifts',teamShift,201);
    const morningShift=await post('shifts',personal,201);
    await post('shifts',{...personal,name:'Afternoon',starts:'13:00',ends:'18:00'},201);
    const saturdayTime=(hour,minute=0)=>hour*3600000+minute*60000+5000-86400000;
    await bothTime(saturdayTime(8));
    await bothRoute('Morning route');
    const beforeClockChange=await sample();
    await Promise.all(clients.map(c=>evaluate(c,
      '(()=>{const original=Date.now;Date.now=()=>original()-86400000})()')));
    await sleep(1400);
    assert.ok(await sample()>beforeClockChange+1);
    await post('shifts/'+morningShift.id+'/update',{...personal,preset:night},200);
    await bothRoute('Night route');
    await sample();
    await post('shifts/'+morningShift.id+'/update',personal,200);
    await bothRoute('Morning route');
    await bothTime(saturdayTime(12,30));
    await bothRoute('Night route');
    await post('shifts/'+overlap.id+'/update',{...teamShift,ends:'12:00'},200);
    await bothStatus('Waiting for an assigned shift');
    await bothTime(saturdayTime(13));
    await bothRoute('Morning route');
    await sample();
    await bothTime(saturdayTime(18));
    await bothStatus('Waiting for an assigned shift');
    console.log('PASS: paired split shifts, personal overlap priority, Manager update, and client clock rollback.');
    fixture(`db.execute("UPDATE licenses SET expires=expires-1 WHERE member=(SELECT id FROM members WHERE email=%s)",(email,))`);
    await bothTime(-5000);
    await until(async()=>(await Promise.all(clients.map(c=>evaluate(c,marker)))).every(Boolean));
    await bothStatus('no active license');
    await evaluate(android,"Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Sign out').click()");
    console.log('PASS: operator login, overnight start, paired WGS-84 marker samples, real pause, end and expiry.');
  }finally{
    if(android)android.close();
    if(browser)await browser.close();
    if(cleanup)cleanup();
  }
})().catch(e=>{console.error(e);process.exitCode=1});
