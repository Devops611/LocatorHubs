import SharePin from './SharePin.jsx';
import Diagnostics from './Diagnostics.jsx';
import GpsCheckIn,{TeamCheckIns} from './GpsCheckIn.jsx';
import MapView from './MapView.jsx';
import PortalShell,{usePortalPage} from './PortalShell.jsx';
import PhoneConnect from './PhoneConnect.jsx';
import OperatorPlayback from './OperatorPlayback.jsx';
import {shiftSlots} from './calendar.mjs';
import Fleet from './Fleet.jsx';
import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';

const weekdays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
let organization="";
async function api(path,data,{keepalive=false,signal}={}){
  const requestedAt=performance.now();
  const response=await fetch('/api/'+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json','X-Organization':organization},body:data?JSON.stringify(data):undefined,keepalive,signal});
  if(!response.ok){
    const body=await response.json().catch(()=>({}));
    throw Object.assign(new Error(typeof body.detail==='string'?body.detail:'Please check your entries and try again.'),{status:response.status});
  }
  const result=await response.json();
  if(result.role==="operator"){result.requestedAt=requestedAt;result.receivedAt=performance.now()}
  return result;
}
function App(){
  const [edit,setEdit]=useState(null);
  const [board,setBoard]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const {page,pages}=usePortalPage(board?.role);
  function logout(){run(async()=>{await api('logout',{});setBoard(null);setEdit(null)})}
  function selectOrganization(id){
    run(async()=>{
      const previous=organization;
      organization=id;
      try{await refresh();setEdit(null)}
      catch(error){organization=previous;throw error}
    });
  }
  async function refresh(){
    try{setBoard(await api('board'))}catch(e){if(e.status===401)setBoard(null);else throw e}
  }
  useEffect(()=>{refresh().catch(e=>setError(e.message))},[]);
  useEffect(()=>{
    if(busy || !(board?.role==="operator" || (board?.role==="manager" && page==="map")))return;
    let current=true, timer;
    async function poll(){
      try{const next=await api("board");if(current)setBoard(next)}
      catch(e){if(current&&e.status===401)setBoard(null)}
      finally{if(current)timer=setTimeout(poll,5000)}
    }
    timer=setTimeout(poll,5000);
    return ()=>{current=false;clearTimeout(timer)};
  },[board?.role,busy,page]);
  async function run(action){
    setBusy(true);setError('');
    try{await action()}catch(e){setError(e.message);if(e.status===401)setBoard(null)}finally{setBusy(false)}
  }
  function login(e){
    e.preventDefault();const values=Object.fromEntries(new FormData(e.currentTarget));
    run(async()=>{organization='';await api('login',values);await refresh()});
  }
  function save(e){
    e.preventDefault();const form=e.currentTarget,f=new FormData(form);
    if(!f.has('days')){setError('Select at least one weekday.');return}
    run(async()=>{await api(edit?'shifts/'+edit.id+'/update':'shifts',{name:f.get('name'),preset:Number(f.get('preset'))||null,member:Number(f.get('member'))||null,starts:f.get('starts'),ends:f.get('ends'),days:f.getAll('days').map(Number),locked:f.has('locked')});await refresh();setEdit(null);form.reset()});
  }
  const alert=error&&<p role="alert" className="portal-alert">{error}</p>;
  if(!board)return <main className="login-layout"><div className="login-brand"><span className="brand-mark">A</span> AnyDoor Qatar</div><h1>Portal sign-in</h1>{alert}<form onSubmit={login} className="grid gap-4 max-w-md"><label>Email<input type="email" name="email" autoComplete="username" required/></label><label>Password<input type="password" name="password" autoComplete="current-password" required/></label><button disabled={busy}>Sign in</button></form></main>;
  return <PortalShell {...{board,busy,page,pages,selectOrganization,logout}}>{alert}
    {board.role==="operator"?<div hidden={page!=="assignments"}><h1>My assignments</h1><SharePin {...{api,run,refresh,busy}} latest={board.shared_pin}/><GpsCheckIn {...{api,run,refresh,busy}} latest={board.last_checkin}/>{navigator.userAgent.includes("AnyDoorOperator/")&&<PhoneConnect {...{api,busy,run}}/>}<OperatorPlayback board={board} suspended={busy}/>{board.shifts.map(s=><article key={s.id}><h2>{s.name}</h2><p>{s.days.map(d=>weekdays[d-1]).join(", ")} · {s.starts}–{s.ends} (Qatar)</p>{s.paused_until&&<p>Pause ends {new Date(s.paused_until).toLocaleTimeString("en-GB",{timeZone:"Asia/Qatar"})} Qatar time</p>}<button disabled={busy||s.locked} onClick={()=>run(async()=>{await api("shifts/"+s.id+(s.paused_until?"/resume":"/pause"),{});await refresh()})}>{s.locked?"Locked by manager":s.paused_until?"Resume simulation":"Pause for 30 minutes"}</button></article>)}</div>:<>
      <div hidden={page!=="schedule"}><p>Team operations · Asia/Qatar (UTC+3)</p><h1>Weekly schedule</h1>
  <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{weekdays.map((day,i)=>{
    const entries=board.shifts.flatMap(s=>{
      const slots=shiftSlots(s,i+1);
      return slots.map(slot=><p key={s.id+slot}><button className="text-left" onClick={()=>{setEdit(s);document.getElementById("editor").scrollIntoView()}}>{s.name}</button><br/>{slot} · {board.members.find(m=>m.id===s.member)?.email||'Whole team'}{s.locked?' · Locked':''}</p>);
    });
    return <article key={day}><h2>{day}</h2>{entries.length?entries:'No shifts'}</article>
  })}</section>
  <form id="editor" key={edit?.id||"new"} className="grid gap-4" onSubmit={save}><h2>{edit?"Edit recurring shift":"Assign a recurring shift"}</h2>{edit&&<button type="button" onClick={()=>setEdit(null)}>Cancel edit</button>}<div className="grid gap-4 sm:grid-cols-2"><label>Shift name<input name="name" defaultValue={edit?.name} maxLength="120" required/></label><label>Assigned to<select name="member" defaultValue={edit?.member||""}><option value="">Whole team</option>{board.members.map(m=><option key={m.id} value={m.id}>{m.email}</option>)}</select></label><label>Route or place<select name="preset" defaultValue={edit?.preset||""}><option value="">Unassigned</option>{board.presets.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>Start time<input name="starts" defaultValue={edit?.starts.slice(0,5)} type="time" required/></label><label>End time<input name="ends" defaultValue={edit?.ends.slice(0,5)} type="time" required/></label></div><fieldset><legend>Starting weekdays</legend><div className="flex flex-wrap gap-4">{weekdays.map((d,i)=><label key={d} className="flex items-center gap-1"><input type="checkbox" name="days" defaultChecked={edit?.days.includes(i+1)} value={i+1}/>{d.slice(0,3)}</label>)}</div></fieldset><label className="flex gap-2"><input type="checkbox" name="locked" defaultChecked={edit?.locked}/>Lock assignment</label><button disabled={busy} className="justify-self-start">Save shift</button></form>
  </div>
      <Fleet key={board.organization} {...{board,api,run,refresh,busy,page}}/>
      <div hidden={page!=="activity"}><h1>Activity</h1><section><h2>Recent changes</h2>{board.audit.length?board.audit.map((a,i)=><article key={i}>{a.email} · {a.action} {a.shift && "#"+a.shift} · {new Date(a.happened).toLocaleString('en-GB',{timeZone:'Asia/Qatar'})}</article>):'No changes yet'}</section></div>
    </>}
    {page==="diagnostics"&&<Diagnostics {...{board,api}}/>}
    {page==="check-ins"&&<TeamCheckIns checkIns={board.check_ins} refresh={()=>run(refresh)} busy={busy}/>}
    {page==="map"&&<MapView members={board.members||[]} shifts={board.shifts} readings={board.check_ins||[]} ownReading={board.last_checkin} ownPin={board.shared_pin} pins={board.map_pins||[]} key={board.organization||board.email} routes={board.role==="operator"?board.routes:board.presets} operator={board.role==="operator"} liveApi={board.role==="manager"?api:null}/>}
  </PortalShell>;
}
createRoot(document.getElementById('root')).render(<App/>);
