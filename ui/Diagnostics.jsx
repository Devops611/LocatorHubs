import React,{useEffect,useState} from 'react';
import {playbackState,usePlaybackClock} from './OperatorPlayback.jsx';

const qatarTime=new Intl.DateTimeFormat('en-GB',{
  dateStyle:'medium',timeStyle:'medium',timeZone:'Asia/Qatar'
});

export default function Diagnostics({board,api}){
  const now=usePlaybackClock();
  const [health,setHealth]=useState({status:'Checking…'});
  const [permission,setPermission]=useState(navigator.geolocation?'Unknown':'Unavailable');
  const [run,setRun]=useState(0);
  const result=board.role==='operator'?playbackState(board,now):null;
  useEffect(()=>{
    let active=true;
    api('health').then(response=>{
      if(active)setHealth({status:response.status==='ready'?'Ready':'Unavailable',build:response.build});
    }).catch(()=>{if(active)setHealth({status:'Unavailable'})});
    return ()=>{active=false};
  },[api,run]);
  useEffect(()=>{
    let active=true,entry;
    navigator.permissions?.query({name:'geolocation'}).then(result=>{
      if(!active)return;
      entry=result;
      const update=()=>setPermission({granted:'Allowed',denied:'Denied',prompt:'Ask on use'}[entry.state]||'Unknown');
      entry.onchange=update;
      update();
    }).catch(()=>{});
    return ()=>{active=false;if(entry)entry.onchange=null};
  },[]);
  const ua=navigator.userAgent.match(/AnyDoorOperator\/([\d.]+)/);
  return <><h1>Diagnostics</h1><section aria-label="Portal diagnostics" className="profile-card">
    <dl>
      <div><dt>API connectivity</dt><dd role="status">{health.status}</dd></div>
      <div><dt>Server build</dt><dd>{health.build||'Unlabelled'}</dd></div>
      <div><dt>Client</dt><dd>{ua?'Android app '+ua[1]:'Web browser'}</dd></div>
      <div><dt>Location permission</dt><dd>{permission}</dd></div>
      <div><dt>Last operator sync</dt><dd>{board.server_now?qatarTime.format(new Date(board.server_now))+' Qatar time':'Available in the Operator portal'}</dd></div>
      <div><dt>Active assignment</dt><dd>{result?.shift?.name||'No active assignment shown'}</dd></div>
      <div><dt>Simulation status</dt><dd>{result?(result.reason||'Route available for playback'):'Available in the Operator portal'}</dd></div>
    </dl>
    <button onClick={()=>{setHealth({status:'Checking…'});setRun(value=>value+1)}}>Check connection again</button>
  </section></>;
}
