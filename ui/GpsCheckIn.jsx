import React,{useState} from 'react';

const qatarTime=new Intl.DateTimeFormat('en-GB',{
  dateStyle:'medium',timeStyle:'medium',timeZone:'Asia/Qatar'
});

function Reading({reading}){
  return <p>{reading.latitude.toFixed(5)}, {reading.longitude.toFixed(5)}
    {' · ±'}{Math.round(reading.accuracy_m)} m
    {' · '}{qatarTime.format(new Date(reading.captured_at))} Qatar time</p>;
}

export default function GpsCheckIn({api,run,refresh,busy,latest}){
  const [sample,setSample]=useState(null);
  const [reading,setReading]=useState(false);
  const [message,setMessage]=useState('');
  function capture(){
    setSample(null);
    setMessage('');
    if(!navigator.geolocation){
      setMessage('Location is unavailable in this browser.');
      return;
    }
    setReading(true);
    navigator.geolocation.getCurrentPosition(position=>{
      setSample({
        latitude:position.coords.latitude,
        longitude:position.coords.longitude,
        accuracy_m:position.coords.accuracy,
        captured_at:new Date(position.timestamp).toISOString()
      });
      setReading(false);
    },error=>{
      setMessage(error.code===1?'Location permission was denied.':'Could not read your location. Try again.');
      setReading(false);
    },{enableHighAccuracy:true,timeout:15000,maximumAge:0});
  }
  return <section aria-label="GPS check-in"><h2>GPS check-in</h2>
    <p>Review one location reading and share it with your organization’s managers.</p>
    {latest&&<div className="my-3"><strong>Last shared check-in</strong><Reading reading={latest}/></div>}
    {message&&<p role="status">{message}</p>}
    {sample?<div className="mt-3"><Reading reading={sample}/>
      <div className="flex flex-wrap gap-2 mt-2">
        <button disabled={busy} onClick={()=>run(async()=>{
          await api('check-ins',sample);
          setSample(null);
          setMessage('GPS check-in shared.');
          await refresh();
        })}>Share GPS check-in</button>
        <button disabled={busy} onClick={()=>setSample(null)}>Discard reading</button>
      </div>
    </div>:<button disabled={busy||reading} className="mt-3" onClick={capture}>{reading?'Reading location…':'Get current location'}</button>}
  </section>;
}

export function TeamCheckIns({checkIns,refresh,busy}){
  return <><h1>GPS check-ins</h1><section>
    <button disabled={busy} onClick={refresh}>Refresh check-ins</button>
    {checkIns.length?checkIns.map(item=><article key={item.member}>
      <strong>{item.email}</strong><Reading reading={item}/>
      <p>Received {qatarTime.format(new Date(item.received_at))} Qatar time</p>
    </article>):<p className="mt-3">No GPS check-ins yet.</p>}
  </section></>;
}
