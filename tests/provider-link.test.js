import {test} from 'node:test'
import assert from 'node:assert/strict'
import {addPrintLinks,linkedId,linkedPrintifyRef,linkedFinish,basePrintHidden,purchaseVariants,collectLinkedQuotes,removePrintLinks} from '../src/linkedPrints.js'
import {shopCardError} from '../server/lib/showcase.js'
import {cartAmount} from '../src/cart.js'
import {resolveLine} from '../api/checkout.js'
import {applyCountryQuotes} from '../src/autoPricing.js'
import {printifyCardId,importPrintifyCard} from '../src/printifyCatalog.js'
const owner='81703245-7ec0-48d4-b6c5-66c831ef5003',matte='9c5a6d42-8091-4860-b6e8-8903bc039260',a4='00000000-0000-4000-8000-000000000001',id=linkedId(a4)
const productId=printifyCardId('123','poster'),snapshot={shop:'123',product:'poster',title:'Printify wooden frame',photos:['https://images.printify.com/a.jpg'],variants:[{id:'45',title:'A4 / Black',photo:null}]}
const view=kind=>({kind,label:kind,src:'gelato:0',models:{}})
const base={title:'Focus',description:'',hidden:false,sale:true,disabled:[],views:[view('Print'),view('Frame')],prices:{original:3455},frameES:{'original-Black':3873},frameRefs:{'original-Black':'framed_poster_a4'}}
const gelatoSource={id:matte,variants:[{id:a4,title:'A4',productUid:'flat_a4',connectionStatus:'connected'}]}
const print={...base,printLinks:addPrintLinks(base,gelatoSource,'Matte'),prices:{...base.prices,[id]:2151}}
test('replacing original paper hides only unframed original and blocks stale cart purchase',()=>{
 const options=[{id:'original'},{id:'manual-a5'},{id}]
 assert.deepEqual(purchaseVariants(print,options,'Print').map(v=>v.id),[id])
 assert.deepEqual(purchaseVariants(print,options,'Frame').map(v=>v.id),['original','manual-a5'])
 assert.equal(cartAmount(print,'ES',{variantId:'original'}),undefined)
 assert.equal(cartAmount(print,'ES',{variantId:'original',frame:'Black'}),3873)
 assert.equal(cartAmount({...print,showOriginalPrint:true},'ES',{variantId:'original'}),3455)
 assert.equal(cartAmount(print,'ES',{variantId:id}),2151)
 assert.equal(basePrintHidden({...print,disabled:[id]},'Print'),true)
})
const frameId='00000000-0000-4000-8000-000000000002',fid=linkedId(frameId)
const pf={id:productId,printify:true,variants:snapshot.variants}
const withFrame={...print,printLinks:addPrintLinks(print,pf,'Wood frame','Frame',()=>frameId),prices:{...print.prices,[fid]:3020}}
const cards={[owner]:withFrame,[productId]:importPrintifyCard(snapshot,null)}
test('linked Printify frame is independently replaceable and validated via its real product',async()=>{
 assert.equal(linkedFinish(withFrame,fid),'Frame')
 assert.equal(shopCardError(cards),null)
 assert.ok(shopCardError({[owner]:withFrame}))
 assert.deepEqual(purchaseVariants(withFrame,[{id:'original'},{id},{id:fid}],'Frame'),[{id:fid}])
 assert.equal(cartAmount(withFrame,'ES',{variantId:'original',frame:'Black'}),undefined)
 assert.equal(cartAmount(withFrame,'ES',{variantId:fid}),3020)
 assert.equal(cartAmount(withFrame,'ES',{variantId:fid,frame:'Black'}),undefined)
 assert.equal(linkedPrintifyRef(withFrame,fid,cards).snapshot.product,'poster')
 const line={productId:owner,variantId:fid,quantity:1,amount:3020}
 const read=async(shop,product)=>{assert.equal(shop,'123');assert.equal(product,'poster');return {variants:[{id:45,title:'A4 / Black',is_enabled:true,is_available:true}]}}
 const result=await resolveLine(line,'ES',cards,read,async()=>[],async()=>false)
 assert.equal(result.metadata.provider,'Printify');assert.equal(result.metadata.printifyVariant,'45');assert.equal(result.metadata.printifyProduct,'poster')
 assert.equal(await resolveLine(line,'ES',cards,async()=>({variants:[{id:45,is_enabled:false}]}),async()=>[],async()=>false),null)
 assert.equal(await resolveLine({...line,amount:3019},'ES',cards,read,async()=>[],async()=>false),null)
 const removed={...withFrame,...removePrintLinks(withFrame,productId)}
 assert.equal(basePrintHidden(removed,'Frame'),false);assert.equal(removed.frameES['original-Black'],3873)
})
test('real Printify rates are fetched once for country comparisons and used for linked prices',async()=>{
 let pfCalls=0
 const request=async x=>x.action==='printifyRates'?(pfCalls++,{rates:{ES:{45:{provider:'Printify',base:1100,shipping:500}},DE:{45:{provider:'Printify',base:1000,shipping:600}}}}):{quotes:{}}
 const cache=new Map()
 for(const country of ['ES','DE']){
  const q=await collectLinkedQuotes(request,owner,withFrame,country,cache)
  assert.equal(q.quotes[fid].provider,'Printify')
  const result=applyCountryQuotes(withFrame,[{id:fid}],country,q.quotes,{},true)
  assert.equal(result.applied,1)
  assert.equal(result.card.frameES['original-Black'],3873)
 }
 assert.equal(pfCalls,1)
})
test('individual original sizes may be retained while original frame and linked print stay independent',()=>{
 const mixed={...print,originalPrintVariants:['original'],prices:{...print.prices,second:2500}}
 const options=[{id:'original'},{id:'second'},{id}]
 assert.deepEqual(purchaseVariants(mixed,options,'Print').map(v=>v.id),['original',id])
 assert.equal(cartAmount(mixed,'ES',{variantId:'second'}),undefined)
 assert.equal(cartAmount(mixed,'ES',{variantId:'original'}),3455)
 assert.equal(cartAmount(mixed,'ES',{variantId:'original',frame:'Black'}),3873)
})
