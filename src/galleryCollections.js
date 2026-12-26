import {destinations as builtIn} from "./data.js"

export const canonicalFolder=name=>name==="Costa Brava"?"Roses":name
export const collectionKey=name=>canonicalFolder(name).trim().toUpperCase()
export function galleryDestinations(data={}){
 return builtIn.map(d=>({...d,folders:[...d.folders,...(data.collections||[]).filter(c=>c.parent===d.name).map(c=>c.name)]}))
}
export function mergePhotos(base,photos=[]){
 const edits=new Map(photos.map(p=>[p.id,p]))
 return [...base.map(p=>edits.get(p.id)||p),...photos.filter(p=>!base.some(b=>b.id===p.id))]
}
export function newCollection(data,parent,value){
 const name=typeof value==="string"?value.trim().replace(/\s+/g," "):""
 if(!builtIn.some(d=>d.name===parent)||!name||name.length>60||!/^[\p{L}\p{N}][\p{L}\p{N} &.'’()–-]*$/u.test(name))throw Error("Revisa el nombre y el destino de la colección.")
 const reserved=["ALL","MAP","FEATURED",...builtIn.map(d=>d.name),...galleryDestinations(data).flatMap(d=>d.folders)]
 if(reserved.some(v=>collectionKey(v)===collectionKey(name)))throw Error("Ya existe una colección con ese nombre.")
 if((data.collections||[]).length>=100)throw Error("Máximo de 100 nuevas colecciones.")
 return {parent,name}
}
