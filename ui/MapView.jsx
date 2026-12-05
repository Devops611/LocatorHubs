import React,{useMemo,useState} from 'react';
import {routeMap} from './routeMap.mjs';

const doha=[25.2854,51.5310];

export default function MapView({routes,operator}){
  const [selected,setSelected]=useState('');
  const route=routes.find(item=>String(item.id)===selected)||routes[0];
  const map=useMemo(()=>routeMap(route?.points||[doha]),[route?.points]);
  const points=(route?.points||[]).map(map.position);
  const [failedTiles,setFailedTiles]=useState({});
  const tileFailures=map.tiles.some(tile=>failedTiles[tile.url]);
  return <>
    <h1>Map view</h1>
    <section aria-label="Route map">
      {route?<label className="mb-3">Route or place<select value={route.id} onChange={event=>setSelected(event.target.value)}>
        {routes.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>:<p className="mb-3">{operator?'No assigned routes available. Showing Doha.':'No saved routes yet. Showing Doha.'}</p>}
      <svg viewBox="0 0 600 230" role="img" aria-label={route?route.name+' on the road map':'Doha road map'} className="w-full rounded-lg bg-stone-100">
        {map.tiles.map(tile=><image key={tile.url} href={tile.url} x={tile.x} y={tile.y} width={256} height={256}
          onLoad={()=>setFailedTiles(previous=>previous[tile.url]?{...previous,[tile.url]:false}:previous)}
          onError={()=>setFailedTiles(previous=>({...previous,[tile.url]:true}))}/>)}
        <polyline points={points.map(point=>point.join(',')).join(' ')} fill="none" stroke="#fff" strokeWidth="8"/>
        <polyline points={points.map(point=>point.join(',')).join(' ')} fill="none" stroke="#155546" strokeWidth="4"/>
        {points.map(([x,y],index)=><circle key={index} cx={x} cy={y} r="5" fill="#155546" stroke="#fff" strokeWidth="2"/>)}
      </svg>
      {tileFailures&&<p role="status">Some road map tiles could not load.</p>}
      <a className="underline" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>
    </section>
  </>;
}
