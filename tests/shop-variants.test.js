import test from 'node:test'
import assert from 'node:assert/strict'
import {preferredVariant,resolveProductView,orderedVariants,shopVariants,products,phoneMockupMode} from '../src/catalog.js'

test('phone case opens a purchasable model, not an unpriced older option',()=>{
 const variants=[{id:'xs',title:'iPhone XS'},{id:'15',title:'iPhone 15'},{id:'16pm',title:'Apple - iPhone 16 Pro Max'}]
 const p={phone:true,title:'Field Notes - Focus on the freedom - iPhone 16 Pro Max'}
 const card={sale:true,prices:{'15':3184,'16pm':3110}}
 assert.equal(preferredVariant(p,card,variants,'').id,'16pm')
 assert.equal(preferredVariant(p,card,variants,'xs').id,'xs')
 assert.equal(preferredVariant(p,card,variants,'',true).id,'16pm')
 assert.equal(preferredVariant({...p,title:'Phone case'},card,variants,'').id,'15')
 assert.equal(preferredVariant(p,{sale:false,prices:{}},variants,'').id,'xs')
})

test('phone mockups correspond to the exact model and preserve per-view overrides',()=>{
 const a={id:'a',photo:'https://example.com/a.jpg'},b={id:'b',photo:null},c={id:'c',photo:'https://example.com/shared.jpg'},d={id:'d',photo:'https://example.com/shared.jpg'}
 const p={phone:true,original:'/photos/design.jpg',photos:['https://example.com/general.jpg'],variants:[a,b,c,d]}
 const view={kind:'Mockup',src:'gelato:0',models:{}}
 assert.deepEqual(resolveProductView(p,view,a),{src:a.photo,exact:true})
 assert.deepEqual(resolveProductView(p,view,b),{src:p.photos[0],exact:false})
 assert.deepEqual(resolveProductView(p,view,c),{src:p.photos[0],exact:false})
 const custom={...view,models:{b:'photo:abc'}}
 assert.deepEqual(resolveProductView(p,custom,b),{src:'/api/studio?image=abc',exact:true})
 assert.deepEqual(resolveProductView(p,custom,a),{src:a.photo,exact:true})
 assert.deepEqual(resolveProductView(p,{kind:'Photograph',src:'original',models:{}},a),{src:p.original,exact:true})
})
test('Gelato phone case falls back to the featured model, not the artwork',()=>{
 const featured={id:'16pm',title:'Apple - iPhone 16 Pro Max',photo:'https://example.com/16pm.jpg'}
 const other={id:'15',title:'iPhone 15',photo:'https://example.com/15.jpg'}
 const missing={id:'xs',title:'iPhone XS',photo:null}
 const shared={id:'16',title:'iPhone 16',photo:featured.photo+'?size=large'}
 const p={phone:true,title:'Field Notes - Focus on the freedom - iPhone 16 Pro Max',original:'/photos/design.jpg',photos:['https://example.com/primary.jpg','https://example.com/alternate.jpg'],variants:[featured,other,missing,shared]}
 const view={kind:'Mockup',src:'gelato:0',models:{}}
 assert.deepEqual(resolveProductView(p,view,missing),{src:featured.photo,exact:false,referenceModel:'iPhone 16 Pro Max'})
 assert.deepEqual(resolveProductView(p,view,shared),{src:featured.photo,exact:false,referenceModel:'iPhone 16 Pro Max'})
 assert.deepEqual(resolveProductView(p,view,other),{src:other.photo,exact:true})
 assert.deepEqual(resolveProductView(p,{...view,src:'gelato:1'},missing),{src:p.photos[1],exact:false})
 assert.deepEqual(resolveProductView(p,{...view,models:{xs:'photo:custom'}},missing),{src:'/api/studio?image=custom',exact:true})
 assert.deepEqual(resolveProductView(p,{...view,kind:'Photograph',src:'original'},missing),{src:p.original,exact:true})
 assert.deepEqual(resolveProductView({...p,printify:true},{...view,src:'gelato:1'},missing),{src:p.photos[1],exact:false})
 assert.deepEqual(resolveProductView({...p,variants:[missing],photos:[]},{...view,src:'original'},missing),{src:null,exact:false})
})
test('iPhone selectors use descending generation, grouped models without altering IDs or mockups',()=>{
 const labels=['iPhone XS','iPhone 15 Pro Max','iPhone 14','iPhone 16 Pro Max','Apple - iPhone 16','iPhone 12 Mini','iPhone XR','iPhone 16 Pro','iPhone 16 Plus','iPhone X','iPhone 15','iPhone 17','iPhone 14 Pro Max','iPhone 11 Pro']
 const variants=labels.map((title,i)=>({title,id:String(i),photo:'mockup'+i}))
 const ordered=orderedVariants(variants)
 assert.deepEqual(ordered.map(v=>v.title),['iPhone 17','Apple - iPhone 16','iPhone 16 Plus','iPhone 16 Pro','iPhone 16 Pro Max','iPhone 15','iPhone 15 Pro Max','iPhone 14','iPhone 14 Pro Max','iPhone 12 Mini','iPhone 11 Pro','iPhone XR','iPhone XS','iPhone X'])
 assert.deepEqual(variants.map(v=>v.title),labels);assert.ok(ordered.every(v=>variants[Number(v.id)]===v))
 assert.deepEqual(shopVariants({variants,printify:true,phone:true},{}),ordered)
 assert.deepEqual(products([{id:'case',title:'Case',variants,photos:[]}])[0].variants,ordered)
 const prints=[{title:'A4',id:'a4'},{title:'A2',id:'a2'}];assert.equal(orderedVariants(prints),prints)
})
test('linked print opens the cheapest verified equivalent size and preserves explicit choices and frames',()=>{
 const original={id:'a4',title:'21x29.7 cm / 8x12" - Vertical'},frameOnly={id:'manual-a5',title:'A5'}, other={id:'a3',title:'A3'}
 const cheap={id:'print-00000000-0000-4000-8000-000000000001',title:'A4 · 21 × 29.7 cm · Matte paper'},small={id:'print-00000000-0000-4000-8000-000000000002',title:'13x18 cm · Matte paper'}
 const p={phone:false},options=[original,other,cheap,small,frameOnly],card={sale:true,prices:{a4:3455,a3:4400,[cheap.id]:2151,[small.id]:1972}}
 assert.equal(preferredVariant(p,card,options,'').id,cheap.id)
 assert.equal(preferredVariant(p,card,options,'',true).id,cheap.id)
 assert.equal(preferredVariant(p,card,options,'a4').id,'a4')
 assert.equal(preferredVariant(p,{...card,defaultPrint:small.id},options,'').id,small.id)
 assert.equal(preferredVariant(p,card,[original,other,frameOnly],'').id,'a4')
 assert.equal(preferredVariant(p,{...card,prices:{a4:1000,[cheap.id]:2151}},options,'').id,'a4')
 assert.equal(preferredVariant(p,{...card,prices:{a4:3455},uk:{[cheap.id]:2108}},options,'').id,'a4')
})

import {initialPaperVariant} from '../src/catalog.js'
import {referenceDelivery,deliveryPrices} from '../src/countries.js'
test('a print opens on an available size but never replaces an explicit choice',()=>{
 const a={id:'a4'},b={id:'a3'},c={id:'small'},options=[a,b,c]
 const card={sale:true,prices:{a3:3015,small:1600},uk:{a4:2000}}
 const pick=(choice,country)=>initialPaperVariant(options,a,choice,country,card,()=>undefined)
 assert.equal(pick('','ES'),c)
 assert.equal(pick('a4','ES'),a)
 assert.equal(pick('','GB'),a)
 assert.equal(pick('','FR'),a)
 assert.equal(initialPaperVariant(options,a,'','ES',{sale:true,frameES:{'a3-Black':4500}},()=> 'Black'),b)
})

test('a print opens on the smallest verified size regardless of supplier order',()=>{
 const a4={id:'a4',title:'21x29.7 cm / 8x12" - Horizontal'},a2={id:'a2',title:'A2 (42 x 59.4 cm)'},a3={id:'a3',title:'A3 (29.7 x 42 cm)'},small={id:'small',title:'13x18 cm / 5x7″ - Horizontal'}
 const options=[a4,a2,a3,small],card={sale:true,prices:{a4:2151,a2:3200,a3:2700,small:1972},international:{US:{small:1934,a4:2100}}}
 assert.equal(initialPaperVariant(options,a4,'','',card),small)
 assert.equal(initialPaperVariant(options,a4,'','ES',card),small)
 assert.equal(initialPaperVariant(options,a4,'','US',card),small)
 assert.equal(initialPaperVariant(options,a4,'a4','ES',card),a4)
 assert.equal(initialPaperVariant(options,a4,'','ES',{...card,defaultPrint:'a3'}),a3)
 assert.equal(initialPaperVariant(options,a4,'','ES',{...card,prices:{a4:2151,a3:2700}}),a4)
 assert.equal(initialPaperVariant(options,a4,'','',{sale:true,prices:{a4:2151},international:{US:{small:1934}}}),a4)
})

test('a native frame opens on the smallest available size with the preferred colour',()=>{
 const a4={id:'a4-black',title:'21x29.7 cm / 8x12" - Horizontal - Marco negro'},white={id:'small-white',title:'13x18 cm / 5x7″ - Horizontal - Marco blanco'},black={id:'small-black',title:'13x18 cm / 5x7″ - Horizontal - Marco negro'}
 const options=[a4,white,black],card={sale:true,prices:{'a4-black':3690,'small-white':3290,'small-black':3290}}
 const pick=(choice,card)=>initialPaperVariant(options,a4,choice,'ES',card,()=>undefined,{preferredColour:v=>v.id.endsWith('black'),allowConfigured:false})
 assert.equal(pick('',card),black)
 assert.equal(pick('small-white',card),white)
 assert.equal(pick('',{...card,prices:{'a4-black':3690,'small-white':3290}}),white)
})

test('unselected delivery country shows the Spanish published rate, not the cheapest foreign rate',()=>{
 const card={prices:{small:1972},international:{US:{small:1934},FR:{small:2040}}}
 assert.deepEqual(referenceDelivery(deliveryPrices(card,'small')),{country:'ES',amount:1972})
 assert.deepEqual(referenceDelivery(deliveryPrices({...card,prices:{}},'small')),{country:'US',amount:1934})
 assert.equal(referenceDelivery([]),undefined)
})

test('phone case retains manually saved extra views when a newer model is selected',()=>{
 const older={id:'129877',title:'iPhone 17 Pro / Glossy',photo:'https://example.com/17-front.jpg'}
 const newer={id:'407772',title:'iPhone 18 Pro / Glossy',photo:'https://example.com/18-front.jpg'}
 const p={phone:true,printify:true,title:'Just here',photos:['https://example.com/general.jpg'],variants:[newer,older]}
 const model={kind:'Mockup',label:'Model',src:'gelato:0',models:{}}
 const design={kind:'Mockup',label:'Design',src:'gelato:0',models:{[older.id]:'png:design'}}
 const lifestyle={kind:'Mockup',label:'View',src:'gelato:0',models:{[older.id]:'png:lifestyle'}}
 const detail={kind:'Mockup',label:'View 4',src:'gelato:0',models:{[older.id]:'photo:detail'}}
 const views=[model,design,lifestyle,detail]
 assert.equal(phoneMockupMode(model,views),'auto')
 assert.equal(phoneMockupMode(design,views),'reference')
 assert.equal(resolveProductView(p,model,newer,views).src,newer.photo)
 assert.equal(resolveProductView(p,model,older,views).src,older.photo)
 for(const view of views.slice(1)){
  const source=view.models[older.id],path='/api/studio?image='+source.split(':')[1]+(source.startsWith('png:')?'&format=png':'')
  assert.deepEqual(resolveProductView(p,view,newer,views),{src:path,exact:false,referenceModel:older.title})
  assert.deepEqual(resolveProductView(p,view,older,views),{src:path,exact:true})
 }
 const reference={...design,modelMode:'reference',src:'photo:shared',models:{[newer.id]:'photo:new'}}
 assert.equal(resolveProductView(p,reference,older,[model,reference]).src,'/api/studio?image=shared')
 assert.equal(resolveProductView(p,reference,newer,[model,reference]).src,'/api/studio?image=new')
 const angle={kind:'Mockup',label:'Side',src:'gelato:1',models:{}}
 assert.equal(resolveProductView({...p,photos:[p.photos[0],'https://example.com/side.jpg']},angle,newer,[model,angle]).src,'https://example.com/side.jpg')
})
