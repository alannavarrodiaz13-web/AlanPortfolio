import {getGelatoApiKey} from "../lib/gelato.js"
import {store} from "../lib/field.js"
export function matchFrame(uid,frame,flat){
 const colour={"Black":"black","White":"white","Natural wood":"natural-wood","Dark wood":"dark-wood"}[frame]
 const paper=flat?.match(/^flat_(a[2345](?:-8x12-inch)?)_(250-gsm-100lb-uncoated-offwhite-archival_4-0_(?:ver|hor))$/i)
 if(!paper||!colour||typeof uid!=="string"||!uid.startsWith("framed_poster_")||!uid.includes("_"+colour+"_wood_"))return false
 return uid.endsWith("_"+paper[1]+"_"+paper[2])
}
export async function validateFrame(productId,variantId,frame,uid){
 if(!/^[a-f0-9-]{36}$/.test(productId)||!uid)return false
 const r=await fetch("https://ecommerce.gelatoapis.com/v1/stores/"+store+"/products/"+productId,{headers:{"X-API-KEY":getGelatoApiKey()},signal:AbortSignal.timeout(8000)})
 if(!r.ok)return false
 const variants=(await r.json()).variants
 if(variantId==="manual-a5"){
  const base=variants.find(v=>/^flat_a[234](?:-8x12-inch)?_250-gsm-100lb-uncoated-offwhite-archival_4-0_(ver|hor)$/i.test(v.productUid))
  return !!base&&matchFrame(uid,frame,base.productUid.replace(/^flat_a[234](?:-8x12-inch)?/,"flat_a5"))
 }
 return matchFrame(uid,frame,variants.find(v=>v.id===variantId)?.productUid)
}