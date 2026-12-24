import {frameOrders} from "../server/_private/orders.js"
import {supplier} from "../server/_private/suppliers.js"
import {manageOriginal} from "../server/_private/originals.js"
import {quote,frameRates} from "./checkout.js"
import {editShop,publicShop} from '../server/lib/showcase.js'
import {createHash,randomUUID} from 'node:crypto'
import {head,issueSignedToken,presignUrl} from '@vercel/blob'
import {generateClientTokenFromReadWriteToken} from '@vercel/blob/client'
import owner from '../server/lib/owner.js'
import {templates,store} from '../server/lib/field.js'
import {getGelatoApiKey,getGelatoTemplate,listStoreProducts} from '../server/lib/gelato.js'

export default async function handler(req,res){
 res.setHeader("Cache-Control","private, no-store")
 if(req.method==="GET")return publicShop(req,res)
 if(req.method!=="POST")return res.status(405).end()
 const key=req.headers.authorization?.match(/^Bearer ([0-9a-f]{64})$/)?.[1]
 if(!key||createHash("sha256").update(key).digest("hex")!==owner)return res.status(401).json({error:"Acceso privado"})
 const {action,title,kind,pathname}=req.body||{}
 if(["paidFrames","frameDraft","frameToken"].includes(action)){
  try{
   if(action==="frameToken"){
    const path="frames/"+randomUUID()+".png"
    const token=await generateClientTokenFromReadWriteToken({pathname:path,validUntil:Date.now()+900000,allowedContentTypes:["image/png"],maximumSizeInBytes:150000000,addRandomSuffix:false,allowOverwrite:false})
    return res.json({token,pathname:path})
   }
   return await frameOrders(req.body,res)
  }catch{return res.status(502).json({error:"No se pudo confirmar la operación. Revisa Stripe y Gelato antes de continuar."})}
 }
 if(["originalUsage","originalToken","originalSave","originalStatus","originalMigrate","originalLinkNamed"].includes(action)){
  try{return res.json(await manageOriginal(req.body))}catch(e){
   if(e.message==="R2_LIMIT")return res.status(409).json({error:"Límite de 9 GB. Subida bloqueada."})
   if(action==="originalLinkNamed"){
    const errors={R2_FILE:"JPG no encontrado o tamaño incorrecto",R2_HASH:"Huella del JPG distinta",R2_ETAG:"Identificador de versión no válido",R2_VERSION:"Registro de versión incompatible",R2_CHANGED:"Original modificado"}
    return res.status(400).json({error:errors[e.message]||(/^R2 [45]\d\d$/.test(e.message)?e.message:"No se pudo verificar el original")})
   }
   return res.status(400).json({error:"Revisa el JPG y el almacén privado."})
  }
 }
 if(action==="supplierList"){
  try{return res.json(await supplier(req.body))}catch{return res.status(502).json({error:"No se pudo consultar la tienda. Revisa el token, tienda y permisos."})}
 }
 if(action==="shopPhoto"||action==="shopSave")return editShop(req.body,res)
 if(action==="frameRates")return frameRates(req.body,res)
 if(action==="quote")return quote(req.body.productId,res,req.body.country)
 if(action==="open")return res.json({ok:true})
 if(action==="status"){
  try{
   const item=(await listStoreProducts(store)).find(p=>p.id===req.body.id)
   if(!item)return res.status(404).json({error:"Producto no encontrado."})
   return res.json({state:item.publishingErrorCode||item.errors?.length?"error":item.status})
  }catch{return res.status(502).json({error:"No se pudo consultar el estado."})}
 }
 if(!Object.hasOwn(templates,kind)||typeof title!=="string"||!title.trim()||title.length>120)return res.status(400).json({error:"Revisa el formato y el título (máximo 120 caracteres)."})
 try{
  const external=["Printful","Printify"].includes(req.body.provider)
  const products=external?[]:await listStoreProducts(store)
  if(products.some(p=>p.title===title))return res.status(409).json({error:"Ya existe ese título en Gelato. Revisa la tienda antes de crear otra versión."})
  if(action==="upload"){
   const path="field/"+randomUUID()+".png"
   const token=await generateClientTokenFromReadWriteToken({pathname:path,validUntil:Date.now()+900000,allowedContentTypes:["image/png"],maximumSizeInBytes:150000000,addRandomSuffix:false,allowOverwrite:false})
   return res.json({token,pathname:path})
  }
  if(action!=="publish"||typeof pathname!=="string"||!/^field\/[a-f0-9-]{36}\.png$/.test(pathname))return res.status(400).json({error:"Archivo inválido"})
  const file=await head(pathname)
  if(file.contentType!=="image/png"||file.size<1000)throw Error()
  if(external){
   const signed=await issueSignedToken({pathname,operations:["get","head"],validUntil:Date.now()+3600000})
   const {presignedUrl}=await presignUrl(signed,{access:"private",operation:"get",pathname})
   const result=await supplier(req.body,presignedUrl)
   return res.status(result.error?400:200).json(result)
  }
  const templateId=templates[kind],template=await getGelatoTemplate(templateId)
  const variants=template.variants
  if(!variants.length||(kind!=="Case"&&variants.length!==1)||variants.some(v=>v.imagePlaceholders.length!==1))throw Error()
  const signed=await issueSignedToken({pathname,operations:["get","head"],validUntil:Date.now()+86400000})
  const {presignedUrl:fileUrl}=await presignUrl(signed,{access:"private",operation:"get",pathname})
  const response=await fetch("https://ecommerce.gelatoapis.com/v1/stores/"+store+"/products:create-from-template",{
   method:"POST",headers:{"X-API-KEY":getGelatoApiKey(),"Content-Type":"application/json"},
   body:JSON.stringify({title,description:title+" / Alan Navarro",templateId,publishProduct:true,variants:variants.map(v=>({templateVariantId:v.id,imagePlaceholders:[{name:v.imagePlaceholders[0].name,fileUrl}]}))})
  })
  if(!response.ok)throw Error()
  const product=await response.json()
  return res.json({id:product.id})
 }catch{return res.status(502).json({error:"No se ha podido confirmar la publicación. Comprueba el catálogo del proveedor antes de reintentar."})}
}
