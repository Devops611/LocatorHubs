import RoadPlanner from './RoadPlanner.jsx';
import React, {useState} from 'react';
import MapPinLink from './MapPinLink.jsx';
import QatarPicker from './QatarPicker.jsx';

export default function SharePin({api, run, refresh, busy, latest}) {
  const [point, setPoint] = useState(null);
  const coordinate = point?.join(', ') || '';
  return <section><h2>Share a map pin</h2>
    <p>Choose a place in Qatar to share with your organization.</p>
    <QatarPicker draft={coordinate} onPick={setPoint} single/>
    {point && <p>Selected pin · {point.map(n => n.toFixed(6)).join(', ')}</p>}
    <button disabled={busy || !point} onClick={() => run(async () => {
      await api('map-pins', {latitude:point[0], longitude:point[1]});
      setPoint(null);
      await refresh();
    })}>Share selected pin</button>
    {latest && <p>Last shared map pin · {latest.latitude.toFixed(6)}, {latest.longitude.toFixed(6)}</p>}
    {latest && <MapPinLink key={latest.shared_at} pin={latest}/>}
    <RoadPlanner point={point} api={api}/>
  </section>;
}
