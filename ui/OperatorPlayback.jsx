import React,{useEffect,useState} from 'react';
import RoutePreview from './RoutePreview.jsx';

const dayMs=86400000;
const qatarOffset=3*3600000;

function timeOfDay(value){
  const [hour,minute,second]=value.split(':').map(Number);
  return ((hour*60+minute)*60+second)*1000;
}

function activeWindow(shift,earliest,latest){
  const midnight=Math.floor((earliest+qatarOffset)/dayMs)*dayMs-qatarOffset;
  const start=timeOfDay(shift.starts),end=timeOfDay(shift.ends);
  for(const day of [midnight,midnight-dayMs]){
    const weekday=new Date(day+qatarOffset).getUTCDay()||7;
    const finish=day+end+(end<start?dayMs:0);
    if(shift.days.includes(weekday)&&day+start<=earliest&&latest<finish)return day+start;
  }
  return null;
}

export default function OperatorPlayback({board,suspended}){
  const [,tick]=useState(0);
  useEffect(()=>{
    const timer=setInterval(()=>tick(value=>value+1),100);
    return ()=>clearInterval(timer);
  },[]);
  const now=performance.now();
  const age=now-board.requestedAt;
  const reference=Date.parse(board.server_now);
  const earliest=reference+Math.max(0,now-board.receivedAt);
  const latest=reference+age;
  if(suspended)return null;
  if(age>=15000){
    const synced=new Date(reference).toLocaleString('en-GB',{timeZone:'Asia/Qatar'});
    return <p role="status">Simulation stopped · last sync {synced} (Qatar).</p>;
  }
  if(!(latest<Date.parse(board.expires_at)))return <p role="status">Simulation stopped · no active license.</p>;
  // The API orders personal assignments first, then by stable shift ID.
  for(const shift of board.shifts){
    const start=activeWindow(shift,earliest,latest);
    if(start===null)continue;
    if(Date.parse(shift.paused_until)>earliest)return <p role="status">Simulation paused · {shift.name}</p>;
    const preset=board.routes.find(route=>route.id===shift.preset);
    if(!preset)return <p role="status">Active shift has no route · {shift.name}</p>;
    const resumed=Date.parse(shift.resume_at);
    const epoch=Number.isFinite(resumed)&&resumed<=earliest?Math.max(start,resumed):start;
    return <RoutePreview key={[shift.id,start,preset.id].join('-')} preset={preset} elapsedSeconds={Math.max(0,(earliest-epoch)/1000)} automatic/>;
  }
  return <p role="status">Waiting for an assigned shift.</p>;
}
