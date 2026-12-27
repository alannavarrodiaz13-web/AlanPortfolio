import test from 'node:test'
import assert from 'node:assert/strict'
import {addLine,validCart,cartTotal,availableCountries,cartAmount} from '../src/cart.js'
import {resolveLine} from '../api/checkout.js'
import {frameLines} from '../server/_private/orders.js'
import {priceBreakdown} from '../src/priceMath.js'

const line={productId:'product',variantId:'size',quantity:1}
const cards={product:{title:'Print',sale:true,disabled:[],prices:{size:3084},international:{US:{size:2457},CA:{size:3004}}}}
test('bag combines equal variants, preserves different frames, and is bounded',()=>{
 let lines=addLine([],line);lines=addLine(lines,line);assert.equal(lines[0].quantity,2)
 lines=addLine(lines,{...line,frame:'Black'});assert.equal(lines.length,2)
 assert.ok(validCart(lines));assert.ok(!validCart([line,line]));assert.ok(!validCart([{...line,quantity:11}]))
 assert.ok(!validCart([{...line,frame:'bogus'}]));assert.ok(!validCart([{...line,productId:'../secret'}]))
})
test('cart reprices by destination, never falls back to Spain',()=>{
 assert.equal(cartAmount(cards.product,'ES',line),3084);assert.equal(cartAmount(cards.product,'US',line),2457);assert.equal(cartAmount(cards.product,'CA',line),3004)
 assert.equal(cartAmount(cards.product,'FR',line),undefined);assert.deepEqual(availableCountries(cards,[line]),['ES','US','CA'])
 assert.equal(cartTotal([{...line,quantity:2,amount:2457}]),4914);assert.equal(cartTotal([line]),null)
 assert.equal(cartAmount({...cards.product,sale:false},'US',line),undefined)
 assert.notEqual(priceBreakdown(3084,905,972).total,priceBreakdown(2457,905,463).total)
})
test('server refuses manipulated prices, disconnected variants and unsupported destination',async()=>{
 const list=async()=>[{id:'product',status:'active',variants:[{id:'size',title:'A4',connectionStatus:'connected'}]}]
 const resolve=(l,c='US',catalog=cards)=>resolveLine(l,c,catalog,async()=>null,list,async()=>true)
 const good=await resolve({...line,amount:2457,quantity:2});assert.equal(good.amount,2457);assert.equal(good.quantity,2)
 assert.equal(await resolve({...line,amount:100}),null);assert.equal(await resolve({...line,amount:3084}),null)
 assert.equal(await resolve({...line,amount:2457},'FR'),null);assert.equal(await resolve({...line,amount:2457,variantId:'bad'}),null)
 assert.equal(await resolve({...line,amount:2457},'US',{product:{...cards.product,hidden:true}}),null)
})
test('paid carts expose each framed item and quantity to manual fulfillment, not unpaid carts',()=>{
 const s={id:'cs_live_example',livemode:true,status:'complete',payment_status:'paid',mode:'payment',currency:'eur',amount_total:9010,metadata:{kind:'physical-cart',country:'ES',cart0:JSON.stringify(['a','b','Gelato','Black','framed_poster_a4','','',2,3500]),cartTitle0:'Print',cart1:JSON.stringify(['c','d','Printify','','','1','abc',1,2010])}}
 const [frame]=frameLines(s);assert.equal(frame.quantity,2);assert.equal(frame.amount_total,7000);assert.equal(frame.cartLine,0)
 assert.deepEqual(frameLines({...s,payment_status:'unpaid'}),[]);assert.deepEqual(frameLines({...s,amount_total:9000}),[])
})
