import test from 'node:test'
import assert from 'node:assert/strict'
import {applyCountryQuotes,automatePrices} from '../src/autoPricing.js'
import {priceBreakdown} from '../src/priceMath.js'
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
