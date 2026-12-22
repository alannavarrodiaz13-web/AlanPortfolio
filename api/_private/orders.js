import {createHash} from "node:crypto"
import {put,head,issueSignedToken,presignUrl} from "@vercel/blob"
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
export function draft(s,url){
 const shipping=s.shipping_details||s.collected_information?.shipping_details
 const a=shipping?.address
 if(!eligible(s)||!a?.line1||!a.postal_code||!a.city||!shipping.name?.trim()||!s.customer_details?.email||!["ES","GB"].includes(a.country)||a.country!==s.metadata.country)throw Error()
 const [firstName,...rest]=shipping.name.trim().split(/\s+/)
 if(!rest.length)throw Error()
 const id=ref(s.id)
 return {orderType:"draft",orderReferenceId:id,customerReferenceId:id,currency:"EUR",shipmentMethodUid:"normal",
  items:[{itemReferenceId:id,productUid:s.metadata.frameProduct,quantity:1,files:[{type:"default",url}]}],
  shippingAddress:{firstName,lastName:rest.join(" "),addressLine1:a.line1,addressLine2:a.line2||"",city:a.city,postCode:a.postal_code,state:a.state||"",country:a.country,email:s.customer_details.email,...(s.customer_details.phone?{phone:s.customer_details.phone}:{})}}
}
export async function frameOrders({action,id,pathname},res){
 if(action==="paidFrames"){
  const {data}=await stripe("?status=complete&limit=100")
  return res.json({orders:data.filter(eligible).map(({id,metadata:m,amount_total})=>({id,ref:ref(id),title:m.printTitle,frame:m.frame,size:m.frameProduct.match(/_(a[234])[-_]/i)?.[1]?.toUpperCase(),country:m.country,amount:amount_total}))})
 }
 if(!/^cs_live_[a-zA-Z0-9]+$/.test(id)||!/^frames\/[a-f0-9-]{36}\.png$/.test(pathname))throw Error()
 const s=await stripe("/"+id),m=s.metadata
 if(s.id!==id||!eligible(s)||!await validateFrame(m.productId,m.variantId,m.frame,m.frameProduct))throw Error()
 const file=await head(pathname)
 if(file.contentType!=="image/png"||file.size<1000)throw Error()
 const signed=await issueSignedToken({pathname,operations:["get","head"],validUntil:Date.now()+86400000})
 const {presignedUrl}=await presignUrl(signed,{access:"private",operation:"get",pathname})
 const body=draft(s,presignedUrl)
 const apiKey=getGelatoApiKey()
 if(!apiKey)throw Error()
 try{
  await put("frame-orders/"+ref(id)+".json",JSON.stringify({uid:m.frameProduct,created:Date.now()}),{access:"private",allowOverwrite:false,addRandomSuffix:false})
 }catch{return res.status(409).json({error:"No se pudo reservar el pedido. Comprueba en Gelato si ya existe "+ref(id)})}
 const response=await fetch("https://order.gelatoapis.com/v4/orders",{method:"POST",headers:{"X-API-KEY":apiKey,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)})
 const result=await response.json()
 if(!response.ok||result.orderType!=="draft"||result.items?.[0]?.productUid!==m.frameProduct)throw Error()
 return res.json({ok:true})
}