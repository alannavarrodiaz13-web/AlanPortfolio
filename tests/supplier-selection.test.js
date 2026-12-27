import test from 'node:test'
import assert from 'node:assert/strict'
import {loadSupplierSelection,publishRequirements} from '../src/supplierSelection.js'
import {supplier,printifyTemplate} from '../server/_private/suppliers.js'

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
 const complete={provider:'Printify',shop:'1',model:'one',modelCheck:{shop:'1',model:'one',ok:true},ready:true,hasOriginal:true,sourceLong:6000,title:'Test product',format:'Case',paper:false,pending:''}
 assert.deepEqual(publishRequirements(complete),[])
 assert.match(publishRequirements({...complete,hasOriginal:false})[0],/original/)
 assert.match(publishRequirements({...complete,shop:'',model:''}).join(' '),/tienda/)
 assert.match(publishRequirements({...complete,model:''}).join(' '),/producto base/)
 assert.match(publishRequirements({...complete,modelCheck:{shop:'1',model:'one',ok:false,message:'Varias imágenes'}}).join(' '),/Varias imágenes/)
 assert.match(publishRequirements({...complete,sourceLong:2000}).join(' '),/2400/)
})
const product={id:'one',title:'Phone case',blueprint_id:4,print_provider_id:5,variants:[{id:10,is_enabled:true,price:2399},{id:11,is_enabled:false,price:2399}],print_areas:[{variant_ids:[10,11],placeholders:[{position:'front',images:[{id:'old-file',x:.5,y:.5,scale:1,angle:0}]}]}]}
test('Printify model check refuses multi-image or missing variant coverage before upload',()=>{
 assert.equal(printifyTemplate(product).variants.length,1)
 assert.throws(()=>printifyTemplate({...product,variants:[]}),/variantes/)
 assert.throws(()=>printifyTemplate({...product,print_areas:[{variant_ids:[10],placeholders:[{images:[{},{}]}]}]}),/una sola imagen/)
 assert.throws(()=>printifyTemplate({...product,variants:[...product.variants,{id:20,is_enabled:true,price:2300}]}),/área de impresión/)
})
test('Printify preflight only reads and creation copies verified variants into a non-public draft',async t=>{
 const old=globalThis.fetch,token=process.env.PRINTIFY_API_TOKEN,calls=[]
 process.env.PRINTIFY_API_TOKEN='test-token'
 t.after(()=>{globalThis.fetch=old;if(token===undefined)delete process.env.PRINTIFY_API_TOKEN;else process.env.PRINTIFY_API_TOKEN=token})
 globalThis.fetch=async (url,options)=>{
  calls.push({url,method:options.method,body:options.body&&JSON.parse(options.body)})
  if(url.endsWith('/one.json'))return Response.json(product)
  if(url.endsWith('/uploads/images.json'))return Response.json({id:'new-image'})
  if(url.endsWith('/products.json'))return Response.json({id:'new-product'})
  throw Error('Unexpected request')
 }
 const r=await supplier({provider:'Printify',shop:'1',model:'one'})
 assert.equal(r.model.ok,true);assert.equal(calls.length,1);assert.equal(calls[0].method,'GET')
 const created=await supplier({provider:'Printify',shop:'1',model:'one',title:'New case'},'https://example.test/temporary-file')
 assert.equal(created.id,'new-product');const body=calls.at(-1).body
 assert.equal(body.visible,false);assert.deepEqual(body.variants,[{id:10,price:2399,is_enabled:true}]);assert.deepEqual(body.print_areas[0].variant_ids,[10]);assert.equal(body.print_areas[0].placeholders[0].images[0].id,'new-image')
})
