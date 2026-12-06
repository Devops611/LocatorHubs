import React,{useState} from 'react';

const qatarTime=new Intl.DateTimeFormat('en-GB',{
  dateStyle:'medium',timeStyle:'medium',timeZone:'Asia/Qatar'
});
const locationErrors={
  1:'Location permission was denied. Allow location for this site or app, then retry.',
  2:'Your device could not determine its location. Turn on device location and try again.',
  3:'Getting your location timed out. Try again with a clearer signal.'
};

function Reading({reading}){
  return <p>{reading.latitude.toFixed(5)}, {reading.longitude.toFixed(5)}
    {' · ±'}{Math.round(reading.accuracy_m)} m
    {' · '}{qatarTime.format(new Date(reading.captured_at))} Qatar time</p>;
}

export default function GpsCheckIn({api,run,refresh,busy,latest}){
  const [sample,setSample]=useState(null);
  const [reading,setReading]=useState(false);
  const [message,setMessage]=useState('');
  const [withdrawalTarget,setWithdrawalTarget]=useState(null);
  function capture(){
    setSample(null);
    setMessage('');
    if(!navigator.geolocation){
      setMessage('Location is unavailable in this browser.');
      return;
    }
    setReading(true);
    function onPosition(position){
      setSample({
        latitude:position.coords.latitude,
        longitude:position.coords.longitude,
        accuracy_m:position.coords.accuracy,
        captured_at:new Date(position.timestamp).toISOString()
      });
      setReading(false);
    }
    function onError(error){
      setMessage(locationErrors[error.code]||'Could not read your location. Try again.');
      setReading(false);
    }
    navigator.geolocation.getCurrentPosition(onPosition,error=>{
      if(error.code===2||error.code===3){
        navigator.geolocation.getCurrentPosition(onPosition,onError,{
          enableHighAccuracy:false,timeout:20000,maximumAge:0
        });
        return;
      }
      onError(error);
    },{enableHighAccuracy:true,timeout:15000,maximumAge:0});
  }
  return <section aria-label="GPS check-in"><h2>GPS check-in</h2>
    <p>Review one location reading and share it with your organization’s managers.</p>
    {latest&&<div className="my-3"><strong>Last shared check-in</strong><Reading reading={latest}/>
      {withdrawalTarget===latest.received_at?<div className="mt-2">
        <p>Remove this reading from your organization’s GPS check-ins?</p>
        <div className="flex flex-wrap gap-2 mt-2">
          <button disabled={busy} onClick={()=>run(async()=>{
            await api('check-ins/withdraw',{received_at:withdrawalTarget});
            setWithdrawalTarget(null);
            setMessage('Shared check-in withdrawn.');
            await refresh();
          })}>Confirm withdrawal</button>
          <button disabled={busy} onClick={()=>setWithdrawalTarget(null)}>Keep check-in</button>
        </div>
      </div>:<button disabled={busy} className="mt-2" onClick={()=>setWithdrawalTarget(latest.received_at)}>Withdraw shared check-in</button>}
    </div>}
    {message&&<p role="status">{message}</p>}
    {sample?<div className="mt-3"><strong>Preview · not shared yet</strong><Reading reading={sample}/>
      <div className="flex flex-wrap gap-2 mt-2">
        <button disabled={busy} onClick={()=>run(async()=>{
          if(Date.now()-Date.parse(sample.captured_at)>5*60000){
            setSample(null);
            setMessage('This reading expired. Get a fresh location and share it again.');
            return;
          }
          await api('check-ins',sample);
          setSample(null);
          setMessage('GPS check-in shared.');
          await refresh();
        })}>Share GPS check-in</button>
        <button disabled={busy} onClick={()=>{setSample(null);setMessage('Reading discarded.')}}>Discard reading</button>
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
