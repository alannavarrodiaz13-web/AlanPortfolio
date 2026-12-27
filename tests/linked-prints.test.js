import test from 'node:test'
import assert from 'node:assert/strict'
import {addPrintLinks,removePrintLinks,linkedId,linkedProductIds,validPrintLinks,collectLinkedQuotes} from '../src/linkedPrints.js'
import {shopVariants,defaults} from '../src/catalog.js'
import {applyCountryQuotes} from '../src/autoPricing.js'
import {cartAmount} from '../src/cart.js'
import {resolveLine} from '../api/checkout.js'
import {shopCardError} from '../server/lib/showcase.js'
import {gelatoStoreItems} from '../api/gelato/products.js'

const base='81703245-7ec0-48d4-b6c5-66c831ef5003',matte='9c5a6d42-8091-4860-b6e8-8903bc039260',id='00000000-0000-4000-8000-000000000001',linked=linkedId(id)
const variant={id,title:'A3 (29.7 x 42 cm) - Vertical',productUid:'flat_a3_200-gsm',connectionStatus:'connected'}
const source={id:matte,title:'Premium Matte Paper Poster',status:'active',variants:[variant],photos:[]}
const p={id:base,title:'Focus',variants:[{id:'a3',title:'A3',connectionStatus:'connected'}],photos:['image']}
const view=kind=>({kind,label:kind,src:'gelato:0',models:{}})
const card={title:'Focus on the freedom',description:'',hidden:false,disabled:[],sale:true,views:[view('Print'),view('Frame')],prices:{a3:2800},frameES:{'a3-Black':4500},frameRefs:{'a3-Black':'framed_poster_a3'}}
const configured={...card,printLinks:addPrintLinks(card,source,'Matte paper · 200 gsm')}
test('one card adds a new paper option without replacing original print or frame',async()=>{
 assert.ok(validPrintLinks(configured.printLinks,base));assert.equal(shopCardError({[base]:configured}),null)
 assert.ok(shopCardError({[base]:{...configured,printLinks:{[linked]:{...configured.printLinks[linked],productId:base}}}}))
 assert.ok(shopVariants(p,configured).some(v=>v.id===linked));assert.deepEqual([...linkedProductIds({[base]:configured})],[matte])
 const calls=[];const q=await collectLinkedQuotes(async input=>{calls.push(input.productId);return {quotes:input.productId===matte?{[id]:{base:431,shipping:500}}:{a3:{base:1900,shipping:500}}}},base,configured,'ES')
 assert.deepEqual(calls,[base,matte]);assert.equal(q.quotes[linked].base,431)
 const result=applyCountryQuotes(configured,shopVariants(p,configured),'ES',q.quotes,{},false)
 assert.equal(result.card.prices.a3,2800);assert.equal(result.card.frameES['a3-Black'],4500);assert.ok(result.card.prices[linked]);assert.equal(result.card.frameES[linked+'-Black'],undefined)
 const removed=removePrintLinks(result.card,matte);assert.equal(removed.prices[linked],undefined);assert.equal(removed.prices.a3,2800)
})
test('checkout uses the actual connected matte supplier and refuses framed or forged linked options',async()=>{
 const c={...configured,prices:{...card.prices,[linked]:1900}},l={productId:base,variantId:linked,amount:1900,quantity:1}
 const resolve=(line,products=[source])=>resolveLine(line,'ES',{[base]:c},async()=>null,async()=>products,async()=>true)
 const good=await resolve(l);assert.equal(good.metadata.gelatoProduct,matte);assert.equal(good.metadata.gelatoVariant,id);assert.match(good.title,/Matte paper/)
 assert.equal(await resolve({...l,amount:1899}),null);assert.equal(await resolve({...l,frame:'Black'}),null)
 assert.equal(await resolve(l,[{...source,status:'created'}]),null);assert.equal(await resolve(l,[{...source,variants:[{...variant,connectionStatus:'not_connected'}]}]),null)
 assert.equal(await resolve(l,[{...source,variants:[{...variant,productUid:'tote'}]}]),null)
 assert.equal(cartAmount({...c,printLinks:{}},'ES',l),undefined)
})
test('active Gelato products without mockups remain available for the editor but hidden by default',async t=>{
 const old=process.env.GELATO_API_KEY;process.env.GELATO_API_KEY='test';t.after(()=>{if(old===undefined)delete process.env.GELATO_API_KEY;else process.env.GELATO_API_KEY=old})
 t.mock.method(globalThis,'fetch',async url=>({ok:true,json:async()=>String(url).endsWith('/products')?{products:[source]}:{variants:[variant],productImages:[]}}))
 const [publicItem]=await gelatoStoreItems();assert.equal(publicItem.id,matte);assert.deepEqual(publicItem.photos,[]);assert.equal(defaults({...publicItem,index:-1}).hidden,true)
 const [privateItem]=await gelatoStoreItems(true);assert.equal(privateItem.variants[0].productUid,variant.productUid);assert.equal(privateItem.status,'active')
})
