import React,{useEffect} from 'react';
import {AdvancedMarker,useMap} from '@vis.gl/react-google-maps';
export interface SafetyPoint {id:string;title:string;place:string;lat:number;lng:number;color:string;outlined?:boolean}
export interface SafetyPolygon {id:string;title:string;ring:{lat:number;lng:number}[];color:string}
export function SafetyMapLayers({points,polygons,select,focus}:{points:SafetyPoint[];polygons:SafetyPolygon[];select:(id:string)=>void;focus?:SafetyPoint}) {
  const map=useMap();
  useEffect(()=>{
    if (!map) return;
    const shapes=polygons.map(p=>{
      const shape=new google.maps.Polygon({map,paths:p.ring,strokeColor:p.color,strokeWeight:2,fillColor:p.color,fillOpacity:.12});
      shape.addListener('click',()=>select(p.id));
      return shape;
    });
    return ()=>shapes.forEach(p=>{google.maps.event.clearInstanceListeners(p);p.setMap(null);});
  },[map,polygons,select]);
  useEffect(()=>{if(map && focus){map.panTo({lat:focus.lat,lng:focus.lng});map.setZoom(13);}},[map,focus?.id]);
  return <>{points.map(p=><AdvancedMarker key={p.id} position={{lat:p.lat,lng:p.lng}} title={p.title+' · '+p.place} onClick={()=>select(p.id)}>
    <span aria-hidden="true" className="block h-5 w-5 rounded-full shadow-md" style={{background:p.outlined?'white':p.color,border:'3px solid '+(p.outlined?p.color:'white')}}/>
  </AdvancedMarker>)}</>;
}

