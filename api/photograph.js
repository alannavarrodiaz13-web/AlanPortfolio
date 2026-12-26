import {master,delivery,project} from "../server/_private/originals.js"
import {serveGallery,priceOf,validPrice} from "../server/_private/gallery.js"

export default async function handler(req,res){
 res.setHeader("Cache-Control","private, no-store")
 res.setHeader("Referrer-Policy","no-referrer")
 const {PRINT_SALES:mode,STRIPE_SECRET_KEY:key}=process.env
 const enabled=["live","test"].includes(mode)&&["sk","rk"].some(prefix=>key?.startsWith(prefix+"_"+mode+"_"))
 const stripe=async(path,body)=>{
  const response=await fetch("https://api.stripe.com/v1/checkout/sessions"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+key,"Stripe-Version":"2024-06-20"},body,signal:AbortSignal.timeout(10000)})
  if(!response.ok)throw Error()
  return response.json()
 }
 try{
  if(req.method==="GET"&&(req.query.gallery==="1"||req.query.preview!==undefined))return await serveGallery(req,res)
  if(req.method==="POST"&&req.body?.session){
   if(!enabled||mode!=="live"||!new RegExp("^cs_"+mode+"_[a-zA-Z0-9]{10,240}$").test(req.body.session))return res.status(403).end()
   const session=await stripe("/"+req.body.session)
   if(session.livemode!==(mode==="live"))return res.status(403).end()
   return res.json(await delivery(session))
  }
  const p=await project(req.method==="GET"?req.query.id:req.body?.id)
  if(!p)return res.status(404).end()
  const record=await master(p.id)
  const price=await priceOf(p.id)
  if(!validPrice(price))throw Error()
  const active=!!(enabled&&mode==="live"&&process.env.STRIPE_PUBLIC_KEY?.startsWith("pk_live_")&&record?.active)
  if(req.method==="GET")return res.json({active,price,mode:active?mode:"off",pub:active?process.env.STRIPE_PUBLIC_KEY:undefined})
  if(req.method!=="POST"||!active||req.body.accepted!==true||req.body.amount!==price)return res.status(409).end()
  const body=new URLSearchParams({
   mode:"payment",ui_mode:"embedded",redirect_on_completion:"never","payment_method_types[0]":"card",
   "line_items[0][price_data][product_data][name]":p.title+" · High-resolution JPEG · Personal use",
   "line_items[0][price_data][currency]":"eur","line_items[0][price_data][unit_amount]":String(price),"line_items[0][quantity]":"1",
   "metadata[kind]":"personal-jpeg","metadata[photo]":String(p.id),"metadata[version]":record.version,"metadata[price]":String(price),
   "payment_intent_data[description]":p.title+" · Personal download #"+p.id
  })
  const hosted=req.body.hosted===true
  if(hosted){
   body.delete("ui_mode");body.delete("redirect_on_completion")
   body.set("success_url","https://alannavarro.vercel.app/#download={CHECKOUT_SESSION_ID}")
   body.set("cancel_url","https://alannavarro.vercel.app/#photo="+p.id)
  }
  const checkout=await stripe("",body)
  const verified=await stripe("/"+checkout.id)
  if(!(hosted?checkout.url:checkout.client_secret)||verified.metadata?.version!==record.version||verified.amount_total!==price||!verified.livemode)throw Error()
  return res.json(hosted?{url:checkout.url}:{secret:checkout.client_secret,session:checkout.id})
 }catch(e){if(req.method==="GET"&&req.query.gallery==="1")console.error("Gallery catalog unavailable",/^R2(?:[ _][A-Z0-9_]+| [45]\d{2})$/.test(e?.message||"")?e.message:e?.name||"Error");return res.status(503).json({error:"Unavailable"})}
}