import test from 'node:test'
import assert from 'node:assert/strict'
import {orderedPaperSizes,imageFor} from '../src/catalog.js'
import {hasTransparency,shopImagePayload} from '../src/shopImage.js'
import {validShopPng,shopCardError} from '../server/lib/showcase.js'
import {deliveryRange,gelatoDelivery,printifyDelivery} from '../api/checkout.js'
import {cartTracking,cleanTracking,publicOrderRef} from '../server/_private/tracking.js'
test('paper sizes are ordered smallest to largest without changing variant IDs',()=>{
 const items=[{id:'a2',title:'A2 (42 x 59.4 cm)'},{id:'a4',title:'21x29.7 cm / 8x12" - Vertical'},{id:'a3',title:'A3 (29.7 x 42 cm)'},{id:'a5',title:'A5'},{id:'small',title:'13x18 cm / 5x7"'}]
 assert.deepEqual(orderedPaperSizes(items).map(v=>v.id),['small','a5','a4','a3','a2'])
 assert.equal(items[0].id,'a2')
})
test('provider delivery estimates validate range and match the actual selected service',()=>{
 assert.equal(deliveryRange(9,3),null);assert.equal(deliveryRange(1,121),null)
 const freight={prices:[{productUid:'paper',quantities:[{quantity:1,methods:[{type:'express',avgPrice:1,minDays:1,maxDays:2},{type:'normal',avgPrice:4,minDays:3,maxDays:7},{type:'normal',avgPrice:6,minDays:2,maxDays:4}]}]}]}
 assert.deepEqual(gelatoDelivery(freight,'paper'),{min:3,max:7,basis:'production-and-delivery'})
 const row=(country,from,to)=>({attributes:{shippingType:'standard',variantId:12,country:{code:country},handlingTime:{from,to}}})
 assert.deepEqual(printifyDelivery({data:[row('REST_OF_THE_WORLD',10,30),row('ES',3,5)]},'12','ES'),{min:3,max:5,basis:'shipping'})
 assert.equal(printifyDelivery({data:[row('ES',3,5)]},'13','ES'),null)
})
test('transparent images retain alpha and only reduced client PNG sources are accepted',()=>{
 const canvas={width:1,height:1,getContext:()=>({getImageData:()=>({data:new Uint8Array([0,0,0,0])})})}
 assert.equal(hasTransparency(canvas),true);assert.deepEqual(shopImagePayload('data:image/png;base64,abc'),{data:'abc',format:'png'})
 const id='00000000-0000-4000-8000-000000000001'
 assert.equal(imageFor({},'png:'+id),'/api/studio?image='+id+'&format=png')
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==','base64')
 assert.ok(validShopPng(png))
 const large=Buffer.from(png);large.writeUInt32BE(2000,16);assert.equal(validShopPng(large),false)
 const text=Buffer.alloc(16);text.writeUInt32BE(4,0);text.write('tEXt',4)
 assert.equal(validShopPng(Buffer.concat([png.subarray(0,33),text,png.subarray(33)])),false)
 assert.equal(shopCardError({a:{title:'Tote',description:'',hidden:false,disabled:[],views:[{kind:'Mockup',label:'Design',src:'png:'+id,models:{}}]}}),null)
})
test('tracking is exposed only for paid physical carts and never returns customer details',()=>{
 const s={id:'cs_live_example',livemode:true,status:'complete',payment_status:'paid',mode:'payment',currency:'eur',customer_details:{email:'private@example.com'},metadata:{kind:'physical-cart',cart0:JSON.stringify(['a','b','Gelato','','','','',2,3500]),cartTitle0:'Print',delivery0:JSON.stringify({status:'shipped',url:'https://example.com/tracking/123'})}}
 assert.deepEqual(cartTracking(s),[{line:0,title:'Print',quantity:2,status:'shipped',url:'https://example.com/tracking/123'}])
 assert.deepEqual(cartTracking({...s,payment_status:'unpaid'}),[])
 assert.deepEqual(cartTracking({...s,livemode:false}),[])
 assert.equal(cleanTracking({status:'shipped',url:'javascript:alert(1)'}),null)
 assert.equal(cleanTracking({status:'shipped',url:'https://user:pass@example.com/'}),null)
 assert.match(publicOrderRef(s.id),/^AN-[A-F0-9]{12}$/)
})
