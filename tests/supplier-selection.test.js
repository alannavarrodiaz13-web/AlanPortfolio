import test from 'node:test'
import assert from 'node:assert/strict'
import {loadSupplierSelection,publishRequirements,validPrintPositions} from '../src/supplierSelection.js'
import {supplier,printifyTemplate,printifyAreas} from '../server/_private/suppliers.js'

const shops=[{id:1,name:'Kyssd'},{id:2,name:'My Etsy Store'}],models=[{id:'one',name:'Phone case'},{id:'two',name:'Tote bag'}]
test('Printify connects to KYSSD by default and refresh keeps shop and model',async()=>{
 const calls=[]
 const request=async body=>{calls.push(body);return body.shop?{models}:{shops}}
 assert.deepEqual(await loadSupplierSelection(request,'Printify'),{shops,models,shop:'1',model:''})
 assert.deepEqual(await loadSupplierSelection(request,'Printify','2','two'),{shops,models,shop:'2',model:'two'})
 assert.equal(calls.at(-1).shop,'2')
 assert.equal((await loadSupplierSelection(request,'Printify','1','missing')).model,'')
 const failure=await loadSupplierSelection(async b=>b.shop?{error:'API error'}:{shops},'Printify','2','two')
 assert.equal(failure.shop,'2');assert.equal(failure.shops.length,2);assert.match(failure.error,/API error/)
})
test('Publish checklist explains missing original, model or incompatible template',()=>{
 const complete={provider:'Printify',shop:'1',model:'one',modelCheck:{shop:'1',model:'one',ok:true,positions:[{id:'front'}],groups:[['front']]},printPositions:['front'],ready:true,hasOriginal:true,sourceLong:6000,productName:'Test product',format:'Case',paper:false,pending:''}
 assert.deepEqual(publishRequirements(complete),[])
 assert.deepEqual(publishRequirements({...complete,title:'',showFooter:false,format:'Tote'}),[])
 assert.match(publishRequirements({...complete,productName:''}).join(' '),/nombre del producto/)
 assert.match(publishRequirements({...complete,hasOriginal:false})[0],/original/)
 assert.match(publishRequirements({...complete,shop:'',model:''}).join(' '),/tienda/)
 assert.match(publishRequirements({...complete,model:''}).join(' '),/producto base/)
 assert.match(publishRequirements({...complete,modelCheck:{shop:'1',model:'one',ok:false,message:'Varias imágenes'}}).join(' '),/Varias imágenes/)
 assert.match(publishRequirements({...complete,sourceLong:2000}).join(' '),/2400/)
 assert.match(publishRequirements({...complete,printPositions:[]}).join(' '),/zona de impresión/)
})
const product={id:'one',title:'Phone case',blueprint_id:4,print_provider_id:5,variants:[{id:10,is_enabled:true,price:2399},{id:11,is_enabled:false,price:2399}],print_areas:[{variant_ids:[10,11],placeholders:[{position:'front',images:[{id:'old-file',x:.5,y:.5,scale:1,angle:0}]}]}]}
test('Printify model check refuses missing variant coverage and unsupported embroidery',()=>{
 assert.equal(printifyTemplate(product).variants.length,1)
 assert.throws(()=>printifyTemplate({...product,variants:[]}),/variantes/)
 assert.throws(()=>printifyTemplate({...product,print_areas:[{variant_ids:[10],placeholders:[{position:'front_embroidery',images:[]}]}]}),/zona de impresión/)
 assert.throws(()=>printifyTemplate({...product,variants:[...product.variants,{id:20,is_enabled:true,price:2300}]}),/zona de impresión/)
})
const tote={...product,id:'tote',title:'Tote bag',print_areas:[{variant_ids:[10,11],placeholders:[{position:'front',decoration_method:'dtg',images:[{id:'old-layer-a'},{id:'old-layer-b'}]},{position:'back',images:[]}]}]}
test('Tote supports one or both faces, replaces multiple old layers, never copies old artwork',()=>{
 const template=printifyTemplate(tote)
 assert.deepEqual(template.positions.map(p=>p.id),['front','back'])
 assert.deepEqual(template.defaultPositions,['front'])
 assert.equal(validPrintPositions(template,['front']),true)
 assert.equal(validPrintPositions(template,['front','back']),true)
 const front=printifyAreas(template,['front'],'new-image')
 assert.deepEqual(front,[{variant_ids:[10],placeholders:[{position:'front',decoration_method:'dtg',images:[{id:'new-image',x:.5,y:.5,scale:1,angle:0}]}]}])
 const both=printifyAreas(template,['front','back'],'new-image')
 assert.equal(both[0].placeholders.length,2)
 assert.deepEqual(both[0].placeholders[1].images,[{id:'new-image',x:.5,y:.5,scale:1,angle:0}])
 assert.equal(tote.print_areas[0].placeholders[0].images.length,2)
 assert.throws(()=>printifyAreas(template,[],'new-image'))
 assert.throws(()=>printifyAreas(template,['unknown'],'new-image'))
 assert.throws(()=>printifyAreas(template,undefined,'new-image'))
})
test('Selected print locations must cover every active variant',()=>{
 const second={...product,variants:[...product.variants,{id:20,is_enabled:true,price:2500}],print_areas:[{variant_ids:[10],placeholders:[{position:'front',images:[]}]},{variant_ids:[20],placeholders:[{position:'back',images:[]}]}]}
 const template=printifyTemplate(second)
 assert.equal(validPrintPositions(template,['front']),false)
 assert.throws(()=>printifyAreas(template,['front'],'new-image'))
 assert.equal(validPrintPositions(template,['front','back']),true)
 assert.deepEqual(printifyAreas(template,['front','back'],'new-image').map(a=>a.variant_ids),[[10],[20]])
})
test('Printify preflight only reads and creation copies verified variants into a non-public draft',async t=>{
 const old=globalThis.fetch,token=process.env.PRINTIFY_API_TOKEN,calls=[]
 process.env.PRINTIFY_API_TOKEN='test-token'
 t.after(()=>{globalThis.fetch=old;if(token===undefined)delete process.env.PRINTIFY_API_TOKEN;else process.env.PRINTIFY_API_TOKEN=token})
 globalThis.fetch=async (url,options)=>{
  calls.push({url,method:options.method,body:options.body&&JSON.parse(options.body)})
  if(url.endsWith('/one.json'))return Response.json(product)
  if(url.endsWith('/tote.json'))return Response.json(tote)
  if(url.endsWith('/uploads/images.json'))return Response.json({id:'new-image'})
  if(url.endsWith('/products.json'))return Response.json({id:'new-product'})
  throw Error('Unexpected request')
 }
 const r=await supplier({provider:'Printify',shop:'1',model:'one'})
 assert.equal(r.model.ok,true);assert.equal(calls.length,1);assert.equal(calls[0].method,'GET')
 const created=await supplier({provider:'Printify',shop:'1',model:'one',title:'New case'},'https://example.test/temporary-file')
 assert.equal(created.id,'new-product');const body=calls.at(-1).body
 assert.equal(body.visible,false);assert.deepEqual(body.variants,[{id:10,price:2399,is_enabled:true}]);assert.deepEqual(body.print_areas[0].variant_ids,[10]);assert.equal(body.print_areas[0].placeholders[0].images[0].id,'new-image')
 const checked=await supplier({provider:'Printify',shop:'1',model:'tote'})
 assert.deepEqual(checked.model.positions.map(p=>p.id),['front','back'])
 const beforeInvalid=calls.length
 const rejected=await supplier({provider:'Printify',shop:'1',model:'tote',title:'New tote',positions:['nonexistent']},'https://example.test/temporary-file')
 assert.match(rejected.error,/zonas de impresión/);assert.equal(calls.length,beforeInvalid+1)
 const toteDraft=await supplier({provider:'Printify',shop:'1',model:'tote',title:'New tote',positions:['front','back']},'https://example.test/temporary-file')
 assert.equal(toteDraft.id,'new-product');assert.deepEqual(calls.at(-1).body.print_areas[0].placeholders.map(p=>p.position),['front','back'])
})
