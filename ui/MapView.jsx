import React,{useEffect,useMemo,useState} from 'react';
import {routeMap} from './routeMap.mjs';

const doha=[25.2854,51.5310];
const qatarTime=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Qatar',dateStyle:'short',timeStyle:'medium'});

function LiveDeviceMap({api}){
  const [devices,setDevices]=useState([]);
  const [selected,setSelected]=useState(null);
  const [unavailable,setUnavailable]=useState(false);
  useEffect(()=>{
    let active=true,timer;
    async function refresh(){
      try{
        const result=await api('live-gps',undefined,{signal:AbortSignal.timeout(5000)});
        if(active){setDevices(result);setUnavailable(false)}
      }catch{
        if(active){setDevices([]);setUnavailable(true)}
      }finally{
        if(active)timer=setTimeout(refresh,3000);
      }
    }
    refresh();
    return ()=>{active=false;clearTimeout(timer)};
  },[api]);
  const device=devices.find(item=>item.id===selected)||devices[0];
  const lat=device&&Math.max(-85,Math.min(85,device.latitude));
  const lon=device?.longitude;
  const anchorLat=Math.round(lat*2000)/2000;
  const anchorLon=Math.round(lon*2000)/2000;
  const map=useMemo(()=>Number.isFinite(anchorLat)&&Number.isFinite(anchorLon)
    ?routeMap([[anchorLat,anchorLon]]):null,[anchorLat,anchorLon]);
  const marker=device&&map.position([lat,lon]);
  return <section aria-label="Live phone locations">
    <h2>Live phone locations</h2>
    {device?<><label>Live phone<select value={device.id} onChange={event=>setSelected(Number(event.target.value))}>
      {devices.map(item=><option key={item.id} value={item.id}>{item.name} · {item.email}</option>)}
    </select></label>
    <p>{device.latitude.toFixed(5)}, {device.longitude.toFixed(5)} · ±{Math.round(device.accuracy_m)} m · {qatarTime.format(new Date(device.captured_at))} Qatar time</p>
    <svg viewBox="0 0 600 230" role="img" aria-label={device.name+' live GPS map'} className="w-full rounded-lg bg-stone-100">
      {map.tiles.map(tile=><image key={tile.url} href={tile.url} x={tile.x} y={tile.y} width={256} height={256}/>)}
      <circle data-testid="live-gps-marker" data-device={device.id} cx={marker[0]} cy={marker[1]} r="8" fill="#aa3652" stroke="#fff" strokeWidth="2"/>
    </svg>
    <a className="underline" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a></>
    :<p role="status">{unavailable?'Live locations are temporarily unavailable.':'No phones are sharing live GPS.'}</p>}
  </section>;
}

export default function MapView({routes,operator,liveApi,pins=[],members=[],shifts=[],readings=[],ownReading,ownPin}){
  const [pinId,setPinId]=useState('');
  const operators=members.filter(m=>pins.some(p=>p.member===m.id)||readings.some(r=>r.member===m.id));
  const person=operators.find(m=>String(m.id)===pinId)||operators[0];
  const pin=operator?ownPin:pins.find(p=>p.member===person?.id);
  const reading=operator?ownReading:readings.find(r=>r.member===person?.id);
  const [selected,setSelected]=useState('');
  const available=person?routes.filter(r=>shifts.some(s=>s.preset===r.id&&(s.member===null||s.member===person.id))):routes;
  const route=available.find(item=>String(item.id)===selected)||available[0];
  const samples=[...(route?.points||[])];
  const coord=item=>[Math.max(-85.0511,Math.min(85.0511,item.latitude)),item.longitude];
  if(pin)samples.push(coord(pin));
  if(reading)samples.push(coord(reading));
  const map=routeMap(samples.length?samples:[doha]);
  const points=(route?.points||[]).map(map.position);
  const [failedTiles,setFailedTiles]=useState({});
  const tileFailures=map.tiles.some(tile=>failedTiles[tile.url]);
  return <>
    <h1>Map view</h1>
    {liveApi&&<LiveDeviceMap api={liveApi}/>}
    <section aria-label="Route map"><h2>Route and shared locations</h2>
      {person&&<label>Operator<select value={person.id} onChange={e=>setPinId(e.target.value)}>{operators.map(m=><option key={m.id} value={m.id}>{m.email}</option>)}</select></label>}
      {route?<label className="mb-3">Route or place<select value={route.id} onChange={event=>setSelected(event.target.value)}>
        {available.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>:<p className="mb-3">{operator?'No assigned routes available.':'No route available for this selection.'}</p>}
      <svg viewBox="0 0 600 230" role="img" aria-label={route?route.name+' on the road map':'Doha road map'} className="w-full rounded-lg bg-stone-100">
        {map.tiles.map(tile=><image key={tile.url} href={tile.url} x={tile.x} y={tile.y} width={256} height={256}
          onLoad={()=>setFailedTiles(previous=>previous[tile.url]?{...previous,[tile.url]:false}:previous)}
          onError={()=>setFailedTiles(previous=>({...previous,[tile.url]:true}))}/>)}
        <polyline points={points.map(point=>point.join(',')).join(' ')} fill="none" stroke="#fff" strokeWidth="8"/>
        <polyline points={points.map(point=>point.join(',')).join(' ')} fill="none" stroke="#155546" strokeWidth="4"/>
        {points.map(([x,y],index)=><circle key={index} cx={x} cy={y} r="5" fill="#155546" stroke="#fff" strokeWidth="2"/>)}
        {pin&&<rect x={map.position(coord(pin))[0]-7} y={map.position(coord(pin))[1]-7} width="14" height="14" fill="none" stroke="#933e14" strokeWidth="3"><title>Shared map pin</title></rect>}
        {reading&&<circle cx={map.position(coord(reading))[0]} cy={map.position(coord(reading))[1]} r="4" fill="#4338ca" stroke="white"><title>GPS check-in</title></circle>}
      </svg>
      {pin&&<p>□ Shared map pin · {pin.latitude.toFixed(6)}, {pin.longitude.toFixed(6)}</p>}
      {reading&&<p>● GPS check-in · {reading.latitude.toFixed(6)}, {reading.longitude.toFixed(6)} · ±{Math.round(reading.accuracy_m)} m · {qatarTime.format(new Date(reading.captured_at))} Qatar time</p>}

      {tileFailures&&<p role="status">Some road map tiles could not load.</p>}
      <a className="underline" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>
    </section>
  </>;
}
