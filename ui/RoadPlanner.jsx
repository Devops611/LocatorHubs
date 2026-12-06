import React, {useState} from 'react';
import RoutePreview from './RoutePreview.jsx';

export default function RoadPlanner({point, api}) {
  const [stops,setStops] = useState([]);
  const [route,setRoute] = useState(null);
  const [pending,setPending] = useState(false);
  const [error,setError] = useState('');
  function edit(next) {
    setStops(next);
    setRoute(null);
    setError('');
  }
  async function plan() {
    setPending(true);
    setError('');
    setRoute(null);
    try { setRoute(await api('road-preview',{points:stops})); }
    catch (e) { setError(e.message); }
    finally { setPending(false); }
  }
  return <section><h2>Driving route preview</h2>
    <p>Pick each stop on the map above and add it in travel order. Planning sends the stops to the routing provider.</p>
    <ol>{stops.map(([lat,lon],i)=><li key={i}>{i===0?'Start':i===stops.length-1?'Destination':'Via '+i} · {lat.toFixed(6)}, {lon.toFixed(6)}</li>)}</ol>
    <button disabled={pending||!point||stops.length>=12} onClick={()=>edit([...stops,point])}>Add selected stop</button>
    <button disabled={pending||!stops.length} onClick={()=>edit(stops.slice(0,-1))}>Undo last stop</button>
    <button disabled={pending||stops.length<2} onClick={plan}>{pending?'Planning…':'Plan driving route'}</button>
    {error&&<p role="alert">{error}</p>}
    {route&&<RoutePreview preset={route} road/>}
  </section>;
}
