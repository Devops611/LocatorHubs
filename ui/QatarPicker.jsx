import React, {useState} from 'react';
import {parseQatarWaypoints} from './qatarWaypoints.mjs';
import boundary from '../data/qatar.geojson';
import {doha, pan, selectable} from './qatarMap.mjs';

const polygons = boundary.features.flatMap(f => f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates]);
const outlines = polygons.map(rings => rings.map(ring => ring.map(([x,y],i) => (i?'L':'M')+x+' '+(-y)).join(' ')+'Z').join(' '));
export default function QatarPicker({draft, onPick, single=false}) {
  const [center,setCenter] = useState(doha);
  let points = [];
  try { points = parseQatarWaypoints(draft); } catch { /* A waypoint may be partially typed. */ }
  const pin = points.at(-1);
  const [message,setMessage] = useState('');
  const [lat,lon] = center;
  function pick(point) {
    if (!selectable(point,polygons)) { setMessage('Choose a point inside Qatar.'); return; }

    setMessage(single?'Pin selected.':'Waypoint added.');
    onPick(point);
  }
  return <fieldset><legend>{single?'Select a map pin':'Qatar route map'}</legend>
    <svg aria-label="Qatar waypoint map" style={{width:'100%',height:240,background:'#def0f5'}} viewBox={`${lon-.16} ${-lat-.09} .32 .18`} preserveAspectRatio="xMidYMid meet" onClick={e=>{
      const svg=e.currentTarget, p=svg.createSVGPoint();
      p.x=e.clientX; p.y=e.clientY;
      const hit=p.matrixTransform(svg.getScreenCTM().inverse());
      pick([-hit.y,hit.x]);
    }}>
      {outlines.map((d,i)=><path key={i} d={d} fill="#d9e6cf" stroke="#577768" strokeWidth=".0007" fillRule="evenodd"/>)}
      {points.length > 1 && <polyline aria-label="Draft route" points={points.map(([y,x]) => x + "," + (-y)).join(" ")} fill="none" stroke="#ab391f" strokeWidth="3" vectorEffect="non-scaling-stroke"/>}
      <circle cx={lon} cy={-lat} r=".002" fill="#334155"/>
      {pin&&<circle cx={pin[1]} cy={-pin[0]} r=".004" fill="#b53c22"/>}
    </svg>
    {Object.entries({North:[.08,0],South:[-.08,0],East:[0,.12],West:[0,-.12]}).map(([name,[dy,dx]])=><button type="button" key={name} onClick={()=>setCenter(p=>pan([p[0]+dy,p[1]+dx]))}>{name}</button>)}
    <button type="button" onClick={()=>setCenter(doha)}>Center on Doha</button>
    <button type="button" onClick={()=>pick(center)}>{single?'Select center pin':'Add center waypoint'}</button>
    <output aria-live="polite">{message}</output>
  </fieldset>;
}
