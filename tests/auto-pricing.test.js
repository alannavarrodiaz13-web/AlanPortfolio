import test from 'node:test'
import assert from 'node:assert/strict'
import {applyCountryQuotes,automatePrices,consultGelatoProduct} from '../src/autoPricing.js'
import {priceBreakdown,recommendedPrice,targetPrice} from '../src/priceMath.js'
import {countries,countryPrice} from '../src/countries.js'
import {shopVariants} from '../src/catalog.js'

const view=kind=>({kind,label:kind,src:'gelato:0',models:{}})
const p={id:'p',title:'New print',index:-1,variants:[{id:'a4',title:'A4'},{id:'ext',title:'Other'}],photos:['picture']}
const card={title:p.title,description:'',hidden:false,disabled:[],views:[view('Print'),view('Frame')],providers:{ext:'Printify'},prices:{a4:2500,ext:3000},frameRefs:{'a4-Black':'existing-uid'},frameES:{'a4-Black':4500}}
test('automatic pricing preserves unavailable or incompatible rates, external suppliers and paused sales',()=>{
 const rate={base:1000,shipping:500}
 const result=applyCountryQuotes({...card,sale:false},shopVariants(p,card),'ES',{a4:rate,ext:rate},{'a4-Black':{...rate,uid:'different-uid'},'a4-White':{...rate,uid:'valid-uid'}},true)
 assert.equal(result.card.sale,false)
 assert.equal(result.card.prices.ext,3000)
 assert.equal(result.card.frameES['a4-Black'],4500)
 assert.equal(result.card.frameRefs['a4-Black'],'existing-uid')
 assert.ok(priceBreakdown(result.card.prices.a4,1000,500).profit>=600)
 assert.ok(priceBreakdown(result.card.frameES['a4-White'],1000,500).profit>=600)
 assert.equal(card.prices.a4,2500)
 assert.equal(result.applied,2)
 assert.ok(result.unverified>0)
})
test('new product gets verified prices for every country and no existing price is overwritten by fill mode',async()=>{
 const item={...p,variants:[p.variants[0]],photos:['picture']},newCard={...card,views:[view('Print')],providers:{},prices:{a4:1234},frameRefs:{}}
 const seen=[]
 const result=await automatePrices({items:[item],cards:{p:newCard},request:async q=>{seen.push(q.country);return {quotes:{a4:{base:900,shipping:300}}}}})
 assert.equal(result.applied,Object.keys(countries).length-1)
 assert.equal(result.card,undefined)
 assert.equal(result.cards.p.sale,true)
 assert.equal(result.cards.p.prices.a4,1234)
 assert.equal(seen.length,Object.keys(countries).length-1)
 for(const c of seen)assert.ok(priceBreakdown(countryPrice(result.cards.p,c,'a4'),900,300).profit>=600)
})
test('one product queries every country and visible Gelato variant, computes chosen margin, and preserves paused sale and failed country',async()=>{
 const phone={id:'phone',phone:true,title:'Case',variants:[{id:'16',title:'iPhone 16'},{id:'15',title:'iPhone 15'},{id:'11',title:'iPhone 11'},{id:'external',title:'iPhone 14'}]}
 const c={title:'Case',views:[view('Mockup')],sale:false,disabled:['11'],providers:{external:'Printify'},prices:{16:3100,external:3400},international:{CA:{16:4500}}}
 const seen=[],progress=[],snapshots=[]
 const result=await consultGelatoProduct({p:phone,card:c,apply:true,margin:700,onProgress:p=>progress.push(p),onRates:r=>snapshots.push(r),request:async q=>{
  seen.push(q);if(q.country==='CA')throw Error('Unavailable')
  return {quotes:{16:{base:1357,shipping:q.country==='US'?200:541},15:{base:1357,shipping:601},11:{base:900,shipping:200},external:{base:100,shipping:100}}}
 }})
 assert.deepEqual(seen.map(q=>q.country),Object.keys(countries));assert.ok(seen.every(q=>q.action==='quote'&&q.productId==='phone'))
 assert.equal(progress.length,12);assert.equal(snapshots.length,12);assert.equal(result.applied,22);assert.equal(result.failed,1);assert.equal(result.unverified,2)
 assert.equal(result.card.sale,false);assert.equal(result.card.prices.external,3400);assert.equal(result.card.prices['11'],undefined);assert.equal(countryPrice(result.card,'CA','16'),4500)
 assert.ok(priceBreakdown(countryPrice(result.card,'ES','16'),1357,541).profit>=700)
 assert.ok(countryPrice(result.card,'US','16')<countryPrice(result.card,'ES','16'))
 assert.equal(result.rates.US.prints['16'].shipping,200);assert.deepEqual(result.rates.CA.prints,{})
 const inspect=await consultGelatoProduct({p:phone,card:c,request:async()=>({quotes:{16:{base:1200,shipping:300}}})})
 assert.equal(inspect.applied,0);assert.deepEqual(inspect.card,c);assert.equal(inspect.rates.ES.prints['16'].base,1200)
})
test('one framed product fetches both print and frame quotes without activating sales or replacing incompatible frame references',async()=>{
 const c={...card,providers:{},hiddenFrames:['White','Natural wood','Dark wood']};delete c.sale
 const item={...p,variants:[p.variants[0]]};const seen=[]
 const result=await consultGelatoProduct({p:item,card:c,apply:true,request:async q=>{seen.push(q);return q.action==='quote'?{quotes:{a4:{base:900,shipping:300}}}:{rates:{'a4-Black':{base:2000,shipping:600,uid:'wrong-uid'}}}}})
 assert.equal(seen.length,24);assert.equal(result.applied,12);assert.equal(result.card.sale,undefined);assert.equal(result.card.frameES['a4-Black'],4500);assert.equal(result.card.frameRefs['a4-Black'],'existing-uid');assert.ok(result.unverified>0)
})

test('standard Spanish prices use the verified exact material and keep the minimum margin',()=>{
 const uid='flat_a4-8x12-inch_170-gsm-65lb-coated-silk_4-0_hor'
 const q={base:261,shipping:689,uid}
 assert.equal(recommendedPrice(q,'ES'),1990)
 assert.equal(recommendedPrice(q,'FR'),targetPrice(q.base,q.shipping,600))
 assert.equal(recommendedPrice({...q,uid:uid.replace('170-gsm-65lb-coated-silk','250-gsm-100lb-uncoated-offwhite-archival')},'ES'),targetPrice(q.base,q.shipping,600))
 assert.equal(recommendedPrice({...q,provider:'Printify'},'ES'),targetPrice(q.base,q.shipping,600))
 assert.equal(recommendedPrice(q,'ES',700),targetPrice(q.base,q.shipping,700))
 assert.equal(recommendedPrice({...q,base:undefined},'ES'),null)
 const expensive={...q,base:1700}
 const updated=recommendedPrice(expensive,'ES')
 assert.ok(updated>1990&&priceBreakdown(updated,expensive.base,expensive.shipping).profit>=600)
})
test('all verified wooden frame colours share the highest safe standard price',()=>{
 const uid='framed_poster_mounted_130x180-mm-5x7-inch_white_wood_w12xt22-mm_plexiglass_130x180-mm-5r_170-gsm-65lb-coated-silk_4-0_hor'
 const white={uid,base:1303,shipping:663},natural={uid:uid.replace('white','natural'),base:1370,shipping:663}
 const black={uid:uid.replace('white','black'),base:1600,shipping:663}
 const p=recommendedPrice(white,'ES',600,undefined,[white,natural,black])
 assert.equal(recommendedPrice(natural,'ES',600,undefined,[white,natural,black]),p)
 assert.ok(priceBreakdown(p,black.base,black.shipping).profit>=600)
 assert.equal(recommendedPrice(white,'ES',600,undefined,[white,natural]),3290)
 const c={...card,views:[view('Frame')],providers:{},disabled:[],prices:{},frameRefs:{},frameMode:'linked'}
 const r=applyCountryQuotes(c,[{id:'white'},{id:'natural'}],'ES',{white,natural},{},true)
 assert.equal(r.card.prices.white,3290)
 assert.equal(r.card.prices.natural,3290)
})
