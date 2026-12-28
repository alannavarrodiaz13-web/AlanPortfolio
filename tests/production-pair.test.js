import test from 'node:test'
import assert from 'node:assert/strict'
import {isSmallPrint,compositionFor,requiresSmallDesign,pairedCards,readPairs} from '../src/productionPair.js'
import {linkedProductIds,linkedVariants,purchaseVariants,basePrintHidden} from '../src/linkedPrints.js'
import {shopVariants} from '../src/catalog.js'
import {normalizePaperCards,shopCardError} from '../server/lib/showcase.js'
import {checkPendingGelato,publishPendingGelato} from '../src/pendingGelato.js'
const frameId='11111111-1111-4111-8111-111111111111',printId='22222222-2222-4222-8222-222222222222'
const vid='33333333-3333-4333-8333-333333333333',pid='44444444-4444-4444-8444-444444444444'
const source='photo:55555555-5555-4555-8555-555555555555'
const view=kind=>({kind,label:kind,src:source,models:{}})
const card=kind=>({title:'Example',description:'',hidden:true,disabled:[],views:[view(kind),view('Photograph')]})
const data=()=>({revision:'start',items:[{id:frameId,status:'active',variants:[{id:vid,title:'13x18 cm - Vertical - Black frame',connectionStatus:'connected',productUid:'framed_130x180-mm'}]},{id:printId,status:'active',variants:[{id:pid,title:'13x18 cm - Vertical',connectionStatus:'connected',productUid:'flat_130x180-mm'}]}],cards:{[frameId]:{...card('Frame'),pairPrintId:printId},[printId]:card('Print')}})
test('5x7 uses the distinct composition for either finish, but not A4 or unrelated objects',()=>{
 const main={zoom:100},small={zoom:137},v={finish:'Frame',uid:'framed_130x180-mm',title:'13x18 cm'}
 assert.equal(compositionFor(main,small,v),small)
 assert.equal(compositionFor(main,small,{finish:'Print',title:'13x18 cm / 5x7″'}),small)
 assert.equal(compositionFor(main,small,{finish:'Print',title:'A4'}),main)
 assert.equal(compositionFor(main,small,{finish:'Other',title:'5x7″'}),main)
 assert.equal(compositionFor(main,'main',v),main)
 assert.equal(requiresSmallDesign([{variants:[v]}]),true)
 assert.equal(isSmallPrint({finish:'Print',title:'A5'}),false)
})
test('one frame base, real linked print, valid persisted card and preserved frame view',()=>{
 const d=data(),cards=pairedCards(d,frameId,printId),normalized=normalizePaperCards(cards),c=normalized[frameId]
 assert.equal(shopCardError(normalized),null)
 assert.equal(c.hidden,false);assert.equal(normalized[printId].hidden,true)
 assert.deepEqual(c.views.map(v=>v.kind),['Print','Frame','Photograph'])
 assert.equal(linkedProductIds(normalized).has(printId),true)
 assert.equal(linkedVariants(c).length,1)
 assert.equal(basePrintHidden(c,'Print',vid),false)
 assert.equal(shopVariants(d.items[0],c).length,2)
 assert.equal(purchaseVariants(c,shopVariants(d.items[0],c),'Print').length,2)
 assert.equal(pairedCards({...d,cards:normalized},frameId,printId),normalized)
 assert.deepEqual(readPairs(JSON.stringify({[frameId]:{printId}})),{[frameId]:{printId}})
})
test('pair waits for both products and automatic retries do not duplicate products',async()=>{
 const d=data();d.items[1].status='publishing';assert.throws(()=>pairedCards(d,frameId,printId),{message:'Esperando que Gelato confirme ambos productos.'})
 const attempts=new Map(),received=[];let calls=0
 const args={ids:[frameId],attempts,request:async()=>({state:'active'}),price:async()=>{if(++calls===1)return pairedCards(d,frameId,printId);return {complete:true}},onOutcome:(_,outcome)=>received.push(outcome.state)}
 await checkPendingGelato(args);await checkPendingGelato(args)
 assert.deepEqual(received,['waiting','priced'])
})
test('paired products price both real variants without calculating a fictitious frame surcharge',async()=>{
 const d=data();d.cards=pairedCards(d,frameId,printId);let saved=d.cards
 const r=await publishPendingGelato({data:d,id:frameId,request:async body=>{
  if(body.action==='shopSave'){saved=body.cards;assert.equal(shopCardError(saved),null);return {cards:saved,revision:'next'}}
  assert.equal(body.action,'quote')
  return {quotes:{[body.productId===frameId?vid:pid]:{base:500,shipping:300}}}
 }})
 assert.equal(r.sale,true);assert.ok(saved[frameId].prices[vid]);assert.ok(saved[frameId].prices['print-'+pid]);assert.equal(saved[frameId].frameES,undefined)
})
