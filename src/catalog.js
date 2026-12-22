import {designs} from "./designs.js"
export const names=["Field Notes 01 - Elephants - A4","Field Notes 02 - Giraffe & Birds - A4","Field Notes 03 - Focus on the freedom - A4","Butterfly I · Tote","Just here · iPhone 16 Pro Max"]
export const ids=["aa4faed6-d020-4f09-a968-ed0605e7d6df","201c3719-7a04-41d5-95fc-11751fb6b8be","81703245-7ec0-48d4-b6c5-66c831ef5003","a9c2b4d0-4290-4481-a37d-9fd8db5c3454","c4c59289-0991-432a-b0a5-a9e1db3bbc52"]
export function products(list){
 return list.map(p=>{
  const index=ids.includes(p.id)?ids.indexOf(p.id):names.indexOf(p.title)
  const phone=p.variants.some(v=>/iphone/i.test(v.title))
  const original=designs[index]?.[2]||(p.id==="1fce759e-cd87-4f8d-9d49-f9a1952bcb3b"?"artyy":null)
  return {...p,index,phone,original:original?"/photos/"+original+".jpg":null}
 }).sort((a,b)=>(a.index<0?99:a.index)-(b.index<0?99:b.index))
}
export const newView=(kind,src,label=kind)=>({kind,src,label,models:{}})
export function defaults(p){
 const i=p.index,print=i>=0&&i<3
 const views=print?["Print","Frame","Photograph"].map(k=>newView(k,"original")):
 p.photos.slice(0,p.phone?1:6).map((_,n)=>newView("Mockup","gelato:"+n,p.phone?"Mockup":"View "+(n+1)))
 if(!print&&p.original)views.push(newView("Photograph","original"),newView("Detail","original"))
 return {title:designs[i]?.[0]||p.title,description:print?designs[i][1]+" · Museum-quality matte paper":i===3?"Tote bag · Garraf":i===4?"Phone case · Roses":p.phone?"Phone case":/tote/i.test(p.title)?"Tote bag · Natural cotton":p.variants.length===1?p.variants[0].title:"",hidden:false,disabled:[],views}
}
export const labelOf=v=>v?.title.replace(/^Apple - /i,"")||""
export function imageFor(p,src){
 if(src==="original")return window.portfolioPhotos?.[p.original]??p.original
 if(src.startsWith("photo:"))return "/api/studio?image="+src.slice(6)
 return p.photos[Number(src.split(":")[1])]
}
export function variantPhoto(p,v){
 if(!v?.photo)return null
 const same=x=>x?.split("?")[0]===v.photo.split("?")[0]
 return p.variants.some(other=>other.id!==v.id&&same(other.photo))?null:v.photo
}
export async function fetchShop(){
 const [store,settings]=await Promise.all(["/api/gelato/products","/api/studio"].map(async url=>{
  const r=await fetch(url,{cache:"no-store"})
  if(!r.ok)throw Error("No se pudo cargar la tienda.")
  return r.json()
 }))
 return {items:products(store.products),...settings}
}

export function suggested(base,shipping){
 return Math.ceil((base+shipping+600+25)/(1/1.21-.015))
}
export const fonts=["Arial","Georgia","Verdana","Times New Roman","Courier New","Trebuchet MS"]
export const euros=cents=>(cents/100).toFixed(2)+" €"
