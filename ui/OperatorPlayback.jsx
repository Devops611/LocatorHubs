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

export function usePlaybackClock(){
  const [,tick]=useState(0);
  useEffect(()=>{
    const timer=setInterval(()=>tick(value=>value+1),100);
    return ()=>clearInterval(timer);
  },[]);
  return performance.now();
}

export function playbackState(board,now){
  const age=now-board.requestedAt;
  const reference=Date.parse(board.server_now);
  const earliest=reference+Math.max(0,now-board.receivedAt);
  const latest=reference+age;
  if(age>=15000){
    const synced=new Date(reference).toLocaleString('en-GB',{timeZone:'Asia/Qatar'});
    return {reason:`Simulation stopped · last sync ${synced} (Qatar).`};
  }
  if(!(latest<Date.parse(board.expires_at)))return {reason:'Simulation stopped · no active license.'};
  // The API orders personal assignments first, then by stable shift ID.
  for(const shift of board.shifts){
    const start=activeWindow(shift,earliest,latest);
    if(start===null)continue;
    if(Date.parse(shift.paused_until)>earliest)return {shift,reason:`Simulation paused · ${shift.name}`};
    const preset=board.routes.find(route=>route.id===shift.preset);
    if(!preset)return {shift,reason:`Active shift has no route · ${shift.name}`};
    const resumed=Date.parse(shift.resume_at);
    const epoch=Number.isFinite(resumed)&&resumed<=earliest?Math.max(start,resumed):start;
    return {shift,start,preset,elapsedSeconds:Math.max(0,(earliest-epoch)/1000)};
  }
  return {reason:'Waiting for an assigned shift.'};
}

export default function OperatorPlayback({board,suspended}){
  const now=usePlaybackClock();
  if(suspended)return null;
  const state=playbackState(board,now);
  if(state.reason)return <p role="status">{state.reason}</p>;
  return <RoutePreview key={[state.shift.id,state.start,state.preset.id].join('-')}
    preset={state.preset} elapsedSeconds={state.elapsedSeconds} automatic/>;
}
