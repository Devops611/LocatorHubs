const tileSize=256;
export function routeMap(points){
  function project([lat,lon],zoom){
    const world=tileSize*2**zoom;
    const sin=Math.sin(lat*Math.PI/180);
    return [(lon+180)/360*world,(0.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))*world];
  }
  let zoom=18, bounds;
  for(;zoom>=0;zoom--){
    const pixels=points.map(p=>project(p,zoom));
    const xs=pixels.map(p=>p[0]),ys=pixels.map(p=>p[1]);
    bounds=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
    if(zoom===0 || (bounds[2]-bounds[0]<=550 && bounds[3]-bounds[1]<=180))break;
  }
  const left=(bounds[0]+bounds[2]-600)/2,top=(bounds[1]+bounds[3]-230)/2;
  const tiles=[];
  for(let x=Math.floor(left/tileSize);x<=Math.floor((left+600)/tileSize);x++){
    for(let y=Math.floor(top/tileSize);y<=Math.floor((top+230)/tileSize);y++){
      if(y<0||y>=2**zoom)continue;
      const tileX=((x%2**zoom)+2**zoom)%2**zoom;
      tiles.push({url:`https://tile.openstreetmap.org/${zoom}/${tileX}/${y}.png`,x:x*tileSize-left,y:y*tileSize-top});
    }
  }
  function position(coordinate){
    const [x,y]=project(coordinate,zoom);
    return [x-left,y-top];
  }
  return {tiles,position};
}
