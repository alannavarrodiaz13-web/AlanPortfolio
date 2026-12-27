import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizePaperCards,shopCardError} from '../server/lib/showcase.js'
import {cartAmount} from '../src/cart.js'
import {purchaseVariants,removePrintLinks,addPrintLinks} from '../src/linkedPrints.js'
import {shopVariants} from '../src/catalog.js'
import {applyCountryQuotes,consultGelatoProduct} from '../src/autoPricing.js'
const leopard='48c6cdda-c306-47bf-915f-1bfebe1a0aba'
const view=kind=>({kind,label:kind,src:'gelato:0',models:{}})
const card={title:'Leopard',description:'Serengeti',hidden:false,disabled:[],sale:true,views:[view('Print'),view('Frame')],prices:{size:2400},frameES:{'size-Black':4500},frameRefs:{'size-Black':'framed_poster_a4'}}
const p={id:leopard,variants:[{id:'size',title:'A4'}],index:-1}
test('legacy Leopard print-only migration preserves price and other framed cards',()=>{
 const cards=normalizePaperCards({[leopard]:card,other:card})
 const c=cards[leopard];assert.deepEqual(c.views.map(v=>v.kind),['Print']);assert.equal(cards.other,card)
 assert.equal(c.prices.size,2400);assert.equal(c.frameES['size-Black'],4500)
 assert.equal(shopCardError(cards),null)
 const line={productId:leopard,variantId:'size',quantity:1}
 assert.equal(cartAmount(c,'ES',line),2400);assert.equal(cartAmount(c,'ES',{...line,frame:'Black'}),undefined)
 assert.deepEqual(shopVariants(p,c).map(v=>v.id),['size'])
})
test('new print-only cards never calculate virtual frames',async()=>{
 const c={...card,frameMode:'linked',views:[view('Print')]}
 const quotes={size:{base:500,shipping:500}},rates={'size-Black':{base:2000,shipping:500,uid:'framed_poster_a4'}}
 const result=applyCountryQuotes(c,p.variants,'ES',quotes,rates,true)
 assert.equal(result.applied,1);assert.equal(result.card.frameES['size-Black'],4500)
 const calls=[];await consultGelatoProduct({p,card:c,request:async q=>{calls.push(q.action);return {quotes}}})
 assert.ok(calls.length);assert.ok(calls.every(a=>a==='quote'))
})
test('a linked framed supplier is available, but not virtual frames; unlink removes its view',()=>{
 const source={id:'00000000-0000-4000-8000-000000000002',variants:[{id:'00000000-0000-4000-8000-000000000003',title:'A4',productUid:'framed_a4'}]}
 const c={...card,frameMode:'linked',printLinks:addPrintLinks(card,source,'Wooden frame','Frame')}
 const normalized=normalizePaperCards({[leopard]:c})[leopard]
 assert.equal(shopCardError({[leopard]:normalized}),null)
 const variants=shopVariants(p,normalized)
 const linked=Object.keys(c.printLinks)[0]
 assert.deepEqual(purchaseVariants(normalized,variants,'Frame').map(v=>v.id),[linked])
 assert.deepEqual(purchaseVariants(normalized,variants,'Print').map(v=>v.id),['size'])
 const removed=removePrintLinks(normalized,source.id)
 assert.deepEqual(removed.views.map(v=>v.kind),['Print'])
})
