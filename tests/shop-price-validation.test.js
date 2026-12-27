import test from "node:test"
import assert from "node:assert/strict"
import {shopCardError,editShop} from "../server/lib/showcase.js"
import {automatePrices} from "../src/autoPricing.js"
import {countries,countryPrice} from "../src/countries.js"
import {priceBreakdown} from "../src/priceMath.js"
import {importPrintifyCard,printifyCardId} from "../src/printifyCatalog.js"

const id="c5ff10a0-3bef-4f4f-91f4-111111111111"
const v={id:"4a386c53-1ec7-4708-aa72-333333333333",title:"A4"}
const p={id,title:"Test print",index:-1,variants:[v],photos:["photo"]}
const view=kind=>({kind,label:kind,src:"gelato:0",models:{}})
const card={title:p.title,description:"",hidden:false,disabled:[],sale:false,views:[view("Print"),view("Frame")],prices:{[v.id]:3200}}
const colors=["Black","White","Natural wood","Dark wood"]
const rate={base:1000,shipping:500}
const printify={shop:"123",product:"abc",title:"Tote",photos:["https://images.printify.com/mockup/abc/1.jpg"],variants:[{id:"1",title:"Natural",photo:null}]}
const pid=printifyCardId(printify.shop,printify.product)
const imported=importPrintifyCard(printify)
test("bulk verified prices pass catalog validation for all countries and frame finishes",async()=>{
 const result=await automatePrices({items:[p,{id:pid,title:"Tote",printify:true,variants:printify.variants}],cards:{[id]:card,[pid]:imported},request:async q=>{if(q.productId===pid)throw Error("Printify unavailable");assert.equal(q.productId,id);return q.action==="quote"?{quotes:{[v.id]:rate}}:{rates:Object.fromEntries(colors.map(f=>[v.id+"-"+f,{...rate,uid:"gelato-"+f}]))}}})
 assert.equal(shopCardError(result.cards),null)
 for(const country of Object.keys(countries)) for(const frame of colors){
  const price=countryPrice(result.cards[id],country,v.id,frame)
  assert.ok(priceBreakdown(price,rate.base,rate.shipping).profit>=600)
 }
 assert.equal(result.cards[id].prices[v.id],3200)
 assert.equal(result.cards[id].sale,false)
 assert.deepEqual(result.cards[pid],imported)
})
test("frame price validation accepts only exact supported finish suffixes, proper ID and safe price",()=>{
 for(const f of colors)assert.equal(shopCardError({[id]:{...card,frameInternational:{FR:{[v.id+"-"+f]:3900}},frameUK:{[v.id+"-"+f]:4900},frameES:{[v.id+"-"+f]:4200}}}),null)
 const invalid=[
  {...card,frameInternational:{FR:{"variant-Natural wood extra":3900}}},
  {...card,frameInternational:{FR:{"bad id-Natural wood":3900}}},
  {...card,frameInternational:{FR:{"__proto__-Natural wood":3900}}},
  {...card,frameInternational:{FR:{"variant-Dark wood":0}}},
  {...card,frameInternational:{ZZ:{"variant-White":3900}}},
  {...card,international:{FR:{"variant-Natural wood":3900}}},
  {...card,frameES:{"variant-Other":3900}},
  {...card,frameUK:{"variant-White":100001}},
 ]
 for(const c of invalid)assert.match(shopCardError({[id]:c}),/Test print/)
})
test("invalid pricing request is rejected before persistence with a useful card name",async()=>{
 const res={code:200,status(code){this.code=code;return this},json(body){this.body=body;return this}}
 await editShop({action:"shopSave",cards:{[id]:{...card,frameInternational:{DE:{"variant-Unknown":3900}}}},revision:"test"},res)
 assert.equal(res.code,400);assert.match(res.body.error,/Test print/)
})
