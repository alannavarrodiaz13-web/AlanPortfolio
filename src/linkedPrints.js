const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
export const linkedId=id=>"print-"+id
export const isLinkedPrint=id=>typeof id==="string"&&id.startsWith("print-")&&uuid.test(id.slice(6))
export const linkedPrints=card=>card?.printLinks||{}
export function validPrintLinks(links,owner){
 return links===undefined||!!(links&&typeof links==='object'&&!Array.isArray(links)&&Object.keys(links).length<=100&&Object.entries(links).every(([id,l])=>l&&isLinkedPrint(id)&&uuid.test(l.variantId)&&id===linkedId(l.variantId)&&uuid.test(l.productId)&&l.productId!==owner&&typeof l.title==='string'&&l.title.trim()&&l.title.length<=200))
}
export function linkedVariants(card){return Object.entries(linkedPrints(card)).map(([id,l])=>({id,title:l.title,linked:true}))}
export function linkedProductIds(cards){return new Set(Object.values(cards||{}).flatMap(c=>Object.values(linkedPrints(c)).map(l=>l.productId)))}
export function addPrintLinks(card,product,label){
 const next={...linkedPrints(card)}
 for(const v of product.variants){
  if(!uuid.test(v.id)||!v.title||v.productUid&&!v.productUid.startsWith('flat_'))continue
  const size=v.title.replace(/^21x29\.7 cm \/ 8x12".*/i,'A4 · 21 × 29.7 cm').replace(/ - (Horizontal|Vertical)$/i,'').trim()
  const id=linkedId(v.id)
  if(!next[id])next[id]={productId:product.id,variantId:v.id,title:(size+' · '+label.trim()).slice(0,200)}
 }
 return next
}
// Clear only removed linked print prices, never existing prints or frame prices.
export function removePrintLinks(card,productId){
 const removed=new Set(Object.entries(linkedPrints(card)).filter(([,l])=>l.productId===productId).map(([id])=>id))
 const clean=m=>Object.fromEntries(Object.entries(m||{}).filter(([id])=>!removed.has(id)))
 return {...(removed.has(card.defaultPrint)?{defaultPrint:""}:{}),printLinks:clean(linkedPrints(card)),prices:clean(card.prices),uk:clean(card.uk),international:Object.fromEntries(Object.entries(card.international||{}).map(([c,m])=>[c,clean(m)])),disabled:(card.disabled||[]).filter(id=>!removed.has(id))}
}
export async function collectLinkedQuotes(request,productId,card,country){
 const links=Object.entries(linkedPrints(card)),sources=[...new Set([productId,...links.map(([,l])=>l.productId)])]
 const results=await Promise.all(sources.map(async id=>{try{return [id,(await request({action:'quote',productId:id,country})).quotes||{}]}catch{return [id,null]}}))
 const map=new Map(results),quotes={...(map.get(productId)||{})}
 for(const [id,l] of links){const q=map.get(l.productId)?.[l.variantId];if(q)quotes[id]=q}
 return {quotes,failed:results.filter(([,q])=>!q).length}
}
export function linkedSupplierVariant(card,variantId,frame,products){
 const ref=linkedPrints(card)[variantId]
 if(!isLinkedPrint(variantId)||!ref||frame)return null
 const product=products.find(p=>p.id===ref.productId&&p.status==='active')
 const variant=product?.variants?.find(v=>v.id===ref.variantId&&v.connectionStatus==='connected'&&v.productUid?.startsWith('flat_'))
 return variant?{product,variant,ref}:null
}
