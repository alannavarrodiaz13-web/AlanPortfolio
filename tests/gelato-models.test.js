import test from 'node:test'
import assert from 'node:assert/strict'
import {standardSizes,makeModel,restoreModel,modelSlot} from '../src/gelatoModels.js'
import {applyCountryQuotes} from '../src/autoPricing.js'

const id='00000000-0000-4000-8000-000000000001'
const variants=['13x18 cm / 5x7″','21x29.7 cm / 8x12"','A3 (29.7 x 42 cm)','A2 (42 x 59.4 cm)','30x45 cm'].flatMap((title,i)=>['Black','White','Dark wood','Natural wood'].map(color=>({id:i+color,title,uid:'framed_'+i+color,finish:'Frame',width:305,height:218,area:'front',compatible:true})))
test('standard frames select the four sizes, retain finishes and reject changed references',()=>{
 const selected=standardSizes(variants,false)
 assert.equal(selected.length,16)
 assert.equal(standardSizes(variants,true).length,0)
 const model=makeModel('Frame',{id,variants},selected.map(v=>v.id))
 assert.deepEqual(restoreModel(model,{id,variants:[...variants].reverse()}),selected)
 assert.deepEqual(restoreModel(model,{id,variants:variants.slice(1)}),[])
 assert.deepEqual(restoreModel(model,{id,variants:variants.map(v=>({...v,uid:'other'}))}),[])
 assert.throws(()=>makeModel('Print',{id,variants},[variants[0].id]))
 assert.throws(()=>makeModel('FrameVertical',{id,variants},[variants[0].id]))
 assert.equal(modelSlot({finish:'Other',title:'iPhone 16'}),'Case')
 assert.equal(modelSlot({finish:'Other',uid:'classic_tote'}),'Tote')
})
test('equal production and shipping in Spain yield the same price across designs',()=>{
 const price=id=>applyCountryQuotes({disabled:[],views:[{kind:'Mockup'}]},[{id}],'ES',{[id]:{base:1546,shipping:663}}).card.prices[id]
 assert.equal(price('one'),3493)
 assert.equal(price('two'),price('one'))
})
