import {destinationName} from './destinationNames.js'
import {destinations as builtIn,projects as baseProjects} from "./data.js"
import {validOrder} from "./displayOrder.js"

export const canonicalFolder=name=>typeof name==="string"&&name.toLowerCase()==="costa brava"?"Roses":destinationName(name)
export const collectionKey=name=>typeof name==="string"?canonicalFolder(name).trim().toUpperCase():""
const cleanName=value=>typeof value==="string"?value.trim().replace(/\s+/g," "):""
const validName=name=>name.length>0&&name.length<=60&&/^[\p{L}\p{N}][\p{L}\p{N} &.'\u2019()\u2013-]*$/u.test(name)
export const validCoordinates=(lat,lon)=>typeof lat==="number"&&typeof lon==="number"&&Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=-90&&lat<=90&&lon>=-180&&lon<=180
export function galleryDestinations(data={}){
 const removed=new Set((data.removedBuiltIn||[]).map(collectionKey))
 const places=[...builtIn.filter(d=>!removed.has(collectionKey(d.name))).map(d=>({...d,folders:d.folders.filter(f=>!removed.has(collectionKey(f)))})),...(data.places||[]).map(d=>({...d,name:destinationName(d.name),folders:[destinationName(d.name)]}))]
 return places.map(d=>{const folders=[...d.folders,...(data.collections||[]).filter(c=>destinationName(c.parent)===d.name).map(c=>c.name)];return {...d,folders:folders.length?folders:[d.name]}})
}
export function mergePhotos(base,photos=[]){
 const edits=new Map(photos.map(p=>[p.id,p]))
 return [...base.map(p=>edits.get(p.id)||p),...photos.filter(p=>!base.some(b=>b.id===p.id))].map(p=>{const location=destinationName(p.location),albums=p.albums?.map(destinationName);return location!==p.location||albums?.some((a,i)=>a!==p.albums[i])?{...p,location,...(albums?{albums}:{})}:p})
}
function ensureName(data,name){
 const reserved=["ALL","MAP","FEATURED",...galleryDestinations(data).flatMap(d=>[d.name,...d.folders])]
 if(reserved.some(v=>collectionKey(v)===collectionKey(name)))throw Error("Ya existe una coleccion o destino con ese nombre.")
}
export function newDestination(data,value,lat,lon){
 const name=destinationName(cleanName(value))
 if(!validName(name)||!validCoordinates(lat,lon))throw Error("Revisa el nombre, latitud y longitud del destino.")
 ensureName(data,name)
 if((data.places||[]).length>=50)throw Error("Maximo de 50 nuevos destinos.")
 return {name,lat:Math.round(lat*100000)/100000,lon:Math.round(lon*100000)/100000}
}
export function newCollection(data,parent,value){
 parent=destinationName(parent)
 const name=destinationName(cleanName(value))
 if(!galleryDestinations(data).some(d=>d.name===parent)||!validName(name))throw Error("Revisa el nombre y el destino de la coleccion.")
 ensureName(data,name)
 if((data.collections||[]).length>=100)throw Error("Maximo de 100 nuevas colecciones.")
 return {parent,name}
}

const defaultTitles=["Giraffe & Birds","Ostrich","Leopard","Cheetah","Giraffe","Elephants"]
const defaultFeaturedDescriptions={
 "Giraffe & Birds":"One of my favourite photographs from the trip, capturing a giraffe in profile with three birds adding movement to the scene.",
 "Ostrich":"An ostrich standing alone in the open Serengeti, surrounded by a simple landscape that lets its shape stand out.",
 "Leopard":"The animal I most wanted to see in Tanzania, photographed sleeping peacefully among the branches of a tree.",
 "Cheetah":"A mother cheetah looking back towards us while her cubs were feeding, creating a brief moment of eye contact.",
 "Giraffe":"A close portrait of a giraffe with its long neck disappearing from the frame and soft light falling across its face.",
 "Elephants":"A family of elephants moving together through the Serengeti, capturing the quiet connection and scale of the group."
}
export const featuredDescriptionLimit=350
export function featuredDescription(data,p){
 if(!p)return ""
 if(Object.hasOwn(data.featuredDescriptions||{},p.id))return data.featuredDescriptions[p.id]
 return (data.photos?.some(x=>x.id===p.id)?p.story:defaultFeaturedDescriptions[p.title]||p.story)||""
}
export function featuredIds(data={}){
 return Array.isArray(data.featured)?data.featured:defaultTitles.map(t=>baseProjects.find(p=>p.title.toLowerCase()===t.toLowerCase())?.id).filter(Boolean)
}
export function validateFeatured(data,ids){
 const available=new Set(mergePhotos(baseProjects,data.photos).map(p=>p.id))
 if(!Array.isArray(ids)||ids.length>250||new Set(ids).size!==ids.length||ids.some(id=>!Number.isSafeInteger(id)||!available.has(id)))throw Error("Revisa la selección de fotografías destacadas.")
 return [...ids]
}
export function validateFeaturedDescriptions(data,ids,value){
 const allowed=new Set(ids.map(String))
 if(value===undefined)return Object.fromEntries(Object.entries(data.featuredDescriptions||{}).filter(([id])=>allowed.has(id)))
 if(!value||typeof value!=="object"||Array.isArray(value)||Object.entries(value).some(([id,description])=>!allowed.has(id)||typeof description!=="string"||description.length>featuredDescriptionLimit))throw Error("Revisa las descripciones breves de Featured.")
 return Object.fromEntries(Object.entries(value).map(([id,description])=>[id,description.trim()]))
}

// Deletes only organization, never JPGs, license records, prices or existing downloads.
export function collectionRemovalPlan(data,base,name,kind){
 name=destinationName(name)
 const destinations=galleryDestinations(data)
 const dest=kind==="destination"?destinations.find(d=>d.name===name):kind==="folder"?destinations.find(d=>d.folders.includes(name)&&d.name!==name):null
 if(!dest)throw Error("La colección ya no existe.")
 const keys=new Set((kind==="destination"?[dest.name,...dest.folders]:[name]).map(collectionKey))
 const removed=new Set((data.removedBuiltIn||[]).map(collectionKey))
 if(kind==="destination"&&builtIn.some(d=>d.name===name))removed.add(collectionKey(name))
 if(kind==="folder"&&builtIn.some(d=>d.name===dest.name&&d.folders.includes(name)))removed.add(collectionKey(name))
 const next={...data,removedBuiltIn:[...removed],places:(data.places||[]).filter(d=>kind!=="destination"||destinationName(d.name)!==name),collections:(data.collections||[]).filter(c=>kind==="destination"?destinationName(c.parent)!==name:destinationName(c.name)!==name)}
 const remaining=galleryDestinations(next)
 if(!remaining.length)throw Error("Crea otro destino antes de eliminar el último.")
 const photos=mergePhotos(base,data.photos),affected=photos.filter(p=>keys.has(collectionKey(p.location)))
 return {next,keys,affected,remaining,photos}
}
export function removeGalleryCollection(data,base,name,kind,moveTo){
 const {next,keys,affected,remaining,photos}=collectionRemovalPlan(data,base,name,kind)
 const folders=remaining.flatMap(d=>d.folders).map(canonicalFolder)
 const target=canonicalFolder(moveTo)
 if(affected.length&&!folders.includes(target))throw Error("Selecciona una colección de destino para conservar las fotografías.")
 const edited=new Map((data.photos||[]).map(p=>[p.id,p]))
 for(const p of photos){
  const relocate=keys.has(collectionKey(p.location)),albums=p.albums?.filter(a=>!keys.has(collectionKey(a)))
  if(relocate||albums?.length!==p.albums?.length)edited.set(p.id,{...p,...(relocate?{location:target}:{}),...(albums?{albums}:{})})
 }
 return {...next,photos:[...edited.values()]}
}

export function validatePhotoOrder(data,ids){
 const available=new Set(mergePhotos(baseProjects,data.photos).map(p=>p.id))
 if(!validOrder(ids,id=>Number.isSafeInteger(id)&&available.has(id))||ids.length!==available.size)throw Error("Revisa el orden: deben estar todas las fotografias actuales una sola vez.")
 return [...ids]
}
