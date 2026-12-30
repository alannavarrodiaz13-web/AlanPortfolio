import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {printMetrics} from '../src/printResolution.js'
import {compositionFor,compositionMetrics,validSmallDesign} from '../src/productionPair.js'
import {designParents,groupPrintDesigns,designLinkError,printDesignTitle} from '../src/printDesigns.js'
import {shopCardError} from '../server/lib/showcase.js'
import {resolveLine} from '../api/checkout.js'
import {cartAmount} from '../src/cart.js'
const ids=['a','b','c']
const v=(id,title,productUid='flat_210x297-mm')=>({id,title,productUid,connectionStatus:'connected'})
const p=(id,variants)=>({id,title:'Elephants '+id,variants,photos:[],status:'active',index:-1})
const view=(kind,src)=>({kind,src,label:kind,models:{}})
const fieldSource='photo:11111111-1111-4111-8111-111111111111',fullSource='photo:22222222-2222-4222-8222-222222222222'
const field={title:'Elephants',description:'',hidden:false,disabled:[],sale:true,views:[view('Print',fieldSource)],prices:{a4:2000}}
const full={...field,printDesign:'full',fullBleedOf:'a',views:[view('Print',fullSource)],prices:{b4:2300}}
const items=[p('a',[v('a4','A4')]),p('b',[v('b4','A4')])]
const cards={a:field,b:full}
const entries=()=>items.map(p=>({p,card:cards[p.id],types:['prints']}))
test('full bleed covers the entire exact supplier area and export bleed, while preserving small crop and original margins',()=>{
 const main={layoutMode:'full',showFooter:true,zoom:100},small={layoutMode:'custom',showFooter:true,zoom:125,x:25,y:80,marginSide:10,marginTop:10,marginBottom:15}
 const design=compositionFor(main,small,{finish:'Frame',title:'13x18 cm'})
 assert.equal(design.zoom,125);assert.equal(design.x,25);assert.equal(design.showFooter,false);assert.equal(design.layoutMode,'full')
 const exact=printMetrics('A4',false,6000,4000,125,'300',{...compositionMetrics(design),area:{width:188,height:138}})
 assert.deepEqual([Math.abs(exact.a),Math.abs(exact.b),exact.W,exact.H,exact.bleed],[0,0,188,138,0])
 const m=printMetrics('A4',false,6000,4000,100,'300',{fullBleed:true})
 assert.deepEqual([m.a,m.b,m.W,m.H,m.bleed],[-4,-4,305,218,4])
 assert.ok(printMetrics('A4',false,6000,4000).a>0)
 assert.equal(compositionFor({layoutMode:'default',showFooter:true},design,{finish:'Print',title:'13x18 cm'}).layoutMode,'default')
})
test('two actual products appear in one Shop card; invalid duplicate or circular links are rejected',()=>{
 assert.equal(shopCardError(cards),null)
 const grouped=groupPrintDesigns(entries());assert.equal(grouped.length,1);assert.equal(grouped[0].full.p.id,'b')
 assert.equal(designParents(items,cards).length,0)
 assert.deepEqual(designParents(items,cards,'b').map(p=>p.id),['a'])
 assert.ok(designLinkError({...cards,c:{...full}}))
 assert.ok(designLinkError({...cards,a:{...full,fullBleedOf:'b'}}))
 assert.equal(groupPrintDesigns(entries().map(e=>e.p.id==='b'?{...e,card:{...e.card,hidden:true}}:e))[0].full,undefined)
 assert.equal(groupPrintDesigns(entries().map(e=>e.p.id==='a'?{...e,card:{...e.card,hidden:true}}:e)).length,0)
 assert.equal(printDesignTitle(full),'Elephants · Full bleed')
})
test('checkout uses the exact full-bleed product and its independently verified price',async()=>{
 const line={productId:'b',variantId:'b4',quantity:1,amount:2300}
 const resolve=(l,c=cards)=>resolveLine(l,'ES',c,async()=>null,async()=>items,async()=>true)
 const result=await resolve(line)
 assert.equal(result.amount,2300);assert.equal(result.metadata.productId,'b');assert.equal(result.deliverySource.variantId,'b4');assert.match(result.title,/Full bleed/)
 assert.equal(await resolve({...line,amount:2000}),null)
 assert.equal(await resolve({...line,variantId:'a4'}),null)
 assert.equal(await resolve(line,{...cards,a:{...field,hidden:true}}),null)
})
test('Shop renders one grouped card and preserves an equivalent size selection when switching designs',async()=>{
 const server=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',optimizeDeps:{noDiscovery:true}})
 try{
  const {Item,matchingDesignChoice}=await server.ssrLoadModule('/src/Shop.jsx')
  const [entry]=groupPrintDesigns(entries())
  const markup=renderToStaticMarkup(createElement(Item,{...entry,catalog:{items,cards},config:{mode:'live'},bagCountry:'ES',onAdd:()=>{}}))
  assert.match(markup,/aria-pressed="true">Field Notes/);assert.match(markup,/>Full bleed</);assert.equal((markup.match(/<article>/g)||[]).length,1);assert.match(markup,/20\.00/)
  assert.equal(matchingDesignChoice(entry,entry.full,'a4'),'b4')
  const fieldFrame={p:p('x',[v('black','A4 - Horizontal - Marco negro','framed_a4'),v('white','A4 - Horizontal - Marco blanco','framed_a4')]),card:{...field,views:[view('Frame',fieldSource)]}}
  const fullFrame={p:p('y',[v('black2','A4 - Horizontal - Marco negro','framed_a4'),v('white2','A4 - Horizontal - Marco blanco','framed_a4')]),card:{...full,views:[view('Frame',fullSource)]}}
  assert.equal(matchingDesignChoice(fieldFrame,fullFrame,'white'),'white2')
 }finally{await server.close()}
})
