import {destinationKey} from './destinationNames.js'
// Keep public navigation in the URL, without involving Studio or checkout routes.
export function parseRoute(hash=""){
 const value=hash.replace(/^#/,""),params=new URLSearchParams(value);
 if(["shop","about","contact"].includes(value))return {page:value,category:"FEATURED",landing:false};
 const category=destinationKey(params.get("works"));
 if(category&&category.length<=60)return {page:"home",category,landing:category==="MAP"};
 const id=params.get("photo");
 if(id&&/^\d+$/.test(id)&&Number.isSafeInteger(Number(id))&&Number(id)>0){
  const raw=params.get("from"),from=raw==="home"||raw?.startsWith("works=")?raw:null;
  return {...parseRoute(from==="home"?"":from||""),photoId:Number(id),from};
 }
 return {page:"home",category:"FEATURED",landing:true};
}
export function routeHash(route){
 if(route.photoId){const params=new URLSearchParams({photo:String(route.photoId)});if(route.from)params.set("from",route.from);return "#"+params;}
 if(route.page!=="home")return "#"+route.page;
 if(route.landing&&route.category==="FEATURED")return "";
 return "#"+new URLSearchParams({works:destinationKey(route.category)});
}
export function collectionBack(destinations,category){
 if(destinations.some(d=>destinationKey(d.name)===destinationKey(category)))return null;
 return destinations.find(d=>d.folders.some(folder=>destinationKey(folder)===destinationKey(category)))?.name||null;
}
