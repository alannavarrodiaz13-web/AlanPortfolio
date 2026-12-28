import test from 'node:test'
import assert from 'node:assert/strict'
import {templatePlan, selectedTemplateVariants,templateFiles,areaKey,gelatoCreationPayload} from '../src/gelatoTemplates.js'
import {printMetrics,isPaperFormat,validCustomFormat} from '../src/printResolution.js'
import {validLayout} from '../src/designPresets.js'
import {publishRequirements} from '../src/supplierSelection.js'
import {printifyMeasurements,printifyTemplate} from '../server/_private/suppliers.js'
import {targetPrice,priceBreakdown} from '../src/priceMath.js'
const uid=n=>'11111111-1111-4111-8111-'+String(n).padStart(12,'0')
const variant=(n,w,h,productUid='flat_a4_standard',title='Size '+n)=>({id:uid(n),title,productUid,imagePlaceholders:[{name:'Design',printArea:'front',width:w,height:h}]})
const input={id:uid(90),templateName:'Matte print',variants:[variant(1,210,297),variant(2,297,420,'flat_a3_standard'),variant(3,420,594,'flat_a2_standard'),variant(4,210,297,'flat_a4_alternative')]}
const plan=templatePlan(input,input.id)
test('Gelato multi-size template produces exact per-area files, reuses only identical print areas',()=>{
 const selected=selectedTemplateVariants(plan,input.variants.map(v=>v.id))
 assert.equal(selected.length,4)
 assert.equal(new Set(selected.map(areaKey)).size,3)
 const paths=new Map()
 const files=selected.map(v=>{if(!paths.has(areaKey(v)))paths.set(areaKey(v),'field/'+uid(100+paths.size)+'.png');return {id:v.id,width:v.width,height:v.height,pathname:paths.get(areaKey(v))}})
 const mapped=templateFiles(plan,files)
 assert.equal(mapped[0].pathname,mapped[3].pathname)
 assert.notEqual(mapped[0].pathname,mapped[1].pathname)
 assert.equal(mapped[2].placeholder,'Design')
 const urls=new Map([...paths.values()].map((p,i)=>[p,'https://private.example.test/print-'+i+'?signature=test']))
 const payload=gelatoCreationPayload(plan,mapped,'Photo / Paper',urls)
 assert.equal(payload.templateId,input.id)
 assert.equal(payload.isVisibleInTheOnlineStore,false)
 assert.deepEqual(payload.variants.map(v=>v.templateVariantId),input.variants.map(v=>v.id))
 assert.equal(payload.variants[0].imagePlaceholders[0].fileUrl,payload.variants[3].imagePlaceholders[0].fileUrl)
 assert.equal(payload.variants[2].imagePlaceholders[0].fitMethod,'meet')
 assert.throws(()=>templateFiles(plan,[...files.slice(0,1),{...files[1],pathname:files[0].pathname}]),/áreas/)
 assert.throws(()=>templateFiles(plan,[{...files[0],width:220}]),/medidas/)
 assert.throws(()=>templateFiles(plan,[{...files[0],pathname:'https://example.test/print.png'}]),/medidas/)
 assert.throws(()=>selectedTemplateVariants(plan,[files[0].id,files[0].id]))
})
test('real Gelato frame and paper templates never mix and incompatible multiple placeholders are rejected',()=>{
 const mixed=templatePlan({...input,variants:[input.variants[0],variant(5,210,297,'framed_a4_wood'),{...variant(6,100,200,'apparel_product'),imagePlaceholders:[]}]},input.id)
 assert.equal(mixed.variants[1].finish,'Frame')
 assert.equal(mixed.variants[2].compatible,false)
 assert.throws(()=>selectedTemplateVariants(mixed,[uid(1),uid(5)]),/acabado/)
 assert.throws(()=>selectedTemplateVariants(mixed,[uid(6)]),/incompatibles/)
 assert.equal(selectedTemplateVariants(mixed,[uid(5)])[0].uid,'framed_a4_wood')
})
test('non-A4 formats can publish when an actual matching template is verified, even with other products pending',()=>{
 const opts={provider:'Gelato',paper:true,format:'A2',ready:true,hasOriginal:true,sourceLong:6000,productName:'Print',pending:'pending-product',gelatoSelection:{valid:true,finish:'Print'}}
 assert.deepEqual(publishRequirements(opts),[])
 assert.match(publishRequirements({...opts,gelatoSelection:null}).join(' '),/plantilla/)
 assert.match(publishRequirements({...opts,gelatoSelection:{valid:true,finish:'Other'}}).join(' '),/diseño/)
 assert.deepEqual(publishRequirements({...opts,gelatoSelection:{valid:true,finish:'Other'},paper:false,format:'Custom'}),[])
})
test('exact supplier area uses original pixels, no extra bleed or unwanted orientation; reusable custom design layout',()=>{
 const a4=printMetrics('A2',false,4000,6000,100,'native',{area:{width:210,height:297},paper:true})
 const a2=printMetrics('A4',false,4000,6000,100,'native',{area:{width:420,height:594},paper:true})
 assert.deepEqual([a4.w,a4.h,a4.bleed],[210,297,0])
 assert.deepEqual([a2.w,a2.h,a2.bleed],[420,594,0])
 assert.ok(a4.effectiveDpi>a2.effectiveDpi)
 const custom={width:245,height:100,paper:false}
 assert.equal(validCustomFormat(custom),true)
 assert.equal(isPaperFormat('Custom',custom),false)
 const mug=printMetrics('Custom',false,6000,4000,100,'300',{custom,layout:{side:10,top:5,bottom:15}})
 assert.deepEqual([mug.w,mug.h,mug.W,mug.H,mug.bleed],[245,100,196,80,0])
 assert.equal(validLayout({format:'Custom',custom,vertical:false,showFooter:false,layoutMode:'custom',marginSide:10,marginTop:5,marginBottom:15}),true)
})
test('Printify dimensions reflect the actual enabled variant and print position; not invented physical dimensions',()=>{
 const p={variants:[{id:1,title:'S',price:1000,is_enabled:true},{id:2,title:'M',price:1000,is_enabled:true},{id:3,title:'L',price:1000,is_enabled:true,is_available:false}],print_areas:[{variant_ids:[1,2,3],placeholders:[{position:'front',images:[]}]}]}
 const catalog={variants:[{id:1,placeholders:[{position:'front',width:2000,height:3000},{position:'back',width:3000,height:4000}]},{id:2,placeholders:[{position:'front',width:2400,height:3200}]}]}
 const measurements=printifyMeasurements(p,catalog,printifyTemplate(p))
 assert.deepEqual(measurements,[{id:1,title:'S',areas:[{position:'front',width:2000,height:3000}]},{id:2,title:'M',areas:[{position:'front',width:2400,height:3200}]}])
})
test('verified cheaper paper leads to cheaper customer pricing while maintaining target margin',()=>{
 const print=targetPrice(900,410,600),frame=targetPrice(1800,650,600)
 assert.ok(print<frame)
 assert.ok(priceBreakdown(print,900,410).profit>=600)
 assert.ok(priceBreakdown(frame,1800,650).profit>=600)
})

import {publishPendingGelato} from '../src/pendingGelato.js'
import {countryPrice} from '../src/countries.js'
import {pricePatch} from '../src/priceMath.js'
for(const [title,ref,w,h,finish] of [
 ['Print','flat_a4_standard',218,305,'Print'],['Frame','framed_a4_black',218,305,'Frame'],
 ['Case','case_phone',80,160,'Other'],['Tote','bag_canvas',300,350,'Other'],
 ['Shirt','shirt_cotton',280,350,'Other'],['Mug','mug_white',200,90,'Other']
])test('Simulated creation, pricing and manual edit · '+title,async()=>{
 const source={id:uid(81),variants:[variant(2,w,h,ref,title)]}
 const plan=templatePlan(source,source.id),pathname='field/'+uid(82)+'.png'
 const selected=templateFiles(plan,[{id:uid(2),width:w,height:h,pathname}])
 const payload=gelatoCreationPayload(plan,selected,title,new Map([[pathname,'https://example.test/print.png']]))
 assert.equal(selected[0].finish,finish)
 assert.equal(payload.variants[0].templateVariantId,uid(2))
 const id=uid(83),vid=uid(84),item={id,title,status:'active',photos:['photo'],variants:[{id:vid,title,connectionStatus:'connected'}]}
 let saved={revision:'first',cards:{[id]:{title,hidden:false,disabled:[],views:[{kind:finish==='Print'?'Print':'Mockup'}]}}}
 const result=await publishPendingGelato({id,data:{...saved,items:[item]},request:async q=>{
  if(q.action==='shopSave'){assert.equal(q.revision,saved.revision);saved={revision:saved.revision+'x',cards:q.cards};return saved}
  assert.equal(q.action,'quote');return {quotes:{[vid]:{base:261,shipping:q.country==='ES'?689:900}}}
 }})
 assert.equal(result.applied,12);assert.equal(result.sale,true)
 const card=saved.cards[id],edit={...card,...pricePatch(card,'ES',vid,'',2100)}
 assert.equal(countryPrice(card,'ES',vid),1941);assert.equal(countryPrice(edit,'ES',vid),2100)
 assert.equal(countryPrice(edit,'FR',vid),countryPrice(card,'FR',vid))
})
