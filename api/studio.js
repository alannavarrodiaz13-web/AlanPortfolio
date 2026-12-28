import {manageGallery} from "../server/_private/gallery.js"
import {frameOrders} from "../server/_private/orders.js"
import {trackingAdmin} from "../server/_private/tracking.js"
import {supplier,getPrintifyProduct,printifySnapshot} from "../server/_private/suppliers.js"
import {manageOriginal} from "../server/_private/originals.js"
import {quote,frameRates,pricing} from "./checkout.js"
import {fetchPrintifyRates} from "../server/_private/printify-rates.js"
import {validPrintifySnapshot} from "../src/printifyCatalog.js"
import {editShop,publicShop,catalog} from '../server/lib/showcase.js'
import {createHash,randomUUID} from 'node:crypto'
import {printUpload,printFileUrl} from '../server/_private/print-files.js'
import owner from '../server/lib/owner.js'
import {validTemplateId,templatePlan,selectedTemplateVariants,templateFiles,gelatoCreationPayload} from "../src/gelatoTemplates.js"
import {templates,store} from '../server/lib/field.js'
import {getGelatoApiKey,getGelatoTemplate,listStoreProducts} from '../server/lib/gelato.js'
import {activateExistingPrint} from '../server/_private/gelato-activation.js'
import {gelatoStoreItems} from './gelato/products.js'
import {record,saveRecord,enabled as r2Enabled} from '../server/_private/r2.js'
import {makeModel,modelSlots} from '../src/gelatoModels.js'
import {gelatoTemplateLibrary,registerGelatoTemplate} from '../server/_private/gelato-template-library.js'

export default async function handler(req,res){
 res.setHeader("Cache-Control","private, no-store")
 if(req.method==="GET")return publicShop(req,res)
 if(req.method!=="POST")return res.status(405).end()
 const key=req.headers.authorization?.match(/^Bearer ([0-9a-f]{64})$/)?.[1]
 if(!key||createHash("sha256").update(key).digest("hex")!==owner)return res.status(401).json({error:"Acceso privado"})
 const {action,title,kind,pathname}=req.body||{}
 if(["galleryPrepare","galleryReplacePrepare","galleryPublish","galleryPrice","galleryEdit","galleryCollection","galleryDestination","galleryMovePin","galleryUploadStatus","galleryCheck","galleryRemoveCollection","galleryFeatured","galleryOrder"].includes(action)){
  try{return res.json(await manageGallery(req.body))}catch(e){return res.status(e.message==="R2_LIMIT"||["R2 409","R2 412"].includes(e.message)?409:400).json({error:e.message==="R2_LIMIT"?"Límite de 9 GB en R2.":e.message==="R2_CATALOG_FORMAT"?"El catalogo guardado tiene un formato incompatible. No se ha modificado.":e.message==="R2_RECORD_CHANGED"?"El catalogo ha cambiado durante la lectura. Reintenta.":e.message.startsWith("R2 ")?"El almacén no confirmó el cambio. Actualiza y reintenta.":e.message})}
 }
 if(["paidOrders","saveTracking"].includes(action)){
  try{return res.json(await trackingAdmin(req.body))}catch{return res.status(400).json({error:"No se pudo consultar o guardar el seguimiento. Revisa el enlace y la conexión a Stripe."})}
 }
 if(["paidFrames","frameDraft","frameToken"].includes(action)){
  try{
   if(action==="frameToken"){
    const path="frames/"+randomUUID()+".png"
    return res.json(await printUpload(path,req.body.size))
   }
   return await frameOrders(req.body,res)
  }catch(e){if(action==="frameToken"&&e.message==="R2_LIMIT")return res.status(409).json({error:"Límite de 9 GB en R2. Subida bloqueada."});return res.status(502).json({error:action==="frameToken"?"No se pudo reservar el PNG en el almacén privado.":"No se pudo confirmar la operación. Revisa Stripe y Gelato antes de continuar."})}
 }
 if(["originalUsage","originalToken","originalSave","originalStatus","originalMigrate","originalLinkNamed","originalVerifyDelivery","originalSetVerifiedSale"].includes(action)){
  try{return res.json(await manageOriginal(req.body))}catch(e){
   if(e.message==="R2_LIMIT")return res.status(409).json({error:"Límite de 9 GB. Subida bloqueada."})
   if(e.message==="USE_GALLERY_EDITOR")return res.status(409).json({error:"Para sustituir una foto que ya tiene original, usa Gestionar galeria. Asi actualizas tambien la imagen publica."})
   if(["originalLinkNamed","originalVerifyDelivery","originalSetVerifiedSale"].includes(action)){
    const errors={R2_FILE:"JPG no encontrado o tamaño incorrecto",R2_HASH:"Huella del JPG distinta",R2_ETAG:"Identificador de versión no válido",R2_VERSION:"Registro de versión incompatible",R2_CHANGED:"Original modificado",STRIPE_OFF:"Stripe no está en producción"}
    return res.status(400).json({error:errors[e.message]||(/^R2 [45]\d\d$/.test(e.message)?e.message:"No se pudo verificar el original")})
   }
   return res.status(400).json({error:"Revisa el JPG y el almacén privado."})
  }
 }
 if(action==="supplierList"){
  try{return res.json(await supplier(req.body))}catch{return res.status(502).json({error:"No se pudo consultar la tienda. Revisa el token, tienda y permisos."})}
 }
 if(action==='gelatoTemplateLibrary'||action==='gelatoRegisterTemplate'){
  try{
   if(action==='gelatoRegisterTemplate')return res.json({template:await registerGelatoTemplate(req.body.templateId)})
   return res.json(await gelatoTemplateLibrary())
  }catch(e){return res.status(e.status===404?404:502).json({error:action==='gelatoRegisterTemplate'?(e.status===404?'La plantilla no existe en Gelato.':e.message.startsWith('Gelato template request')?'Gelato no pudo verificar la plantilla. Revisa el ID y la conexión.':e.message):'No se pudo actualizar la biblioteca de Gelato. Reintenta.'})}
 }
 if(action==='gelatoModels'||action==='saveGelatoModel'){
  const path=slot=>'studio/gelato-models/'+slot+'.json'
  try{
   if(action==='gelatoModels'){
    const pairs=await Promise.all(modelSlots.map(async slot=>[slot,await record(path(slot))]))
    return res.json({models:Object.fromEntries(pairs)})
   }
   const {slot,templateId,ids}=req.body
   if(!modelSlots.includes(slot))return res.status(400).json({error:'Categoría desconocida.'})
   let model=null
   if(templateId!==null){
    if(!validTemplateId(templateId))return res.status(400).json({error:'Plantilla inválida.'})
    model=makeModel(slot,templatePlan(await getGelatoTemplate(templateId),templateId),ids)
   }
   await saveRecord(path(slot),model)
   return res.json({model})
  }catch{return res.status(400).json({error:'No se pudo verificar el modelo en Gelato o guardarlo en R2. Revisa las variantes y vuelve a intentarlo.'})}
 }
 if(action==="gelatoTemplateInfo"||action==="gelatoTemplateRates"){
  try{
   const {templateId,ids}=req.body
   if(!validTemplateId(templateId))throw Error('Introduce un ID de plantilla de Gelato válido.')
   const plan=templatePlan(await getGelatoTemplate(templateId),templateId)
   if(action==="gelatoTemplateInfo")return res.json(plan)
   const selected=selectedTemplateVariants(plan,ids),costs=await pricing([...new Set(selected.map(v=>v.uid))],"ES")
   return res.json({quotes:Object.fromEntries(selected.filter(v=>costs[v.uid]).map(v=>[v.id,costs[v.uid]]))})
  }catch(e){return res.status(400).json({error:e.message.startsWith("Gelato template request")?"No se pudo consultar la plantilla en Gelato. Comprueba el ID y la conexión.":e.message})}
 }
 if(action==="gelatoActivatePrint"){
  try{return res.json(await activateExistingPrint(req.body.productId,fetch,getGelatoApiKey(),req.body.finish||'Print'))}catch(e){return res.status(400).json({error:e.message})}
 }
 if(action==="gelatoEditorProducts"){
  try{
   const [products,settings]=await Promise.all([gelatoStoreItems(true),catalog()])
   const imports=Object.entries(settings.cards||{}).filter(([id,c])=>validPrintifySnapshot(c?.printify,id))
   const deleted=[],unconfirmed=[]
   // Only authoritative not-found responses hide an imported record. Transient
   // faults must not erase the saved card or interrupt existing orders.
   for(let i=0;i<imports.length;i+=8)await Promise.all(imports.slice(i,i+8).map(async([id,c])=>{
    try{await getPrintifyProduct(c.printify.shop,c.printify.product)}catch(e){if([404,410].includes(e.status))deleted.push(id);else unconfirmed.push(id)}
   }))
   return res.json({products,deletedPrintify:deleted,unconfirmedPrintify:unconfirmed})
  }catch{return res.status(502).json({error:"No se pudo consultar la lista completa de Gelato."})}
 }
 if(action==="printifyImport"){
  try{const {shop,model}=req.body;const product=await getPrintifyProduct(shop,model);return res.json({product:printifySnapshot(shop,model,product)})}catch{return res.status(502).json({error:"No se pudo consultar el producto de Printify o no tiene variantes disponibles. Reintenta desde Studio."})}
 }
 if(action==="printifyRates"){
  try{const id=req.body.productId;if(typeof id!=="string"||!/^printify-[\w-]{1,91}$/.test(id))return res.status(400).json({error:"Producto de Printify no válido."});const {cards}=await catalog();const snapshot=cards[id]?.printify;if(!validPrintifySnapshot(snapshot,id))return res.status(404).json({error:"Importa este producto en Shop primero."});return res.json(await fetchPrintifyRates(snapshot))}catch(e){return res.status(502).json({error:"No se pudieron consultar las tarifas de Printify. Revisa la conexión y vuelve a intentarlo."})}
 }
 if(action==="shopPhoto"||action==="shopSave"||action==="shopOrder")return editShop(req.body,res)
 if(action==="frameRates")return frameRates(req.body,res)
 if(action==="quote")return quote(req.body.productId,res,req.body.country,req.body.variantId)
 if(action==="open")return res.json({ok:true})
 if(action==="status"){
  try{
   const item=(await listStoreProducts(store)).find(p=>p.id===req.body.id)
   if(!item)return res.status(404).json({error:"Producto no encontrado."})
   return res.json({state:item.publishingErrorCode||item.errors?.length?"error":item.status})
  }catch{return res.status(502).json({error:"No se pudo consultar el estado."})}
 }
 if((!Object.hasOwn(templates,kind)&&kind!=="custom")||typeof title!=="string"||!title.trim()||title.length>120)return res.status(400).json({error:"Revisa el formato y el título (máximo 120 caracteres)."})
 try{
  const external=["Printful","Printify"].includes(req.body.provider)
  const products=external?[]:await listStoreProducts(store)
  if(products.some(p=>p.title===title))return res.status(409).json({error:"Ya existe ese título en Gelato. Revisa la tienda antes de crear otra versión."})
  if(action==="upload"){
   const fingerprint=req.body.sha256
   if(fingerprint!==undefined&&(typeof fingerprint!=="string"||!/^[a-f0-9]{64}$/.test(fingerprint)))return res.status(400).json({error:"Huella de archivo no válida"})
   const path="field/"+(r2Enabled()&&fingerprint||randomUUID())+".png"
   return res.json(await printUpload(path,req.body.size))
  }
  if(action==="publish"&&!external&&req.body.templateId!==undefined){
   const {templateId,files}=req.body
   if(!validTemplateId(templateId))return res.status(400).json({error:"Plantilla no válida."})
   const plan=templatePlan(await getGelatoTemplate(templateId),templateId),selected=templateFiles(plan,files)
   const urls=new Map()
   for(const v of selected)if(!urls.has(v.pathname))urls.set(v.pathname,await printFileUrl(v.pathname))
   const response=await fetch("https://ecommerce.gelatoapis.com/v1/stores/"+store+"/products:create-from-template",{method:"POST",headers:{"X-API-KEY":getGelatoApiKey(),"Content-Type":"application/json"},body:JSON.stringify(gelatoCreationPayload(plan,selected,title,urls))})
   if(!response.ok)throw Error("Gelato "+response.status)
   const product=await response.json();if(!validTemplateId(product.id))throw Error("Sin ID del producto")
   return res.json({id:product.id,finish:selected[0].finish,variants:selected.length})
  }
  if(action!=="publish"||typeof pathname!=="string"||!/^field\/(?:[a-f0-9-]{36}|[a-f0-9]{64})\.png$/.test(pathname))return res.status(400).json({error:"Archivo inválido"})
  if(external){
   const presignedUrl=await printFileUrl(pathname,3600)
   const result=await supplier(req.body,presignedUrl)
   return res.status(result.error?400:200).json(result)
  }
  if(!Object.hasOwn(templates,kind))return res.status(400).json({error:"Selecciona una plantilla real de Gelato."})
  const templateId=templates[kind],template=await getGelatoTemplate(templateId)
  const variants=template.variants
  if(!variants.length||(kind!=="Case"&&variants.length!==1)||variants.some(v=>v.imagePlaceholders.length!==1))throw Error()
  const fileUrl=await printFileUrl(pathname)
  const response=await fetch("https://ecommerce.gelatoapis.com/v1/stores/"+store+"/products:create-from-template",{
   method:"POST",headers:{"X-API-KEY":getGelatoApiKey(),"Content-Type":"application/json"},
   body:JSON.stringify({title,description:title+" / Alan Navarro",templateId,publishProduct:true,variants:variants.map(v=>({templateVariantId:v.id,imagePlaceholders:[{name:v.imagePlaceholders[0].name,fileUrl}]}))})
  })
  if(!response.ok)throw Error()
  const product=await response.json()
  return res.json({id:product.id})
 }catch(e){if(action==="upload"&&e.message==="R2_LIMIT")return res.status(409).json({error:"Límite de 9 GB en R2. Subida bloqueada."});return res.status(502).json({error:action==="upload"?"No se pudo reservar el PNG en el almacén privado (máximo 150 MB).":"No se ha podido confirmar la publicación. Comprueba el catálogo del proveedor antes de reintentar."})}
}
