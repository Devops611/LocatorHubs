import React,{useEffect,useRef,useState} from 'react';

const managerPages=[
  ['schedule','Schedule'],['overview','Overview'],['map','Map view'],['routes','Places and routes'],
  ['licenses','Plans and licenses'],['devices','Devices'],['check-ins','GPS check-ins'],['activity','Activity'],['diagnostics','Diagnostics']
];
const operatorPages=[['assignments','My assignments'],['map','Map view'],['diagnostics','Diagnostics'],['profile','Profile']];
const roles={super_admin:'Super Admin',manager:'Manager',operator:'Operator'};

export function usePortalPage(role){
  const [hash,setHash]=useState(()=>location.hash.slice(1));
  useEffect(()=>{
    const update=()=>setHash(location.hash.slice(1));
    window.addEventListener('hashchange',update);
    return ()=>window.removeEventListener('hashchange',update);
  },[]);
  const pages=role==='operator'?operatorPages:[...managerPages,['profile','Profile']];
  return {pages,page:pages.some(([id])=>id===hash)?hash:pages[0][0]};
}

export default function PortalShell({board,busy,page,pages,selectOrganization,logout,children}){
  const drawer=useRef(null),profile=useRef(null),menu=useRef(null);
  const [drawerOpen,setDrawerOpen]=useState(false);
  const [collapsed,setCollapsed]=useState(false);
  const toggleMenu=()=>{
    if(matchMedia('(max-width: 760px)').matches){drawer.current.showModal();setDrawerOpen(true)}
    else setCollapsed(value=>!value);
  };
  useEffect(()=>{
    const closeProfile=event=>{
      if(event.key==='Escape'&&profile.current?.open){
        profile.current.open=false;
        profile.current.querySelector('summary').focus();
      }
    };
    document.addEventListener('keydown',closeProfile);
    return ()=>document.removeEventListener('keydown',closeProfile);
  },[]);
  useEffect(()=>{
    const viewport=matchMedia('(max-width: 760px)');
    const closeOnDesktop=()=>{if(!viewport.matches&&drawer.current.open)drawer.current.close()};
    viewport.addEventListener('change',closeOnDesktop);
    return ()=>viewport.removeEventListener('change',closeOnDesktop);
  },[]);
  useEffect(()=>{
    if(drawer.current.open)drawer.current.close();
    profile.current.open=false;
  },[page]);
  function nav(){
    return <nav aria-label="Portal navigation">
      {pages.map(([id,title])=><a key={id} href={'#'+id} aria-current={page===id?'page':undefined}
        onClick={()=>{if(drawer.current.open)drawer.current.close()}}>{title}</a>)}
    </nav>;
  }
  return <div className={'portal-shell'+(collapsed?' sidebar-collapsed':'')}>
    <header className="topbar">
      <div className="brand-block"><button type="button" ref={menu} className="menu-toggle" onClick={toggleMenu}
        aria-expanded={drawerOpen||(!collapsed&&!matchMedia('(max-width: 760px)').matches)} aria-label="Toggle navigation">
        <span aria-hidden="true">☰</span>
      </button><a href={'#'+pages[0][0]} className="brand"><span className="brand-mark" aria-hidden="true">A</span>AnyDoor <small>Qatar</small></a></div>
      <div className="header-controls">
        {board.organizations?.length>0&&<label className="organization-switch">Organization<select disabled={busy} value={board.organization} onChange={e=>selectOrganization(e.target.value)}>
          {board.organizations.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
        </select></label>}
        <details className="profile-menu" ref={profile}><summary aria-label="Profile menu">
          <span className="avatar" aria-hidden="true">{board.email?.[0]?.toUpperCase()||'A'}</span>
          <span className="profile-role">{roles[board.role]}</span>
        </summary><div className="profile-popover">
          <strong>{roles[board.role]}</strong><p>{board.email}</p>
          <a href="#profile" onClick={()=>{profile.current.open=false}}>View profile</a>
          <button disabled={busy} onClick={logout}>Sign out</button>
        </div></details>
      </div>
    </header>
    <aside className="desktop-sidebar"><p>{board.organization_name}</p>{nav()}</aside>
    <dialog className="mobile-sidebar" ref={drawer} onClose={()=>{setDrawerOpen(false);menu.current.focus()}}
      onClick={event=>{if(event.target===event.currentTarget)drawer.current.close()}} aria-label="Navigation menu">
      <div className="drawer-content"><div className="drawer-heading"><strong>{board.organization_name}</strong>
        <button onClick={()=>drawer.current.close()} aria-label="Close navigation">×</button></div>{nav()}</div>
    </dialog>
    <main className="portal-content">
      {children}
      {page==='profile'&&<><h1>Profile</h1><section className="profile-card"><dl>
        <div><dt>Email</dt><dd>{board.email}</dd></div>
        <div><dt>Role</dt><dd>{roles[board.role]}</dd></div>
        <div><dt>Organization</dt><dd>{board.organization_name}</dd></div>
      </dl><button disabled={busy} onClick={logout}>Sign out</button></section></>}
    </main>
  </div>;
}
