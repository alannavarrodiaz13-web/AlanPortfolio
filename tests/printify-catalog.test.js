import test from "node:test"
import assert from "node:assert/strict"
import {printifySnapshot} from "../server/_private/suppliers.js"
import {importPrintifyCard,printifyItems,printifyCardId,validPrintifySnapshot} from "../src/printifyCatalog.js"
import {fetchShop,shopVariants} from "../src/catalog.js"
const id=printifyCardId("123","abc")
const good="https://images.printify.com/mockup/abc/123/1.jpg"
const upstream={id:"abc",title:"New tote",images:[{src:good,variant_ids:[1],is_default:true},{src:"https://evil.example/another.jpg"}],variants:[{id:1,title:"Natural",is_enabled:true,is_available:true,cost:880},{id:2,title:"Disabled",is_enabled:false},{id:3,title:"Unavailable",is_enabled:true,is_available:false}],secret:"not public"}
const snap=printifySnapshot("123","abc",upstream)
test("Printify snapshot exposes selected mockups and available variants, not costs or secrets",()=>{
 assert.deepEqual(snap,{shop:"123",product:"abc",title:"New tote",photos:[good],variants:[{id:"1",title:"Natural",photo:good}]})
 assert.equal(validPrintifySnapshot(snap,id),true)
 assert.equal(validPrintifySnapshot({...snap,variants:[null]},id),false)
 assert.equal(validPrintifySnapshot({...snap,photos:["https://printify.com.evil.example/a"]},id),false)
 assert.equal(validPrintifySnapshot(snap,"unrelated"),false)
})
test("Printify imports only selected products, starts without checkout, and retains edits on refresh",()=>{
 const card=importPrintifyCard(snap)
 assert.equal(card.sale,false);assert.equal(card.hidden,false)
 assert.deepEqual(card.providers,{"1":"Printify"})
 assert.equal(card.views[0].src,"gelato:0")
 const saved={...card,title:"My tote",sale:true,hidden:true,prices:{"1":2400}}
 const next=importPrintifyCard(snap,saved)
 assert.equal(next.title,"My tote"); assert.equal(next.sale,true);assert.equal(next.hidden,true);assert.deepEqual(next.prices,saved.prices)
 const items=printifyItems({[id]:card,unrelated:{title:"Other store product"},fake:{printify:snap}})
 assert.equal(items.length,1);assert.equal(items[0].id,id)
 assert.deepEqual(shopVariants(items[0],{...card,views:[{kind:"Frame"},{kind:"Print"}]}),snap.variants)
})
test("new mockups can be refreshed after a design-only preview",()=>{
 const first=importPrintifyCard({...snap,photos:[]},undefined,{source:"photo:aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"})
 assert.equal(first.views[0].kind,"Detail")
 const next=importPrintifyCard(snap,first)
 assert.equal(next.views[0].kind,"Mockup");assert.equal(next.views[1].kind,"Detail")
})
test("public catalog merges selected Printify products with Gelato and survives Gelato outage",async()=>{
 const original=globalThis.fetch
 let failGelato=false
 const cards={[id]:importPrintifyCard(snap)}
 globalThis.fetch=async url=>{
  if(url==="/api/gelato/products")return {ok:!failGelato,json:async()=>({products:[{id:"gelato-sample",title:"Existing product",variants:[{id:"x",title:"x"}],photos:[]}]})}
  return {ok:true,json:async()=>({revision:"test",cards})}
 }
 try{let shop=await fetchShop();assert.equal(shop.items.length,2);assert.equal(shop.items.find(p=>p.id===id).printify,true)
 failGelato=true;shop=await fetchShop();assert.equal(shop.items.length,1);assert.equal(shop.gelatoUnavailable,true)
 }finally{globalThis.fetch=original}
})
