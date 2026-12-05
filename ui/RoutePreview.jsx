import {routeMap} from './routeMap.mjs';
import React,{useEffect,useMemo,useState} from 'react';

function measure(points) {
  const radians=Math.PI/180;
  const metric=points.map(([lat,lon])=>[
    (lon-points[0][1])*radians*6371008.8*Math.cos(points[0][0]*radians),
    (points[0][0]-lat)*radians*6371008.8
  ]);
  const xs=metric.map(p=>p[0]), ys=metric.map(p=>p[1]);
  const width=Math.max(...xs)-Math.min(...xs), height=Math.max(...ys)-Math.min(...ys);
  const scale=Math.min(550/Math.max(width,1),180/Math.max(height,1));
  const plot=metric.map(([x,y])=>[(x-Math.min(...xs)-width/2)*scale+300,(y-Math.min(...ys)-height/2)*scale+115]);
  const distances=[0];
  for(let i=1;i<points.length;i++){
    const [a,b]=points[i-1], [c,d]=points[i];
    const h=Math.sin((c-a)*radians/2)**2+Math.cos(a*radians)*Math.cos(c*radians)*Math.sin((d-b)*radians/2)**2;
    distances.push(distances[i-1]+2*6371008.8*Math.asin(Math.min(1,Math.sqrt(h))));
  }
  return {plot,distances,total:distances.at(-1)};
}

export default function RoutePreview({preset,automatic=false,elapsedSeconds=0}){
  const {plot,distances,total}=useMemo(()=>measure(preset.points),[preset.points]);
  const map=useMemo(()=>automatic?routeMap(preset.points):null,[automatic,preset.points]);
  const routePlot=map?preset.points.map(map.position):plot;
  const [manualDistance,setDistance]=useState(0),[playing,setPlaying]=useState(automatic),[speed,setSpeed]=useState(2);
  const distance=automatic?Math.min(total,elapsedSeconds*speed):manualDistance;
  useEffect(()=>{
    if(!playing||automatic)return;
    let last=performance.now(), frame;
    const tick=now=>{
      const step=(now-last)*speed/1000;
      last=now;
      setDistance(current=>Math.min(total,current+step));
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[playing,speed,total,automatic]);
  useEffect(()=>{if(distance>=total)setPlaying(false)},[distance,total]);
  const end=distances.findIndex(d=>d>distance);
  let marker=plot.at(-1);
  let coordinate=preset.points.at(-1);
  if(end>0){
    const fraction=(distance-distances[end-1])/(distances[end]-distances[end-1]);
    coordinate=preset.points[end].map((v,i)=>preset.points[end-1][i]+fraction*(v-preset.points[end-1][i]));
    marker=plot[end].map((v,i)=>plot[end-1][i]+fraction*(v-plot[end-1][i]));
  }
  if(map)marker=map.position(coordinate);
  return <section aria-label="Route simulation"><h2>{preset.name} · Simulation</h2>
    <svg viewBox="0 0 600 230" role="img" aria-label="North-up waypoint map" className="w-full bg-stone-100">
      {map?.tiles.map(tile=><image key={tile.url} href={tile.url} x={tile.x} y={tile.y} width="256" height="256"/> )}
      <polyline points={routePlot.map(p=>p.join(',')).join(' ')} fill="none" stroke="#498273" strokeWidth="4"/>
      {routePlot.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="4" fill="#124238"/>)}
      <circle data-testid="sim-marker" data-distance={distance} data-lat={coordinate[0]} data-lon={coordinate[1]} cx={marker[0]} cy={marker[1]} r="8" fill="#aa3652"/>
    </svg>
    {map&&<p><a className="underline" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a></p>}
    <p>{total===0?'Static pin':distance===total?'Route complete':playing?'Playing':'Paused'} · {distance.toFixed(1)} / {total.toFixed(1)} m</p>
    {!automatic&&<><label>Preview speed<select value={speed} onChange={e=>setSpeed(Number(e.target.value))}>{[1,2,5,10,20].map(v=><option key={v} value={v}>{v} m/s</option>)}</select></label>
    <div className="flex gap-2 mt-3"><button disabled={!total||distance===total} onClick={()=>setPlaying(!playing)}>{playing?'Pause preview':'Play preview'}</button>
    <button onClick={()=>{setPlaying(false);setDistance(0)}}>Reset preview</button></div></>}</section>;
}
