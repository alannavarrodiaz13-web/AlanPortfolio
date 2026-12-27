import {createHash} from "node:crypto"
import {put} from "@vercel/blob"
import {printFileUrl} from "./print-files.js"
import {getGelatoApiKey} from "../lib/gelato.js"
import {validateFrame} from "./frames.js"

async function stripe(suffix){
 const response=await fetch("https://api.stripe.com/v1/checkout/sessions"+suffix,{
  headers:{Authorization:"Bearer "+process.env.STRIPE_SECRET_KEY,"Stripe-Version":"2024-06-20"},signal:AbortSignal.timeout(10000)})
 if(!response.ok)throw Error()
 return response.json()
}
export function eligible(s){
 const m=s.metadata
 return s.livemode===true&&s.status==="complete"&&s.payment_status==="paid"&&s.mode==="payment"&&s.currency==="eur"&&s.amount_total>0&&m?.provider==="Gelato"&&m.fulfillment==="manual"&&!!m.frame&&!!m.frameProduct?.startsWith("framed_poster_")
}
const ref=id=>"AN-"+createHash("sha256").update(id).digest("hex").slice(0,20)
// Checkout metadata is generated server-side from the verified catalog. Decode
// each framed cart line as its own manual fulfillment task, with paid quantity.
export function frameLines(s){
 if(s.metadata?.kind!=='physical-cart')return eligible(s)?[s]:[]
 if(s.livemode!==true||s.status!=='complete'||s.payment_status!=='paid'||s.mode!=='payment'||s.currency!=='eur'||s.amount_total<=0)return []
 const rows=[];let total=0
 for(let i=0;i<8;i++){
  const raw=s.metadata['cart'+i];if(raw===undefined)continue
  let a;try{a=JSON.parse(raw)}catch{return []}
  if(!Array.isArray(a)||a.length!==9)return []
  const [productId,variantId,provider,frame,frameProduct,,,quantity,amount]=a
  if(!Number.isInteger(quantity)||quantity<1||quantity>10||!Number.isSafeInteger(amount)||amount<100||amount>100000)return []
  total+=quantity*amount
  const line={...s,cartLine:i,quantity,amount_total:quantity*amount,metadata:{productId,variantId,provider,frame,frameProduct,printTitle:s.metadata['cartTitle'+i],country:s.metadata.country,fulfillment:'manual'}}
  if(eligible(line))rows.push(line)
 }
 return total===s.amount_total?rows:[]
}
const orderRef=s=>ref(s.id+(s.cartLine===undefined?'':':'+s.cartLine))
export function draft(s,url){
 const shipping=s.shipping_details||s.collected_information?.shipping_details
 const a=shipping?.address
 if(!eligible(s)||!a?.line1||!a.postal_code||!a.city||!shipping.name?.trim()||!s.customer_details?.email||!["ES","GB"].includes(a.country)||a.country!==s.metadata.country)throw Error()
 const [firstName,...rest]=shipping.name.trim().split(/\s+/)
 if(!rest.length)throw Error()
 const id=orderRef(s)
 return {orderType:"draft",orderReferenceId:id,customerReferenceId:id,currency:"EUR",shipmentMethodUid:"normal",
  items:[{itemReferenceId:id,productUid:s.metadata.frameProduct,quantity:s.quantity||1,files:[{type:"default",url}]}],
  shippingAddress:{firstName,lastName:rest.join(" "),addressLine1:a.line1,addressLine2:a.line2||"",city:a.city,postCode:a.postal_code,state:a.state||"",country:a.country,email:s.customer_details.email,...(s.customer_details.phone?{phone:s.customer_details.phone}:{})}}
}
export async function frameOrders({action,id,line,pathname},res){
 if(action==="paidFrames"){
  const {data}=await stripe("?status=complete&limit=100")
  return res.json({orders:data.flatMap(frameLines).map(s=>({id:s.id,line:s.cartLine,ref:orderRef(s),title:s.metadata.printTitle,frame:s.metadata.frame,size:s.metadata.frameProduct.match(/_(a[2345])[-_]/i)?.[1]?.toUpperCase(),country:s.metadata.country,amount:s.amount_total,quantity:s.quantity||1}))})
 }
 if(!/^cs_live_[a-zA-Z0-9]+$/.test(id)||!/^frames\/[a-f0-9-]{36}\.png$/.test(pathname))throw Error()
 const paid=await stripe("/"+id),s=frameLines(paid).find(s=>s.cartLine===line),m=s?.metadata
 if(!s||s.id!==id||!eligible(s)||!await validateFrame(m.productId,m.variantId,m.frame,m.frameProduct))throw Error()
 const presignedUrl=await printFileUrl(pathname)
 const body=draft(s,presignedUrl)
 const apiKey=getGelatoApiKey()
 if(!apiKey)throw Error()
 try{
  await put("frame-orders/"+orderRef(s)+".json",JSON.stringify({uid:m.frameProduct,created:Date.now()}),{access:"private",allowOverwrite:false,addRandomSuffix:false})
 }catch{return res.status(409).json({error:"No se pudo reservar el pedido. Comprueba en Gelato si ya existe "+orderRef(s)})}
 const response=await fetch("https://order.gelatoapis.com/v4/orders",{method:"POST",headers:{"X-API-KEY":apiKey,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)})
 const result=await response.json()
 if(!response.ok||result.orderType!=="draft"||result.items?.[0]?.productUid!==m.frameProduct)throw Error()
 return res.json({ok:true})
}
