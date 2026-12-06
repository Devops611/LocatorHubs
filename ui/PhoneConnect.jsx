import React,{useEffect,useState} from 'react';

const livePath='device/app-heartbeat/live/';

function LiveGps({api}){
  const [sharing,setSharing]=useState(false);
  const [status,setStatus]=useState('');
  useEffect(()=>{
    if(!sharing)return;
    let active=true,session,timer;
    const stop=()=>setSharing(false);
    const onVisibility=()=>{
      if(document.hidden){
        setStatus('Sharing stopped because the app left the foreground.');
        stop();
      }
    };
    document.addEventListener('visibilitychange',onVisibility);
    window.addEventListener('pagehide',stop);
    const sendStop=()=>api(livePath+'stop',{session},{keepalive:true}).catch(()=>{});
    function next(){if(active)timer=setTimeout(capture,5000)}
    function capture(){
      if(!active||document.hidden)return;
      navigator.geolocation.getCurrentPosition(async position=>{
        if(!active||document.hidden)return;
        try{
          await api(livePath+'sample',{
            session,latitude:position.coords.latitude,longitude:position.coords.longitude,
            accuracy_m:position.coords.accuracy,captured_at:new Date(position.timestamp).toISOString()
          });
          if(active)setStatus('Live GPS sharing is active.');
        }catch(error){
          if(!active)return;
          setStatus(error.message);
          if([401,403,409].includes(error.status))stop();
        }
        next();
      },error=>{
        if(!active)return;
        setStatus(error.code===1?'Allow location for this app and start sharing again.':'Waiting for a fresh location reading…');
        if(error.code===1)stop();else next();
      },{enableHighAccuracy:false,timeout:10000,maximumAge:0});
    }
    if(!navigator.geolocation){
      setStatus('Location is unavailable in this app.');
      stop();
    }else{
      api(livePath+'start',{}).then(result=>{
        session=result.session;
        if(active)capture();else sendStop();
      }).catch(error=>{if(active){setStatus(error.message);stop()}});
    }
    return ()=>{
      active=false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange',onVisibility);
      window.removeEventListener('pagehide',stop);
      if(session)sendStop();
    };
  },[api,sharing]);
  return <section aria-label="Live GPS"><h2>Live GPS</h2>
    <p>Start to share this phone’s location with your organization’s managers while the app is open.
      The live map requests area tiles from OpenStreetMap. You can stop sharing at any time.</p>
    {sharing?<button onClick={()=>{
      setSharing(false);
      setStatus('Sharing stopped on this phone. The map clears shortly if the phone is offline.');
    }}>Stop live GPS</button>:<button onClick={()=>{
      setStatus('Waiting for a fresh location reading…');
      setSharing(true);
    }}>Start live GPS</button>}
    {status&&<p role="status">{status}</p>}
  </section>;
}

export default function PhoneConnect({api,busy,run}){
  const [contact,setContact]=useState(null);
  async function heartbeat(){
    const result=await api('device/app-heartbeat',{});
    setContact(result.seen);
  }
  useEffect(()=>{
    let active=true;
    let timer;
    async function check(){
      try{
        const result=await api('device/app-heartbeat',{});
        if(active)setContact(result.seen);
      }catch(error){
        if(active&&[401,403].includes(error.status))setContact(null);
      }finally{
        if(active)timer=setTimeout(check,15000);
      }
    }
    check();
    return ()=>{active=false;clearTimeout(timer)};
  },[api]);
  return <section><h2>Connect this phone</h2>{contact?<><p role="status">Phone connected · Last heartbeat {new Date(contact).toLocaleTimeString('en-GB',{timeZone:'Asia/Qatar'})} Qatar time</p><LiveGps api={api}/></>:
    <form onSubmit={event=>{
      event.preventDefault();
      const form=event.currentTarget;
      const code=new FormData(form).get('code');
      run(async()=>{await api('device/connect',{code});form.reset();await heartbeat()});
    }}><label>One-time code<input name="code" required autoComplete="off" maxLength={64}/></label><button disabled={busy}>Connect phone</button></form>}</section>;
}
