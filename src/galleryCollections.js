import {destinations as builtIn} from "./data.js"

export const canonicalFolder=name=>name==="Costa Brava"?"Roses":name
export const collectionKey=name=>canonicalFolder(name).trim().toUpperCase()
const cleanName=value=>typeof value==="string"?value.trim().replace(/\s+/g," "):""
const validName=name=>name.length>0&&name.length<=60&&/^[\p{L}\p{N}][\p{L}\p{N} &.'\u2019()\u2013-]*$/u.test(name)
export const validCoordinates=(lat,lon)=>typeof lat==="number"&&typeof lon==="number"&&Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=-90&&lat<=90&&lon>=-180&&lon<=180
export function galleryDestinations(data={}){
 const places=[...builtIn,...(data.places||[]).map(d=>({...d,folders:[d.name]}))]
 return places.map(d=>({...d,folders:[...d.folders,...(data.collections||[]).filter(c=>c.parent===d.name).map(c=>c.name)]}))
}
export function mergePhotos(base,photos=[]){
 const edits=new Map(photos.map(p=>[p.id,p]))
 return [...base.map(p=>edits.get(p.id)||p),...photos.filter(p=>!base.some(b=>b.id===p.id))]
}
function ensureName(data,name){
 const reserved=["ALL","MAP","FEATURED",...galleryDestinations(data).flatMap(d=>[d.name,...d.folders])]
 if(reserved.some(v=>collectionKey(v)===collectionKey(name)))throw Error("Ya existe una coleccion o destino con ese nombre.")
}
export function newDestination(data,value,lat,lon){
 const name=cleanName(value)
 if(!validName(name)||!validCoordinates(lat,lon))throw Error("Revisa el nombre, latitud y longitud del destino.")
 ensureName(data,name)
 if((data.places||[]).length>=50)throw Error("Maximo de 50 nuevos destinos.")
 return {name,lat:Math.round(lat*100000)/100000,lon:Math.round(lon*100000)/100000}
}
export function newCollection(data,parent,value){
 const name=cleanName(value)
 if(!galleryDestinations(data).some(d=>d.name===parent)||!validName(name))throw Error("Revisa el nombre y el destino de la coleccion.")
 ensureName(data,name)
 if((data.collections||[]).length>=100)throw Error("Maximo de 100 nuevas colecciones.")
 return {parent,name}
}
