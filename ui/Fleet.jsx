import QatarPicker from './QatarPicker.jsx';
import {matchesPlaza,plazaAddress,searchText} from './qatarMap.mjs';
import { parseQatarWaypoints } from './qatarWaypoints.mjs';
import RoutePreview from './RoutePreview.jsx';
import places from './places.json';
import React,{useState} from 'react';
export default function Fleet({board,api,run,refresh,busy,page}){
  const [preview,setPreview]=useState(null);
  const selected=board.presets.find(p=>p.id===preview);
  const [token,setToken]=useState('');
  const [pairing,setPairing]=useState('');
  const [query,setQuery]=useState('');
  const [draft,setDraft]=useState('');
  const term=searchText(query);
  const matches=term?places.filter(([en,ar,,,local])=>[en,ar,local].some(name=>searchText(name).includes(term))).slice(0,30):[];
  function appendWaypoint(point) {
    setDraft(old => [old.trimEnd(), point.map(n => n.toFixed(6)).join(', ')].filter(Boolean).join('\n'));
  }
  function submit(e,task){
    e.preventDefault();const form=e.currentTarget, data=Object.fromEntries(new FormData(form));
    run(async()=>{await task(data);await refresh();form.reset()})
  }
  return <><div hidden={page!=="overview"}><h1>Overview</h1><section><h2>Team overview</h2><p>{board.members.length} members · {board.shifts.length} recurring shifts · {board.licenses.length} licenses · {board.devices.length} registered devices</p></section></div>
  <div hidden={page!=="routes"}><h1>Places and routes</h1><section aria-label="Saved places and routes"><label>Find a place in English or Arabic<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>{matchesPlaza(query)&&<p><a href="https://www.hilton.com/en-gb/hotels/dohtpol-the-plaza-doha/" target="_blank" rel="noreferrer">The Plaza Doha · ذا بلازا الدوحة</a> · {plazaAddress}</p>}{query&&<ul>{matches.length?matches.map(([en,ar,lat,lon])=><li key={en+lat+lon}><a className="underline" href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=13/${lat}/${lon}`} target="_blank" rel="noreferrer">{en}{ar && " · "+ar}</a> · {lat}, {lon} <button type="button" onClick={()=>appendWaypoint([lat,lon])}>Add waypoint</button></li>):matchesPlaza(query)?null:<li>No matching place in the local directory</li>}</ul>}{board.presets.map(p=><article key={p.id}><strong>{p.name}</strong> <button onClick={()=>setPreview(p.id)}>Preview {p.name}</button><p>{p.points.map(pt=>pt.join(', ')).join(' → ')}</p></article>)}
  <QatarPicker draft={draft} onPick={appendWaypoint}/><form className="grid gap-3" onSubmit={e=>submit(e,d=>{const points=parseQatarWaypoints(d.points);return api('presets',{name:d.name,points}).then(()=>setDraft(''))})}><small>Place names from GeoNames (CC BY 4.0). Boundary from OpenStreetMap contributors via geoBoundaries (ODbL).</small><label>Preset name<input name="name" required maxLength="120"/></label><label>Waypoints (latitude, longitude per line)<textarea value={draft} onChange={e=>setDraft(e.target.value)} name="points" className="border rounded p-2" placeholder="25.2854, 51.5310" required/></label><button disabled={busy}>Save preset</button></form></section>
  {selected&&<RoutePreview key={selected.id} preset={selected}/>}</div>
  <div hidden={page!=="licenses"}><h1>Plans and licenses</h1><section><h2>Paid plan</h2><p>{board.paid_plan ? board.paid_plan.seats+" member seats · "+board.paid_plan.devices_per_member+" devices per member · expires "+board.paid_plan.expires : "No paid plan assigned"}</p>
  {board.role==="super_admin"&&<form className="grid gap-3" onSubmit={e=>submit(e,d=>api("plan",{seats:Number(d.seats),devices_per_member:Number(d.devices),expires:d.expires}))}><label>Purchased member seats<input name="seats" type="number" min="1" max="100000" required/></label><label>Devices per member<input name="devices" type="number" min="1" max="1000" required/></label><label>Plan expiry<input name="expires" type="date" required/></label><button disabled={busy}>Save paid plan</button></form>}</section>
  <section><h2>QAR plan catalogue</h2>
    {board.catalogue.map(plan=><p key={plan.code}>{plan.name} ({plan.code}) · QAR {plan.price_qar} · {plan.duration_days} days · {plan.devices_per_member} devices per member</p>)}
    {board.role==="super_admin"&&<form className="grid gap-3" onSubmit={e=>submit(e,data=>api('v1/plans',data))}>
      <label>Plan code<input name="code" required pattern="[A-Z0-9_]{1,50}"/></label>
      <label>Plan name<input name="name" required maxLength="100"/></label>
      <label>Price in QAR<input name="price_qar" type="number" step="0.01" min="0" required/></label>
      <label>Duration in days<input name="duration_days" type="number" min="1" max="3650" required/></label>
      <label>Catalogue device allowance<input name="devices_per_member" type="number" min="1" max="1000" required/></label>
      <button disabled={busy}>Save catalogue entry</button>
    </form>}
    {board.role==="super_admin"&&board.catalogue.length>0&&<form className="grid gap-3" onSubmit={e=>submit(e,data=>api('plan',data))}>
      <label>Catalogue plan<select name="catalogue_code">{board.catalogue.map(plan=><option key={plan.code} value={plan.code}>{plan.name}</option>)}</select></label>
      <label>Member seats<input name="seats" type="number" min="1" max="100000" required/></label>
      <button disabled={busy}>Activate catalogue plan</button>
    </form>}
  </section>
  <section><h2>Licenses</h2><form className="grid gap-3 sm:grid-cols-2" onSubmit={e=>submit(e,d=>api('licenses',{...d,max_device_resets:d.max_device_resets===''?null:Number(d.max_device_resets),member:Number(d.member),seats:Number(d.seats)}))}><label>License name<input name="name" required maxLength="120"/></label><label>Team member<select name="member">{board.members.map(m=><option key={m.id} value={m.id}>{m.email}</option>)}</select></label><label>Expiry date<input type="date" name="expires" required/></label><label>Device limit<input type="number" name="seats" defaultValue="1" min="1" max="1000" required/></label><label>Allow personal schedules<input type="checkbox" name="allow_self_schedule" value="true"/></label><label>Replacement device limit<input type="number" min="0" max="10000" name="max_device_resets"/></label><button disabled={busy}>Issue license</button></form>
  {board.licenses.map(l=><article key={l.id}><strong>{l.name}</strong> · Expires {l.expires} · {l.seats} seats {l.revoked?'· Revoked':<><button className="ml-3" disabled={busy} onClick={()=>{if(window.confirm('Revoke '+l.name+' and disable its devices?'))run(async()=>{await api('licenses/'+l.id+'/revoke',{});await refresh()})}}>Revoke</button><form className="flex flex-wrap gap-2 items-end" onSubmit={e=>submit(e,async d=>setToken((await api('licenses/'+l.id+'/devices',d)).token))}><label>Device name<input name="name" required maxLength="100"/></label><button disabled={busy}>Register device</button><button type="button" disabled={busy} onClick={e=>{
    const name=new FormData(e.currentTarget.form).get("name");
    if(!e.currentTarget.form.reportValidity())return;
    run(async()=>setPairing((await api("licenses/"+l.id+"/pairing",{name})).code));
  }}>Create phone code</button></form></>}</article>)}
  {pairing&&<article><label>One-time phone code · expires in 10 minutes<input readOnly value={pairing}/></label><button onClick={()=>setPairing("")}>Dismiss code</button></article>}{token&&<article><label>New device credential · copy once<input readOnly value={token}/></label><button onClick={()=>setToken('')}>Dismiss credential</button></article>}</section></div>
  <div hidden={page!=="devices"}><h1>Devices</h1><section aria-label="Registered devices"><button disabled={busy} onClick={()=>run(refresh)}>Refresh device status</button>{board.devices.length?board.devices.map(d=><article key={d.id}><strong>{d.name}</strong> · {d.license} · {d.seen?'Last contact '+new Date(d.seen).toLocaleString('en-GB',{timeZone:'Asia/Qatar'}):'Awaiting first heartbeat'}
        {d.revoked ? ' · Revoked' : <button className="ml-3" disabled={busy} onClick={()=>{
          if(window.confirm('Revoke '+d.name+' and free its device slot?')){
            run(async()=>{
              await api('devices/'+d.id+'/revoke',{});
              await refresh();
            });
          }
        }}>Revoke device</button>}
      </article>):'No devices registered'}</section></div></>
}
