import test from 'node:test'
import assert from 'node:assert/strict'
import {gelatoProductSpec,productTypes,productCollection,matchesShopFilters,productInfo,validShopPresentation} from '../src/shopPresentation.js'
import {shopCardError} from '../server/lib/showcase.js'

const museum='flat_a4_250-gsm-100lb-uncoated-offwhite-archival_4-0_ver'
const matte='flat_a4_200-gsm-80lb-uncoated_4-0_ver'
const frame='framed_poster_mounted_a4_black_wood_w12xt22-mm_plexiglass_a4_170-gsm-65lb-coated-silk_4-0_ver'
const card={title:'Elephants',description:'Serengeti',views:[{kind:'Print',label:'Print',src:'gelato:0',models:{}}],hidden:false,disabled:[]}
const destinations=[{name:'Tanzania',folders:['Serengeti','Zanzibar']},{name:'Catalunya',folders:['Barcelona','Garraf','Costa Brava']},{name:'Costa Rica',folders:['Manuel Antonio']}]
const projects=[{title:'Elephants',location:'Serengeti'},{title:'Elephants II',location:'Serengeti'},{title:'Just here',location:'Roses'},{title:'Forest',location:'Manuel Antonio'}]
test('only confirmed archival paper is labelled museum quality',()=>{
 assert.match(gelatoProductSpec(museum).material,/Museum-quality.*250/)
 assert.match(gelatoProductSpec(matte).material,/Premium matte.*200/)
 const f=gelatoProductSpec(frame);assert.match(f.material,/170/);assert.match(f.frame,/Wooden.*plexiglass/);assert.doesNotMatch(f.material,/museum/i)
 assert.equal(gelatoProductSpec('flat_a4_300-gsm_other').environment,undefined)
 assert.equal(gelatoProductSpec('unknown-museum-quality').material,undefined)
 assert.match(gelatoProductSpec('bag_product_bsc_tote-bag_bqa_clc_bsi_std-t_bco_natural_bpr_4-0').material,/100% cotton/)
 assert.match(gelatoProductSpec('phonecase_apple_iphone-16promax_tough_white_glossy').material,/TPU/)
})
test('collections follow photo titles, dynamic destinations, known folder aliases and user override',()=>{
 assert.equal(productCollection({title:'Field Notes - Elephants - A4'},card,{projects,destinations}),'Tanzania')
 assert.equal(productCollection({title:'Elephant · Tote'},{title:'Elephant · Tote',description:'Tote bag'},{projects,destinations}),'Tanzania')
 assert.equal(productCollection({title:'Just here · iPhone Case'},{title:'Just here'}, {projects,destinations}),'Catalunya')
 assert.equal(productCollection({title:'Forest · Tote'},{title:'Forest'},{projects,destinations}),'Costa Rica')
 assert.equal(productCollection({title:'Unknown'},{title:'Unknown',description:'Garraf · print'},{projects,destinations}),'Catalunya')
 assert.equal(productCollection({title:'Elephants'},{...card,shopCollection:'Wildlife'},{projects,destinations}),'Wildlife')
 assert.equal(productCollection({title:'Unknown'},{title:'Unknown'},{projects,destinations}),'')
})
test('type filters combine with collection and retain dual-finish products in both print lists',()=>{
 const p={title:'Elephants',variants:[{spec:gelatoProductSpec(frame)}]}
 const types=productTypes(p,{...card,views:[...card.views,{kind:'Frame'}]})
 assert.ok(types.includes('prints'));assert.ok(types.includes('framed'))
 const e={collection:'Tanzania',types};assert.ok(matchesShopFilters(e));assert.ok(matchesShopFilters(e,'Tanzania','framed'));assert.ok(!matchesShopFilters(e,'Catalunya','prints'));assert.ok(!matchesShopFilters(e,'','totes'))
 assert.deepEqual(productTypes({title:'Elephant · tote bag',printify:true},{views:[]}),['totes'])
 assert.deepEqual(productTypes({title:'Dragonfly',phone:true},{views:[]}),['cases'])
})
test('selected print, native frame, linked supplier and legacy frame each use their own material',()=>{
 const p={id:'a',variants:[{id:'p',spec:gelatoProductSpec(museum)}]},linked={id:'b',variants:[{id:'f',spec:gelatoProductSpec(frame)}]}
 const c={...card,printLinks:{'print-f':{productId:'b',variantId:'f',finish:'Frame'}}}
 const catalog={items:[p,linked],cards:{b:{shopInfo:{}}}}
 assert.match(productInfo({catalog,p,card:c,variant:p.variants[0],finish:'print'}).material,/Museum-quality/)
 assert.match(productInfo({catalog,p,card:c,variant:{id:'print-f'},finish:'frame'}).material,/170/)
 assert.match(productInfo({catalog,p,card:{...card,frameRefs:{'p-Black':frame}},variant:p.variants[0],frame:'Black',finish:'frame'}).material,/170/)
 assert.equal(productInfo({catalog,p,card,variant:p.variants[0],frame:'Black',finish:'frame'}).material,'')
 const printify={id:'c',printify:true,variants:[{id:'123',title:'Natural'}]};const cp={...card,shopInfo:{default:{material:'100% verified cotton'}}}
 assert.equal(productInfo({p:printify,card:cp,variant:printify.variants[0]}).material,'100% verified cotton')
 assert.equal(productInfo({p:printify,card,variant:printify.variants[0]}).material,'')
 assert.match(productInfo({p:printify,card,variant:printify.variants[0]}).production,/Printed to order/)
})
test('presentation settings validate without breaking existing cards',()=>{
 assert.equal(shopCardError({a:card}),null)
 const edited={...card,shopCollection:'Tanzania',shopType:'prints',shopInfo:{print:{material:'Archival matte paper'},frame:{environment:'FSC-certified paper or equivalent'}}}
 assert.ok(validShopPresentation(edited));assert.equal(shopCardError({a:edited}),null)
 assert.equal(validShopPresentation({...card,shopCollection:'x'.repeat(61)}),false)
 assert.equal(validShopPresentation({...card,shopType:'made-up'}),false)
 assert.equal(validShopPresentation({...card,shopInfo:{print:{unknown:'not supported'}}}),false)
})
