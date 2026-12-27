import test from 'node:test'
import assert from 'node:assert/strict'
import {preferredVariant,resolveProductView,orderedVariants,shopVariants,products} from '../src/catalog.js'

test('phone case opens a purchasable model, not an unpriced older option',()=>{
 const variants=[{id:'xs',title:'iPhone XS'},{id:'15',title:'iPhone 15'},{id:'16pm',title:'Apple - iPhone 16 Pro Max'}]
 const p={phone:true,title:'Field Notes - Focus on the freedom - iPhone 16 Pro Max'}
 const card={sale:true,prices:{'15':3184,'16pm':3110}}
 assert.equal(preferredVariant(p,card,variants,'').id,'16pm')
 assert.equal(preferredVariant(p,card,variants,'xs').id,'xs')
 assert.equal(preferredVariant(p,card,variants,'',true).id,'xs')
 assert.equal(preferredVariant({...p,title:'Phone case'},card,variants,'').id,'15')
 assert.equal(preferredVariant(p,{sale:false,prices:{}},variants,'').id,'xs')
})

test('phone mockups correspond to the exact model and preserve per-view overrides',()=>{
 const a={id:'a',photo:'https://example.com/a.jpg'},b={id:'b',photo:null},c={id:'c',photo:'https://example.com/shared.jpg'},d={id:'d',photo:'https://example.com/shared.jpg'}
 const p={phone:true,original:'/photos/design.jpg',photos:['https://example.com/general.jpg'],variants:[a,b,c,d]}
 const view={kind:'Mockup',src:'gelato:0',models:{}}
 assert.deepEqual(resolveProductView(p,view,a),{src:a.photo,exact:true})
 assert.deepEqual(resolveProductView(p,view,b),{src:p.original,exact:false})
 assert.deepEqual(resolveProductView(p,view,c),{src:p.original,exact:false})
 const custom={...view,models:{b:'photo:abc'}}
 assert.deepEqual(resolveProductView(p,custom,b),{src:'/api/studio?image=abc',exact:true})
 assert.deepEqual(resolveProductView(p,custom,a),{src:a.photo,exact:true})
 assert.deepEqual(resolveProductView(p,{kind:'Photograph',src:'original',models:{}},a),{src:p.original,exact:true})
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
