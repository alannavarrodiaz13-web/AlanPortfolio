// Only explicitly imported Printify products are part of the public portfolio.
export const printifyRefValid=(shop,product)=>typeof shop==="string"&&/^\d{1,15}$/.test(shop)&&typeof product==="string"&&/^[\w-]{1,70}$/.test(product)
export const printifyCardId=(shop,product)=>"printify-"+shop+"-"+product
export function printifyImage(url){
 if(typeof url!=="string"||url.length>2048)return false
 try{const u=new URL(url);return u.protocol==="https:"&&!u.username&&!u.password&&(u.hostname==="printify.com"||u.hostname.endsWith(".printify.com"))}catch{return false}
}
export function validPrintifySnapshot(s,key){
 return !!(s&&printifyRefValid(s.shop,s.product)&&key===printifyCardId(s.shop,s.product)&&key.length<=100&&typeof s.title==="string"&&s.title.length<=200&&Array.isArray(s.photos)&&s.photos.length<=30&&s.photos.every(printifyImage)&&Array.isArray(s.variants)&&s.variants.length>0&&s.variants.length<=500&&new Set(s.variants.map(v=>v?.id)).size===s.variants.length&&s.variants.every(v=>v&&typeof v.id==="string"&&/^\d{1,15}$/.test(v.id)&&typeof v.title==="string"&&v.title.length<=200&&(v.photo===null||printifyImage(v.photo))))
}
export function printifyItems(cards){
 return Object.entries(cards||{}).flatMap(([id,card])=>validPrintifySnapshot(card?.printify,id)?[{id,title:card.printify.title,photos:card.printify.photos,variants:card.printify.variants,printify:true}]:[])
}
export function importPrintifyCard(snapshot,existing,{title,description,source}={}){
 const id=printifyCardId(snapshot.shop,snapshot.product)
 if(!validPrintifySnapshot(snapshot,id))throw Error("No se pudo verificar el producto de Printify.")
 const providers=Object.fromEntries(snapshot.variants.map(v=>[v.id,"Printify"]))
 const views=snapshot.photos.slice(0,6).map((_,i)=>({kind:"Mockup",label:"View "+(i+1),src:"gelato:"+i,models:{}}))
 if(source)views.push({kind:"Detail",label:"Design",src:source,models:{}})
 if(existing){
  const fallback=views[0]?.src||existing.views.find(v=>/^(photo|png):/.test(v.src))?.src
  if(!fallback)throw Error("Printify todavía no tiene mockups. Reintenta más tarde.")
  const updated=existing.views.map(v=>({...v,src:v.src.startsWith("gelato:")&&Number(v.src.split(":")[1])>=snapshot.photos.length?fallback:v.src,models:Object.fromEntries(Object.entries(v.models||{}).filter(([id,src])=>providers[id]&&(!src.startsWith("gelato:")||Number(src.split(":")[1])<snapshot.photos.length)))}))
  const refreshed=views.filter(v=>v.kind==="Mockup");
  return {...existing,printify:snapshot,providers,disabled:existing.disabled.filter(id=>providers[id]),views:updated.some(v=>v.src.startsWith("gelato:"))?updated:[...refreshed,...updated].slice(0,30)}
 }
 if(!views.length)throw Error("Printify todavía no ha generado los mockups de este producto. Reintenta en unos minutos.")
 return {title:(title||snapshot.title).slice(0,200),description:(description||(/tote/i.test(snapshot.title)?"Tote bag":"")).slice(0,200),hidden:false,sale:false,disabled:[],views,providers,printify:snapshot}
}
