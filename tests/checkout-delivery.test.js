import test from 'node:test'
import assert from 'node:assert/strict'
import {checkoutDeliveryEstimates,checkoutDeliveryMessage,addCheckoutDelivery,resolveLine} from '../api/checkout.js'

const gelatoLine={title:'Print',quantity:3,amount:2400,deliverySource:{provider:'Gelato',uid:'paper_a3'}}
const tote={title:'Tote',quantity:1,amount:3084,deliverySource:{provider:'Printify',blueprint:10,printProvider:2,variant:'72'}}
const standard=(variantId,code,from,to)=>({attributes:{shippingType:'standard',variantId,country:{code},handlingTime:{from,to}}})
const freight=(uid,quantity,min,max)=>({prices:[{productUid:uid,quantities:[{quantity,methods:[{type:'normal',avgPrice:4,minDays:min,maxDays:max}]}]}]})

test('checkout requests actual quantities and supplier/country-specific estimates, deduplicating rates',async()=>{
 let gelatoCalls=0,printifyCalls=0
 const lines=[gelatoLine,{...gelatoLine,title:'Second artwork'},tote,{...tote,title:'Second tote',deliverySource:{...tote.deliverySource,variant:'73'}}]
 const deps={readGelato:async(url,body,signal)=>{gelatoCalls++;assert.match(url,/prices:search$/);assert.deepEqual(body,{country:'ES',currency:'EUR',isPrivate:true,products:[{productUid:'paper_a3',quantities:[3]}]});assert.ok(signal instanceof AbortSignal);return freight('paper_a3',3,4,8)},readPrintify:async(blueprint,provider)=>{printifyCalls++;assert.equal(blueprint,10);assert.equal(provider,2);return {data:[standard(72,'ES',8,14),standard(72,'REST_OF_THE_WORLD',10,30),standard(73,'ES',6,10)]}}}
 const results=await checkoutDeliveryEstimates(lines,'ES',deps)
 assert.deepEqual(results,[{min:4,max:8,basis:'production-and-delivery'},{min:4,max:8,basis:'production-and-delivery'},{min:8,max:14,basis:'shipping'},{min:6,max:10,basis:'shipping'}])
 assert.equal(gelatoCalls,1);assert.equal(printifyCalls,1)
 const body=new URLSearchParams({'line_items[0][price_data][unit_amount]':'2400','shipping_address_collection[allowed_countries][0]':'ES'})
 await addCheckoutDelivery(body,lines,'ES',deps)
 const message=body.get('custom_text[shipping_address][message]')
 assert.match(message,/Estimated delivery to Spain/);assert.match(message,/4-8 calendar days/);assert.match(message,/2-7 business days of production \+ 8-14 days shipping/);assert.match(message,/Items may arrive separately/);assert.match(message,/not guaranteed/)
 assert.equal(body.get('line_items[0][price_data][unit_amount]'),'2400');assert.equal(body.get('shipping_address_collection[allowed_countries][0]'),'ES');assert.ok(![...body.keys()].some(k=>k.startsWith('shipping_options')))
})
test('checkout gets a missing Gelato UID from the verified linked product and handles failures without guessing',async()=>{
 const lines=[{...gelatoLine,deliverySource:{provider:'Gelato',productId:'linked-product',variantId:'size'}},tote,{title:'Unknown',quantity:1,deliverySource:null}]
 let called=false
 const results=await checkoutDeliveryEstimates(lines,'FR',{readGelato:async(url,body)=>{
  if(!body){assert.match(url,/linked-product$/);return {variants:[{id:'size',productUid:'correct_uid',connectionStatus:'connected'}]}}
  called=true;assert.equal(body.country,'FR');assert.equal(body.products[0].productUid,'correct_uid');return freight('correct_uid',3,3,7)
 },readPrintify:async()=>{throw Error('offline')}})
 assert.equal(called,true);assert.deepEqual(results,[{min:3,max:7,basis:'production-and-delivery'},null,null])
 const message=checkoutDeliveryMessage(lines,results,'FR');assert.match(message,/France/);assert.match(message,/3-7 calendar days/);assert.match(message,/delivery estimate unavailable/)
 assert.match(checkoutDeliveryMessage([tote],[null],'ES'),/delivery estimate unavailable/)
 const long=Array.from({length:8},(_,i)=>({...tote,title:'Long product '.repeat(30)+i}))
 assert.ok(checkoutDeliveryMessage(long,long.map((_,i)=>({min:i+1,max:i+10,basis:'shipping'})),'GB').length<=1200)
})
test('verified frame reference is used for shipping, never the underlying paper',async()=>{
 const line={productId:'product',variantId:'size',quantity:2,frame:'Black',amount:4500}
 const cards={product:{title:'Framed photograph',sale:true,disabled:[],views:[{kind:'Frame'}],frameES:{'size-Black':4500},frameRefs:{'size-Black':'framed_uid'}}}
 const validated=await resolveLine(line,'ES',cards,async()=>null,async()=>[{id:'product',status:'active',variants:[{id:'size',title:'A4',productUid:'paper_uid',connectionStatus:'connected'}]}],async()=>true)
 assert.equal(validated.deliverySource.uid,'framed_uid');assert.equal(validated.metadata.frameProduct,'framed_uid');assert.equal(validated.amount,4500)
})
