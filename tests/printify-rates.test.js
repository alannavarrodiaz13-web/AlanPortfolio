import test from "node:test"
import assert from "node:assert/strict"
import {parseReferenceRates,normalizePrintifyRates,fetchPrintifyRates} from "../server/_private/printify-rates.js"
import {applyPrintifyQuotes,automatePrices} from "../src/autoPricing.js"
import {importPrintifyCard,printifyCardId} from "../src/printifyCatalog.js"
import {priceBreakdown} from "../src/priceMath.js"
import {countryPrice,countries} from "../src/countries.js"
import {shopCardError} from "../server/lib/showcase.js"
const date="2026-12-23"
const xml="<Cube time='"+date+"'><Cube currency='USD' rate='1.25'/><Cube currency='GBP' rate='0.8'/></Cube>"
const fx=parseReferenceRates(xml,Date.parse("2026-12-27"))
const snapshot={shop:"123",product:"abc",title:"Tote",photos:["https://images.printify.com/mockup/abc/1.jpg"],variants:[{id:"1",title:"Natural",photo:null},{id:"2",title:"Black",photo:null}]}
const product={id:"abc",blueprint_id:4,print_provider_id:5,variants:[{id:1,cost:1000,is_enabled:true,is_available:true},{id:2,cost:500,is_enabled:true,is_available:false}]}
const profile=(countries,cost,currency="USD",variant_ids=[1])=>({countries,variant_ids,first_item:{cost,currency}})
const shipping={profiles:[profile(["US"],300),profile(["ES"],600),profile(["ES"],500),profile(["REST_OF_THE_WORLD"],800)]}
test("reference exchange rates must be recent and convert costs without treating dollars as euros",()=>{
 assert.equal(fx.rates.USD,1.25);assert.equal(fx.rates.EUR,1)
 assert.throws(()=>parseReferenceRates(xml,Date.parse("2027-01-20")))
 assert.throws(()=>parseReferenceRates("<Cube time='2026-12-23'/>",Date.parse("2026-12-27")))
})
test("exact standard shipping takes precedence over rest-of-world; missing and unavailable variants omitted",()=>{
 const rates=normalizePrintifyRates(snapshot,product,shipping,fx)
 assert.equal(rates.ES["1"].base,800);assert.equal(rates.ES["1"].shipping,480)
 assert.equal(rates.US["1"].shipping,240);assert.equal(rates.FR["1"].shipping,640)
 assert.equal(rates.ES["2"],undefined); assert.deepEqual(normalizePrintifyRates(snapshot,product,{profiles:[profile(["ES"],600)]},fx).FR,{})
 assert.deepEqual(normalizePrintifyRates(snapshot,product,{profiles:[profile(["ES"],600,"INVALID"),profile(["REST_OF_THE_WORLD"],800)]},fx).ES,{})
})
test("Printify auto pricing sets estimated margin for all countries, retains current overrides in fill mode and never activates paused sales",async()=>{
 const id=printifyCardId(snapshot.shop,snapshot.product),p={id,printify:true,variants:snapshot.variants,title:snapshot.title}
 const card={...importPrintifyCard(snapshot),prices:{"1":7500}}
 const rates=normalizePrintifyRates(snapshot,product,shipping,fx)
 const quoted=Object.fromEntries(Object.entries(rates).map(([c,prints])=>[c,{prints}]))
 const filled=applyPrintifyQuotes(card,snapshot.variants,quoted)
 assert.equal(filled.card.prices["1"],7500);assert.equal(filled.card.sale,false)
 assert.equal(filled.applied,11);assert.equal(filled.unverified,12)
 const recalculated=applyPrintifyQuotes(card,snapshot.variants,quoted,{overwrite:true})
 assert.equal(recalculated.applied,12)
 for(const c of Object.keys(countries))assert.ok(priceBreakdown(countryPrice(recalculated.card,c,"1"),rates[c]["1"].base,rates[c]["1"].shipping).profit>=600)
 assert.equal(shopCardError({[id]:recalculated.card}),null)
 const calls=[];const bulk=await automatePrices({items:[p],cards:{[id]:card},request:async q=>{calls.push(q);return {rates}},overwrite:true})
 assert.deepEqual(calls,[{action:"printifyRates",productId:id}]);assert.deepEqual(bulk.cards[id],recalculated.card)
})
test("fetch uses the actual product and provider read endpoints; no order is submitted",async()=>{
 const original=globalThis.fetch,token=process.env.PRINTIFY_API_TOKEN, today=new Date().toISOString().slice(0,10)
 process.env.PRINTIFY_API_TOKEN="unit-test-token"
 const calls=[]
 globalThis.fetch=async (url,options)=>{
  calls.push({url,method:options.method||"GET",auth:options.headers?.Authorization})
  if(url.endsWith("/shops/123/products/abc.json"))return {ok:true,json:async()=>product}
  if(url.endsWith("blueprints/4/print_providers/5/shipping.json"))return {ok:true,json:async()=>shipping}
  if(url.startsWith("https://www.ecb.europa.eu/"))return {ok:true,text:async()=>xml.replace(date,today)}
  throw Error("Unexpected URL")
 }
 try{const result=await fetchPrintifyRates(snapshot);assert.equal(result.rates.ES["1"].shipping,480);assert.equal(calls.length,3);assert.ok(calls.every(c=>c.method==="GET"));assert.equal(calls.find(c=>c.url.includes("ecb.europa.eu")).auth,undefined);assert.equal(JSON.stringify(result).includes("unit-test-token"),false)}
 finally{globalThis.fetch=original;if(token===undefined)delete process.env.PRINTIFY_API_TOKEN;else process.env.PRINTIFY_API_TOKEN=token}
})
