import {countries,validCountry,countryPrice} from "../src/countries.js"
import {validateFrame} from "../server/_private/frames.js"
import {catalog} from "../server/lib/showcase.js"
import {getGelatoApiKey,listStoreProducts} from "../server/lib/gelato.js"
import {store} from "../server/lib/field.js"
import {getPrintifyProduct} from "../server/_private/suppliers.js"
import {validPrintifySnapshot} from "../src/printifyCatalog.js"
import {validCart,cartAmount,validLine} from '../src/cart.js'
import {printDesignTitle} from '../src/printDesigns.js'
import {cartTracking,publicOrderRef} from "../server/_private/tracking.js"
import {isLinkedPrint,linkedSupplierVariant,linkedProvider,linkedPrintifyRef,linkedProductIds} from '../src/linkedPrints.js'

async function gelato(url,body,signal=AbortSignal.timeout(8500)){
 const response=await fetch(url,{headers:{"X-API-KEY":getGelatoApiKey(),"Content-Type":"application/json"},signal,...(body?{method:"POST",body:JSON.stringify(body)}:{})})
 if(!response.ok)throw Error("Gelato "+response.status)
 return response.json()
}
export async function quote(productId,res,country="ES",variantId){
 if(!validCountry(country)||variantId!==undefined&&(typeof variantId!=="string"||!/^[-a-f0-9]{36}$/i.test(variantId)))return res.status(400).end()
 try{
  if(!/^[a-f0-9-]{36}$/i.test(productId))return res.status(400).end()
  const p=await gelato("https://ecommerce.gelatoapis.com/v1/stores/"+store+"/products/"+productId)
  const variants=p.variants.filter(v=>(!variantId||v.id===variantId)&&v.productUid&&(!v.connectionStatus||v.connectionStatus==="connected"))
  const uids=[...new Set(variants.map(v=>v.productUid))]
  if(!uids.length)throw Error("Sin variantes")
  const issues=[]
  const costs=await pricing(uids,country,issues)
  const quotes=Object.fromEntries(variants.filter(v=>costs[v.productUid]).map(v=>[v.id,costs[v.productUid]]))
  if(!Object.keys(quotes).length&&issues.length)throw Error("Consulta incompleta")
  return res.json({quotes})
 }catch{return res.status(502).json({error:"Gelato no ha devuelto tarifas."})}
}
export function deliveryRange(min,max){
 return Number.isInteger(min)&&Number.isInteger(max)&&min>=1&&max>=min&&max<=120?{min,max}:null
}
export function gelatoDelivery(freight,uid,quantity=1){
 const methods=freight?.prices?.find(x=>x.productUid===uid)?.quantities?.find(q=>q.quantity===quantity)?.methods||[]
 const standard=methods.filter(m=>m.type==="normal"&&Number.isFinite(m.avgPrice)&&m.avgPrice>=0).sort((a,b)=>a.avgPrice-b.avgPrice)
 const method=standard[0]
 const range=deliveryRange(method?.minDays,method?.maxDays)
 return range?{...range,basis:"production-and-delivery"}:null
}
export function printifyDelivery(data,variant,country){
 const matches=(data?.data||[]).map(r=>r.attributes).filter(a=>a?.shippingType==="standard"&&String(a.variantId)===variant)
 const exact=matches.filter(a=>a.country?.code===country)
 const rows=exact.length?exact:matches.filter(a=>a.country?.code==="REST_OF_THE_WORLD")
 const valid=rows.map(a=>deliveryRange(a.handlingTime?.from,a.handlingTime?.to)).filter(Boolean)
 if(!valid.length)return null
 return {min:Math.min(...valid.map(x=>x.min)),max:Math.max(...valid.map(x=>x.max)),basis:"shipping"}
}
export async function estimateDelivery(query){
 const {productId,variantId,country,frame}=query
 const line={productId,variantId,frame,quantity:1}
 if(!validLine(line)||!validCountry(country))return null
 const {cards}=await catalog(),card=cards[productId]
 if(cartAmount(card,country,line,cards)===undefined||linkedProductIds(cards).has(productId))return null
 const linked=isLinkedPrint(variantId),provider=linked?linkedProvider(card,variantId):card.printify?"Printify":card.providers?.[variantId]||"Gelato"
 if(provider==="Printify"){
  const ref=linked?linkedPrintifyRef(card,variantId,cards):null
  const snapshot=linked?ref?.snapshot:card.printify
  const variant=linked?ref?.ref.variantId:variantId
  if(!snapshot||!variant)return null
  const p=await getPrintifyProduct(snapshot.shop,snapshot.product)
  if(!p.variants?.some(v=>String(v.id)===variant&&v.is_enabled&&v.is_available!==false)||!Number.isSafeInteger(p.blueprint_id)||!Number.isSafeInteger(p.print_provider_id))return null
  const r=await fetch("https://api.printify.com/v2/catalog/blueprints/"+p.blueprint_id+"/print_providers/"+p.print_provider_id+"/shipping/standard.json",{headers:{Authorization:"Bearer "+process.env.PRINTIFY_API_TOKEN},signal:AbortSignal.timeout(7000)})
  if(!r.ok)return null
  return printifyDelivery(await r.json(),variant,country)
 }
 if(provider!=="Gelato")return null
 let uid
 if(frame)uid=card.frameRefs?.[variantId+"-"+frame]
 else{
  const ref=linked?card.printLinks[variantId]:null
  const p=await gelato("https://ecommerce.gelatoapis.com/v1/stores/"+store+"/products/"+(ref?.productId||productId))
  uid=p.variants?.find(v=>v.id===(ref?.variantId||variantId)&&(!v.connectionStatus||v.connectionStatus==="connected"))?.productUid
 }
 if(!uid)return null
 const freight=await gelato("https://shipment.gelatoapis.com/v1/prices:search",{country,currency:"EUR",isPrivate:true,products:[{productUid:uid,quantities:[1]}]})
 return gelatoDelivery(freight,uid)
}
export async function pricing(uids,country,issues=[]){
  const freight=await gelato("https://shipment.gelatoapis.com/v1/prices:search",{country,currency:"EUR",isPrivate:true,products:uids.map(productUid=>({productUid,quantities:[1]}))})
  const costs={}
  const queue=uids.slice()
  async function worker(){
   while(queue.length){
    const uid=queue.shift()
    const methods=freight.prices.find(x=>x.productUid===uid)?.quantities?.find(q=>q.quantity===1)?.methods||[]
    const shipping=Math.min(...methods.filter(m=>m.type==="normal").map(m=>m.avgPrice).filter(n=>Number.isFinite(n)&&n>=0))
    if(!Number.isFinite(shipping))continue
    try{
     const rows=await gelato("https://product.gelatoapis.com/v3/products/"+encodeURIComponent(uid)+"/prices?country="+country+"&currency=EUR")
     const price=rows.find(r=>r.country===country&&r.currency==="EUR"&&r.quantity===1)?.price
     if(Number.isFinite(price)&&price>0)costs[uid]={base:Math.ceil(price*100),shipping:Math.ceil(shipping*100),uid,delivery:gelatoDelivery(freight,uid)}
    }catch{issues.push(uid);continue}
   }
  }
  await Promise.all(Array.from({length:5},worker))
  return costs
}
export async function frameRates({productId,country="ES"},res){
 if(!validCountry(country))return res.status(400).end()
 try{
  if(!/^[a-f0-9-]{36}$/i.test(productId))return res.status(400).end()
  const product=await gelato("https://ecommerce.gelatoapis.com/v1/stores/"+store+"/products/"+productId)
  const base="https://product.gelatoapis.com/v3/catalogs/framed-posters/products:search"
  const colors={black:"Black",white:"White","dark-wood":"Dark wood","natural-wood":"Natural wood"}
  const choices={}
  const variants=product.variants.filter(v=>/^flat_a[2345].*_250-gsm-100lb-uncoated-offwhite-archival_4-0_(ver|hor)$/i.test(v.productUid))
  const orientation=variants[0]?.productUid.slice(-3)
  if(orientation&&!variants.some(v=>v.productUid.startsWith("flat_a5")))variants.push({id:"manual-a5",productUid:"flat_a5_250-gsm-100lb-uncoated-offwhite-archival_4-0_"+orientation})
  await Promise.all(variants.map(async v=>{
   const size=v.productUid.slice(5,7).toLowerCase(),orientation=v.productUid.slice(-3)
   const format=size==="a4"?"A4-8x12-inch":size
   const response=await gelato(base,{limit:100,attributeFilters:{
     UnifiedPaperFormat:[format],Orientation:[orientation],FrameMaterial:["wood"],ProductStatus:["activated"],
     UnifiedPaperType:["250-gsm-100lb-uncoated-offwhite-archival"]
   }}).catch(e=>{if(v.id==="manual-a5")return {products:[]};throw e})
   for(const p of response.products){
    const a=p.attributes
    if(a.Orientation!==orientation||a.FrameMaterial!=="wood"||a.UnifiedPaperFormat!==format||a.ProductStatus!=="activated"||a.UnifiedPaperType!=="250-gsm-100lb-uncoated-offwhite-archival"||!colors[a.FrameColor])continue
    const key=v.id+"-"+colors[a.FrameColor]
    if(!choices[key]||a.ProductModel==="frame_and_poster_geo_simplified")choices[key]=p.productUid
   }
  }))
  const ids=[...new Set(Object.values(choices))]
  const costs=ids.length?await pricing(ids,country):{}
  const rates=Object.fromEntries(Object.entries(choices).filter(([,uid])=>costs[uid]).map(([k,uid])=>[k,{uid,...costs[uid]}]))
  return res.json({rates,count:ids.length})
 }catch{return res.status(502).json({error:"No se ha podido consultar el catálogo de marcos."})}
}
// Every line in both checkout flows is validated against the current published
// catalog and supplier availability. The browser never determines the charge.
export async function resolveLine(line,country,cards,getProduct,listProducts,checkFrame){
 const {productId,variantId,frame,amount,quantity}=line
 if(!validLine(line)||!Number.isSafeInteger(amount)||!validCountry(country))return null
 const card=cards[productId],expected=cartAmount(card,country,line,cards)
 if(expected===undefined||amount!==expected||linkedProductIds(cards).has(productId))return null
 const isPrintify=!!card?.printify&&validPrintifySnapshot(card.printify,productId)
 if(productId.startsWith('printify-')&&!isPrintify)return null
 const linked=isLinkedPrint(variantId)
 const provider=linked?linkedProvider(card,variantId):isPrintify?'Printify':card.providers?.[variantId]||'Gelato'
 let product,variant,link,printifySource
 if(isPrintify){
  printifySource=card.printify
  if(frame||!card.printify.variants.some(v=>v.id===variantId))return null
  product=await getProduct(card.printify.shop,card.printify.product)
  variant=product.variants?.find(v=>String(v.id)===variantId&&v.is_enabled&&v.is_available!==false)
 }else if(linked&&provider==='Printify'){
  const found=linkedPrintifyRef(card,variantId,cards);if(!found||frame)return null
  link=found.ref;printifySource=found.snapshot
  product=await getProduct(printifySource.shop,printifySource.product)
  variant=product?.variants?.find(v=>String(v.id)===link.variantId&&v.is_enabled&&v.is_available!==false)
 }else if(linked){
  const found=linkedSupplierVariant(card,variantId,frame,await listProducts());if(!found)return null
  ;({product,variant,ref:link}=found)
 }else{
  product=(await listProducts()).find(p=>p.id===productId&&p.status==='active')
  variant=variantId==='manual-a5'&&product&&card.providers?.[variantId]?{title:'A5 · 14.8 × 21 cm · Framed'}:product?.variants.find(v=>v.id===variantId&&v.connectionStatus==='connected')
 }
 if(!variant)return null
 const frameProduct=card.frameRefs?.[variantId+'-'+frame]
 if(frame&&provider==='Gelato'&&!await checkFrame(productId,variantId,frame,frameProduct))return null
 const title=(printDesignTitle(card)+' · '+(link?.title||variant.title||product.title)+(frame?' · '+frame+' frame':'')).slice(0,250)
 const deliverySource=provider==='Gelato'?{provider,uid:frame?frameProduct:variant.productUid,productId:link?.productId||productId,variantId:link?.variantId||variantId}:provider==='Printify'&&printifySource?{provider,blueprint:product.blueprint_id,printProvider:product.print_provider_id,variant:String(variant.id)}:null
 return {amount,quantity,title,deliverySource,metadata:{productId,variantId,country,provider,...(link&&provider==='Gelato'?{gelatoProduct:link.productId,gelatoVariant:link.variantId}:{}),...(printifySource?{printifyProduct:printifySource.product,printifyShop:printifySource.shop,...(link?{printifyVariant:link.variantId}:{})}:{}),...(frame?{frame,frameProduct:frameProduct||'manual',printTitle:card.title}:{}),fulfillment:'manual'}}
}
// Quotes for checkout are based exclusively on the already validated supplier
// references. They never affect the charged price or transmit an address.
export async function checkoutDeliveryEstimates(lines,country,{readGelato=gelato,readPrintify=async(blueprint,provider,signal)=>{
 const r=await fetch("https://api.printify.com/v2/catalog/blueprints/"+blueprint+"/print_providers/"+provider+"/shipping/standard.json",{headers:{Authorization:"Bearer "+process.env.PRINTIFY_API_TOKEN},signal})
 return r.ok?r.json():null
}}={}){
 const signal=AbortSignal.timeout(4500),memo=new Map()
 const once=(key,fn)=>{if(!memo.has(key))memo.set(key,Promise.resolve().then(fn).catch(()=>null));return memo.get(key)}
 return Promise.all(lines.map(async line=>{
  try{
   const src=line.deliverySource
   if(src?.provider==='Printify'&&Number.isSafeInteger(src.blueprint)&&Number.isSafeInteger(src.printProvider)&&src.variant){
    const rates=await once('printify:'+src.blueprint+':'+src.printProvider,()=>readPrintify(src.blueprint,src.printProvider,signal))
    return printifyDelivery(rates,src.variant,country)
   }
   if(src?.provider!=='Gelato')return null
   let uid=src.uid
   if(!uid&&src.productId&&src.variantId){
    const product=await once('gelato-product:'+src.productId,()=>readGelato("https://ecommerce.gelatoapis.com/v1/stores/"+store+"/products/"+src.productId,undefined,signal))
    uid=product?.variants?.find(v=>v.id===src.variantId&&(!v.connectionStatus||v.connectionStatus==='connected'))?.productUid
   }
   if(typeof uid!=='string'||!uid||signal.aborted)return null
   const quantity=line.quantity
   const freight=await once('gelato-rate:'+uid+':'+quantity,()=>readGelato("https://shipment.gelatoapis.com/v1/prices:search",{country,currency:'EUR',isPrivate:true,products:[{productUid:uid,quantities:[quantity]}]},signal))
   return gelatoDelivery(freight,uid,quantity)
  }catch{return null}
 }))
}
export function checkoutDeliveryMessage(lines,estimates,country){
 const clean=value=>String(value||'').replace(/[\[\]<>*_\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim().slice(0,40)
 const labels=lines.map((_,i)=>{
  const estimate=estimates[i],range=deliveryRange(estimate?.min,estimate?.max)
  if(!range)return 'delivery estimate unavailable'
  const days=range.min===range.max?String(range.min):range.min+'-'+range.max
  if(estimate.basis==='production-and-delivery')return days+' calendar days (production + delivery)'
  if(estimate.basis==='shipping')return 'typically 2-7 business days of production + '+days+' days shipping'
  return 'delivery estimate unavailable'
 })
 const details=labels.every(l=>l===labels[0])?labels[0]:lines.map((line,i)=>(clean(line.title)||'Item '+(i+1))+': '+labels[i]).join('\n')
 return 'Estimated delivery to '+countries[country]+' (standard shipping included):\n'+details+'\nEstimates start when items are sent for production; dates vary by address and are not guaranteed.'+(lines.length>1?' Items may arrive separately.':'')
}
export async function addCheckoutDelivery(body,lines,country,deps){
 const estimates=await checkoutDeliveryEstimates(lines,country,deps)
 // Stripe renders this beside the delivery address in its own checkout,
 // before payment. Shipping is already included in the item prices.
 body.set('custom_text[shipping_address][message]',checkoutDeliveryMessage(lines,estimates,country))
}
const stripeHeaders=key=>({Authorization:'Bearer '+key,'Stripe-Version':'2024-06-20'})
export default async function checkout(req,res){
 res.setHeader("Cache-Control","no-store")
 const {STRIPE_SECRET_KEY:key,STRIPE_PUBLIC_KEY:pub,PRINT_SALES:mode}=process.env
 const enabled=["live","test"].includes(mode)&&["sk","rk"].some(prefix=>key?.startsWith(prefix+"_"+mode+"_"))&&pub?.startsWith("pk_"+mode+"_")
 if(req.method==="GET"&&req.query?.delivery==="1"){
  try{const delivery=await estimateDelivery(req.query);res.setHeader("Cache-Control",delivery?"public, max-age=60, s-maxage=1800":"public, max-age=30");return res.json({delivery})}catch{return res.json({delivery:null})}
 }
 if(req.method==="GET"&&req.query?.cartSession!==undefined){
  const session=req.query.cartSession
  if(!enabled||typeof session!=='string'||!new RegExp('^cs_'+mode+'_[a-zA-Z0-9]{10,240}$').test(session))return res.status(403).end()
  try{
   const r=await fetch('https://api.stripe.com/v1/checkout/sessions/'+session,{headers:stripeHeaders(key),signal:AbortSignal.timeout(8500)})
   const s=await r.json();if(!r.ok||s.id!==session||s.metadata?.kind!=='physical-cart'||s.livemode!==(mode==='live')||s.status!=='complete'||s.payment_status!=='paid')return res.status(409).end()
   return res.json({paid:true,test:mode==='test',...(mode==='live'?{reference:publicOrderRef(s.id),tracking:cartTracking(s)}:{})})
  }catch{return res.status(502).end()}
 }
 if(req.method==="GET")return res.json(enabled?{pub,mode}:{mode:"off"})
 if(req.method!=="POST")return res.status(405).end()
 if(!enabled)return res.status(503).end()
 if(req.body?.items!==undefined){
  const {items,country}=req.body
  if(!validCountry(country)||!validCart(items)||items.some(l=>!Number.isSafeInteger(l.amount)))return res.status(400).end()
  try{
   const {cards,revision}=await catalog()
   let gelatoProducts;const suppliers=new Map()
   const list=()=>gelatoProducts??=listStoreProducts(store)
   const get=(shop,id)=>{const k=shop+':'+id;if(!suppliers.has(k))suppliers.set(k,getPrintifyProduct(shop,id));return suppliers.get(k)}
   const resolved=await Promise.all(items.map(l=>resolveLine(l,country,cards,get,list,validateFrame)))
   if(resolved.some(l=>!l))return res.status(409).end()
   const body=new URLSearchParams({mode:'payment','payment_method_types[0]':'card','shipping_address_collection[allowed_countries][0]':country,success_url:'https://alannavarro.vercel.app/#cart-received={CHECKOUT_SESSION_ID}',cancel_url:'https://alannavarro.vercel.app/#shop','metadata[kind]':'physical-cart','metadata[country]':country,'metadata[revision]':revision,'metadata[fulfillment]':'manual','payment_intent_data[description]':'Alan Navarro · Shop order'})
   for(const [i,l] of resolved.entries()){
    const root='line_items['+i+']',m=l.metadata
    body.set(root+'[price_data][currency]','eur');body.set(root+'[price_data][unit_amount]',String(l.amount));body.set(root+'[price_data][product_data][name]',l.title);body.set(root+'[quantity]',String(l.quantity))
    // Keep immutable supplier identifiers and paid quantities visible to the owner.
    const compact=JSON.stringify([m.gelatoProduct||m.productId,m.gelatoVariant||m.printifyVariant||m.variantId,m.provider,m.frame||'',m.frameProduct||'',m.printifyShop||'',m.printifyProduct||'',l.quantity,l.amount])
    if(compact.length>500)return res.status(409).end()
    body.set('metadata[cart'+i+']',compact);body.set('metadata[cartTitle'+i+']',l.title)
    for(const [k,v] of Object.entries(m))body.set(root+'[price_data][product_data][metadata]['+k+']',v)
   }
   await addCheckoutDelivery(body,resolved,country)
   const response=await fetch('https://api.stripe.com/v1/checkout/sessions',{method:'POST',headers:stripeHeaders(key),body,signal:AbortSignal.timeout(10000)})
   const s=await response.json();if(response.ok&&s.url&&typeof s.id==='string')return res.json({url:s.url,session:s.id})
  }catch{}
  return res.status(502).end()
 }
 const {productId,variantId,amount,frame,country="ES"}=req.body||{}
 if(![productId,variantId].every(v=>typeof v==="string"&&/^[\w-]{1,100}$/.test(v)))return res.status(400).end()
 try{
  const {cards,revision}=await catalog()
  const resolved=await resolveLine({productId,variantId,frame,amount,quantity:1},country,cards,getPrintifyProduct,()=>listStoreProducts(store),validateFrame)
  if(!resolved)return res.status(409).end()
  const {title,metadata}=resolved
  const body=new URLSearchParams({
    mode:"payment",ui_mode:"embedded",redirect_on_completion:"never",
    "payment_method_types[0]":"card","shipping_address_collection[allowed_countries][0]":country,
    "line_items[0][price_data][currency]":"eur",
    "line_items[0][price_data][unit_amount]":String(amount),
    "line_items[0][price_data][product_data][name]":title,
    "line_items[0][quantity]":"1","payment_intent_data[description]":title
  })
  if(req.body.hosted===true){
    body.delete("ui_mode");body.delete("redirect_on_completion")
    body.set("success_url","https://alannavarro.vercel.app/#order-received")
    body.set("cancel_url","https://alannavarro.vercel.app/#shop")
  }
  for(const [k,v] of Object.entries({...metadata,revision})){
    body.set("metadata["+k+"]",v);body.set("payment_intent_data[metadata]["+k+"]",v)
  }
  await addCheckoutDelivery(body,[resolved],country)
  const response=await fetch("https://api.stripe.com/v1/checkout/sessions",{
   method:"POST",headers:{Authorization:"Bearer "+key,"Stripe-Version":"2024-06-20"},body,signal:AbortSignal.timeout(10000)
  })
  const data=await response.json()
  if(response.ok&&req.body.hosted===true&&data.url)return res.json({url:data.url})
  if(response.ok&&data.client_secret)return res.json({secret:data.client_secret})
 }catch{ /* Never return credentials or upstream errors. */ }
 return res.status(502).end()
}
