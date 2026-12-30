import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'

test('Studio framed prints keep real Gelato IDs, sizes, finishes and prices separate',async()=>{
 const server=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',optimizeDeps:{noDiscovery:true}})
 try{
  const {ProductCard,frameMatrix,finishes}=await server.ssrLoadModule('/src/Shop.jsx')
  const variants=['A2 (42 x 59.4 cm)','13x18 cm / 5x7″','A3 (29.7 x 42 cm)','21x29.7 cm / 8x12"'].flatMap((size,i)=>
   ['negro','blanco','de madera','de madera oscura'].map((color,j)=>({id:String(4*i+j),title:size+' - Horizontal - Marco '+color})))
  const matrix=frameMatrix(variants)
  assert.deepEqual(matrix.list.map(g=>g.label.split(' ')[0]),['13','A4','A3','A2'])
  assert.equal(frameMatrix([{title:'Classic Tote Bag'}]),null)
  assert.equal(frameMatrix([...variants,variants[0]]),null)
  assert.equal(frameMatrix(variants.slice(1)).list.at(-1).colors.has('Black'),false)
  const p={id:'test',index:-1,variants,photos:['white-background.jpg']}
  const card={title:'Test',disabled:[],sale:true,views:[{kind:'Mockup',src:'gelato:0',label:'Mockup'},{kind:'Detail',src:'photo:example',label:'Detail'}],prices:Object.fromEntries(variants.slice(0,-1).map(v=>[v.id,3000+Number(v.id)]))}
  const id='print-00000000-0000-4000-8000-000000000001'
  const combined={...card,showOriginalPrint:true,printLinks:{[id]:{title:'A4 · Matte',productId:'other',variantId:id.slice(6)}},views:[...card.views,{kind:'Print',src:'photo:example',label:'Print'}],prices:{...card.prices,[id]:1941}}
  const render=(position,choice)=>renderToStaticMarkup(createElement(ProductCard,{p,card:combined,position,choice,config:{mode:'live'},bagCountry:'ES',onAdd:()=>{}}))
  const catalog={cards:{other:{title:'Real glam',views:[{kind:'Print',src:'photo:glam'}]}},items:[]}
  const show=position=>renderToStaticMarkup(createElement(ProductCard,{p,card:combined,catalog,position,choice:id,config:{mode:'live'},bagCountry:'ES',onAdd:()=>{}}))
  assert.match(show(2),/image=glam/)
  assert.doesNotMatch(show(2),/image=example/)
  assert.match(show(0),/image=example/)
  assert.match(show(0),/>Photograph</)
  const paper=render(2,'0'),wood=render(0,id)
  assert.match(paper,/19\.41/)
  assert.doesNotMatch(paper,/Frame colour|30\.00/)
  assert.match(wood,/Frame colour/)
  assert.match(wood,/30\.04/)
  assert.match(wood,/<option value="4" selected="">/)
  assert.match(wood,/class="fn-paper customSheet galleryImage" data-ready="false"/)
  assert.doesNotMatch(wood,/19\.41/)
  const reference=renderToStaticMarkup(createElement(ProductCard,{p,card:{...combined,international:{US:{[id]:1900}}},position:2,config:{mode:'live'},onAdd:()=>{}}))
  assert.match(reference,/Buy from €19\.41/)
  assert.match(reference,/Spain price · Choose delivery country/)
  assert.doesNotMatch(reference,/Buy from €19\.00/)
  for(const v of variants){
   const {group,color}=matrix.byId.get(v.id)
   assert.equal(group.colors.get(color),v)
   const markup=renderToStaticMarkup(createElement(ProductCard,{p,card,position:0,config:{mode:'live'},choice:v.id,bagCountry:'ES',onAdd:()=>{}}))
   assert.match(markup,/sceneFrame/)
   assert.ok(markup.includes('--finish:'+finishes[color]))
   assert.ok(markup.includes('/api/studio?image=example'))
   assert.ok(!markup.includes('white-background.jpg'))
   assert.equal((markup.match(/<option /g)||[]).length,4)
   assert.equal(markup.includes('Add to bag'),v.id!=='15')
   if(v.id!=='15')assert.ok(markup.includes((card.prices[v.id]/100).toFixed(2)))
  }
 }finally{await server.close()}
})

test('Gallery reveals an image only after its full-size pixels decode',async()=>{
 const server=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',optimizeDeps:{noDiscovery:true}})
 try{
  const {decodedPreview}=await server.ssrLoadModule('/src/Gallery.jsx')
  assert.equal(await decodedPreview({src:'a',complete:false,naturalWidth:0}),false)
  assert.equal(await decodedPreview({src:'a',complete:true,naturalWidth:0}),false)
  let resolve
  const img={src:'a',complete:true,naturalWidth:1100,decode:()=>new Promise(r=>resolve=r)}
  let result='pending'
  const ready=decodedPreview(img).then(v=>result=v)
  await Promise.resolve();assert.equal(result,'pending')
  resolve();await ready;assert.equal(result,true)
  const next=decodedPreview(img);img.src='b';resolve();assert.equal(await next,false)
  assert.equal(await decodedPreview({...img,decode:()=>Promise.reject(Error('Safari decode'))}),true)
 }finally{await server.close()}
})

test('Model displays the exact supplier mockup for every framed size and colour',async()=>{
 const server=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',optimizeDeps:{noDiscovery:true}})
 try{
  const {ProductCard,frameMatrix}=await server.ssrLoadModule('/src/Shop.jsx')
  const {frameModelPhoto}=await server.ssrLoadModule('/src/catalog.js')
  const variants=['13x18 cm / 5x7','21x29.7 cm / 8x12"','A3 (29.7 x 42 cm)','A2 (42 x 59.4 cm)'].flatMap((size,i)=>
   ['negro','blanco','de madera','de madera oscura'].map((color,j)=>({id:String(4*i+j),title:size+' - Horizontal - Marco '+color,photo:'https://example.com/model-'+(4*i+j)+'.jpg'})))
  const p={id:'frame',index:-1,variants,photos:['general.jpg']}
  const paper={id:'paper',index:-1,variants:[{id:'p1',title:'A4',photo:'https://example.com/paper.jpg'}],photos:['paper.jpg']}
  const id='print-p1'
  const card={title:'Test',disabled:[],sale:true,views:['Print','Frame','Photograph'].map(kind=>({kind,label:kind,src:'photo:example'})),printLinks:{[id]:{title:'A4',productId:'paper',variantId:'p1',finish:'Print'}},prices:{...Object.fromEntries(variants.map(v=>[v.id,3000+Number(v.id)])),[id]:1941}}
  const catalog={items:[p,paper],cards:{paper:{views:[{kind:'Print',src:'photo:paper'}]}}}
  const render=(position,choice,overrides={})=>renderToStaticMarkup(createElement(ProductCard,{p,card,catalog,position,choice,config:{mode:'live'},bagCountry:'ES',onAdd:()=>{},...overrides}))
  const matrix=frameMatrix(variants)
  for(const v of variants){
   const markup=render(3,v.id)
   assert.match(markup,/sceneModel/)
   assert.match(markup,/aria-pressed="true">Model</)
   assert.ok(markup.includes('src="'+v.photo+'"'))
   assert.ok(markup.includes('aria-label="'+matrix.byId.get(v.id).color+'" aria-pressed="true"'))
   assert.ok(markup.includes((card.prices[v.id]/100).toFixed(2)))
   assert.doesNotMatch(markup,/customSheet|general\.jpg/)
  }
  assert.match(render(1,'5'),/sceneFrame/)
  assert.doesNotMatch(render(1,'5'),/model-5\.jpg/)
  assert.match(render(0,id),/scenePrint/)
  assert.doesNotMatch(render(0,id),/Frame colour/)
  assert.doesNotMatch(render(1,'5',{editor:true}),/>Model</)
  assert.doesNotMatch(render(0,'p1',{p:paper,card:{...card,views:[card.views[0]],printLinks:{}}}),/>Model</)
  assert.equal(frameModelPhoto(catalog,p,card,{id}),null)
  const linked={id:'print-5'},linkedCard={printLinks:{[linked.id]:{productId:'frame',variantId:'5',finish:'Frame'}}}
  assert.equal(frameModelPhoto(catalog,paper,linkedCard,linked),variants[5].photo)
  const partial={...p,variants:variants.map(v=>v.id==='5'?{...v,photo:null}:v)}
  assert.match(render(3,'5',{p:partial}),/Preview unavailable/)
  const shared={...p,variants:variants.map(v=>({...v,photo:'https://example.com/shared.jpg?variant='+v.id}))}
  assert.doesNotMatch(render(1,'5',{p:shared}),/>Model</)
 }finally{await server.close()}
})
