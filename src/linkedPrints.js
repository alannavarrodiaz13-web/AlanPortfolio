import {validPrintifySnapshot} from './printifyCatalog.js'
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
export const linkedId=id=>"print-"+id
export const isLinkedPrint=id=>typeof id==="string"&&id.startsWith("print-")&&uuid.test(id.slice(6))
export const linkedPrints=card=>card?.printLinks||{}
export const linkedProvider=(card,id)=>linkedPrints(card)[id]?.provider||'Gelato'
export const linkedFinish=(card,id)=>linkedPrints(card)[id]?.finish||'Print'
export const hasLinkedFinish=(card,finish)=>Object.keys(linkedPrints(card)).some(id=>linkedFinish(card,id)===finish)
export function basePrintHidden(card,finish,id){
 if(finish==="Frame"&&card?.frameMode==="linked")return true
 if(!hasLinkedFinish(card,finish))return false
 const list=card?.[finish==='Frame'?'originalFrameVariants':'originalPrintVariants']
 if(id&&Array.isArray(list))return !list.includes(id)
 return card?.[finish==='Frame'?'showOriginalFrame':'showOriginalPrint']!==true
}
export function purchaseVariants(card,variants,finish){
 return variants.filter(v=>isLinkedPrint(v.id)?linkedFinish(card,v.id)===finish:
   !basePrintHidden(card,finish,v.id)&&(finish==='Frame'||v.id!=='manual-a5'))
}
export const isGelatoFinish=(uid,finish)=>typeof uid==='string'&&uid.startsWith(finish==='Frame'?'framed_':'flat_')
const printifyId=/^printify-\d{1,15}-[\w-]{1,70}$/
export function validPrintLinks(links,owner){
 return links===undefined||!!(links&&typeof links==='object'&&!Array.isArray(links)&&Object.keys(links).length<=100&&Object.entries(links).every(([id,l])=>{
  if(!l||!isLinkedPrint(id)||l.productId===owner||typeof l.title!=='string'||!l.title.trim()||l.title.length>200||l.finish!==undefined&&!['Print','Frame'].includes(l.finish))return false
  if(l.provider==='Printify')return typeof l.productId==='string'&&l.productId.length<=100&&printifyId.test(l.productId)&&typeof l.variantId==='string'&&/^\d{1,15}$/.test(l.variantId)
  return (l.provider===undefined||l.provider==='Gelato')&&uuid.test(l.variantId)&&id===linkedId(l.variantId)&&uuid.test(l.productId)
 }))
}
export function linkedVariants(card){return Object.entries(linkedPrints(card)).map(([id,l])=>({id,title:l.title,linked:true}))}
export function linkedProductIds(cards){return new Set(Object.values(cards||{}).flatMap(c=>Object.values(linkedPrints(c)).map(l=>l.productId)))}
export function addPrintLinks(card,product,label,finish='Print',makeId=()=>globalThis.crypto.randomUUID()){
 const next={...linkedPrints(card)}
 for(const v of product.variants){
  if(!v.title||(product.printify?!/^\d{1,15}$/.test(v.id):!uuid.test(v.id)||v.productUid&&!isGelatoFinish(v.productUid,finish)))continue
  if(Object.values(next).some(l=>l.productId===product.id&&l.variantId===v.id))continue
  const size=v.title.replace(/^21x29\.7 cm \/ 8x12".*/i,'A4 \u00b7 21 \u00d7 29.7 cm').replace(/ - (Horizontal|Vertical)$/i,'').trim()
  const id=product.printify?linkedId(makeId()):linkedId(v.id)
  if(!next[id])next[id]={productId:product.id,variantId:v.id,title:(size+' \u00b7 '+label.trim()).slice(0,200),...(product.printify?{provider:'Printify'}:{}),...(finish==='Frame'?{finish}:{})}
 }
 return next
}
export function removePrintLinks(card,productId){
 const removed=new Set(Object.entries(linkedPrints(card)).filter(([,l])=>l.productId===productId).map(([id])=>id))
 const clean=m=>Object.fromEntries(Object.entries(m||{}).filter(([id])=>!removed.has(id)))
 const printLinks=clean(linkedPrints(card))
 const views=card.frameMode==="linked"&&!card.nativeFrame&&!hasLinkedFinish({printLinks},"Frame")&&card.views?.some(v=>v.kind==="Print")?card.views.filter(v=>v.kind!=="Frame"):card.views
 return {...(views?{views}:{}),...(removed.has(card.defaultPrint)?{defaultPrint:""}:{}),printLinks,prices:clean(card.prices),uk:clean(card.uk),international:Object.fromEntries(Object.entries(card.international||{}).map(([c,m])=>[c,clean(m)])),disabled:(card.disabled||[]).filter(id=>!removed.has(id))}
}
export async function collectLinkedQuotes(request,productId,card,country,printifyCache=new Map()){
 const links=Object.entries(linkedPrints(card)),sources=[...new Set([productId,...links.filter(([id])=>linkedProvider(card,id)==='Gelato').map(([,l])=>l.productId)])]
 const printifySources=[...new Set(links.filter(([id])=>linkedProvider(card,id)==='Printify').map(([,l])=>l.productId))]
 const [results,pfResults]=await Promise.all([
  Promise.all(sources.map(async id=>{try{return [id,(await request({action:'quote',productId:id,country})).quotes||{}]}catch{return [id,null]}})),
  Promise.all(printifySources.map(async id=>{try{if(!printifyCache.has(id))printifyCache.set(id,request({action:'printifyRates',productId:id}));return [id,(await printifyCache.get(id)).rates?.[country]||{}]}catch{return [id,null]}}))
 ])
 const map=new Map(results),printifyMap=new Map(pfResults),quotes={...(map.get(productId)||{})}
 for(const [id,l] of links){const q=(linkedProvider(card,id)==='Printify'?printifyMap:map).get(l.productId)?.[l.variantId];if(q&&(linkedProvider(card,id)==='Printify'?q.provider==='Printify':!q.provider||q.provider==='Gelato'))quotes[id]=q}
 return {quotes,failed:[...results,...pfResults].filter(([,q])=>!q).length}
}
export function linkedSupplierVariant(card,variantId,frame,products){
 const ref=linkedPrints(card)[variantId]
 if(!isLinkedPrint(variantId)||!ref||frame||linkedProvider(card,variantId)!=='Gelato')return null
 const product=products.find(p=>p.id===ref.productId&&p.status==='active')
 const variant=product?.variants?.find(v=>v.id===ref.variantId&&v.connectionStatus==='connected'&&isGelatoFinish(v.productUid,linkedFinish(card,variantId)))
 return variant?{product,variant,ref}:null
}
export function linkedPrintifyRef(card,id,cards){
 const ref=linkedPrints(card)[id]
 if(!isLinkedPrint(id)||ref?.provider!=='Printify')return null
 const snapshot=cards[ref.productId]?.printify
 return validPrintifySnapshot(snapshot,ref.productId)&&snapshot.variants.some(v=>v.id===ref.variantId)?{ref,snapshot}:null
}
