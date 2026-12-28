import test from 'node:test'
import assert from 'node:assert/strict'
import {inspectTemplateLibrary,currentTemplateIds} from '../server/_private/gelato-template-library.js'
import {templateSlots,defaultTemplateVariants,templateIdFromInput} from '../src/gelatoModels.js'
import {listGelatoTemplateIds} from '../server/lib/gelato.js'
const [frame,duplicate,print,vertical]=currentTemplateIds
const extra='11111111-2222-4333-8444-555555555555'
const v=(id,uid,w,h,title)=>({id,productUid:uid,title,imagePlaceholders:[{name:'Design',printArea:'front',width:w,height:h}]})
const rows={
 [frame]:{id:frame,templateName:'Frame vertical',variants:[v(extra,'framed_poster_a4_ver',218,305,'A4 - Vertical')]},
 [print]:{id:print,templateName:'Print horizontal',variants:[v(extra,'flat_a4_standard_hor',305,218,'A4 - Horizontal')]},
 [extra]:{id:extra,templateName:'New tote',variants:[v(frame,'bag_product_tote',305,350,'Natural')]}
}
const lookup=async id=>{if(id===vertical)throw Object.assign(Error('Timeout'),{status:503});if(!rows[id])throw Object.assign(Error('Missing'),{status:404});return rows[id]}
test('registered templates are verified, new IDs appear, deleted IDs disappear and failed lookups are distinguished',async()=>{
 const result=await inspectTemplateLibrary({discover:async()=>({ids:null,status:404}),lookup,registered:[extra],models:{FrameVertical:{id:frame},Print:{id:duplicate}}})
 assert.deepEqual(result.templates.map(t=>t.id),[frame,print,extra])
 assert.equal(result.mode,'registered')
 assert.equal(result.missing,1)
 assert.equal(result.failed,1)
 assert.equal(result.models.Print,null)
 assert.equal(result.models.FrameVertical.id,frame)
 assert.deepEqual(result.templates.map(t=>t.slots),[['FrameVertical'],['Print'],['Tote']])
})
test('live enumeration excludes all removed seeds and automatically shows newly created templates',async()=>{
 const result=await inspectTemplateLibrary({discover:async()=>({ids:[extra],status:200}),lookup})
 assert.deepEqual(result.templates.map(t=>t.id),[extra])
 assert.equal(result.mode,'live')
 const empty=await inspectTemplateLibrary({discover:async()=>({ids:[],status:200}),lookup})
 assert.deepEqual(empty.templates,[])
})
test('the live list handles a real response shape, unsupported endpoints and malformed results',async()=>{
 const discover=payload=>listGelatoTemplateIds(async()=>new Response(JSON.stringify(payload),{status:200}),'test')
 assert.deepEqual((await discover({templates:[{id:extra}]})).ids,[extra])
 assert.deepEqual(await listGelatoTemplateIds(async()=>new Response('{}',{status:404}),'test'),{ids:null,status:404})
 assert.deepEqual(await discover({products:[]}),{ids:null,status:'unexpected'})
})
test('template ID extraction accepts only a UUID or an official Gelato template editing link',()=>{
 assert.equal(templateIdFromInput(extra),extra)
 assert.equal(templateIdFromInput('https://dashboard.gelato.com/e-commerce-product-wizard/edit-product-template/'+frame+'/'+extra),extra)
 assert.equal(templateIdFromInput('https://other.example/'+extra),'')
})
test('default paper selection respects real orientation, standard sizes and exact artwork areas',()=>{
 const paper=(id,title,width,height,uid)=>({id,title,width,height,uid,finish:'Print',area:'front',compatible:true})
 const variants=[paper('a','13x18 cm',188,138,'flat_a5_hor'),paper('b','A4',305,218,'flat_a4_hor'),paper('c','A4',218,305,'flat_a4_ver'),paper('d','30x40 cm',408,308,'flat_other_hor')]
 assert.deepEqual(templateSlots(variants),['Print','PrintVertical'])
 assert.deepEqual(defaultTemplateVariants({variants},'Print').map(v=>v.id),['a','b'])
 assert.deepEqual(defaultTemplateVariants({variants},'PrintVertical').map(v=>v.id),['c'])
})
