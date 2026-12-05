import React,{useEffect,useState} from 'react';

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
  return <section><h2>Connect this phone</h2>{contact?<p role="status">Phone connected · Last heartbeat {new Date(contact).toLocaleTimeString('en-GB',{timeZone:'Asia/Qatar'})} Qatar time</p>:
    <form onSubmit={event=>{
      event.preventDefault();
      const form=event.currentTarget;
      const code=new FormData(form).get('code');
      run(async()=>{await api('device/connect',{code});form.reset();await heartbeat()});
    }}><label>One-time code<input name="code" required autoComplete="off" maxLength={64}/></label><button disabled={busy}>Connect phone</button></form>}</section>;
}
