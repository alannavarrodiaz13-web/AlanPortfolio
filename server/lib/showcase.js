import {get,put,list} from '@vercel/blob'
import {validCountry} from "../../src/countries.js"
import * as r2 from "../_private/r2.js"
import {jpegInfo} from "../../src/jpeg.js"
import {randomUUID} from 'node:crypto'
import {validShopPresentation} from '../../src/shopPresentation.js'
import {validOrder} from "../../src/displayOrder.js"
import {validPrintifySnapshot} from "../../src/printifyCatalog.js"
import {validPrintLinks,linkedPrintifyRef,linkedFinish,hasLinkedFinish} from "../../src/linkedPrints.js"
import {designLinkError} from '../../src/printDesigns.js'
const prefix="showcase/versions/"
// Correct the legacy Leopard card whose Frame view was automatically generated.
// Keep older intentionally framed cards intact; existing prices are retained.
export function normalizePaperCards(cards){
 if(!cards||typeof cards!=="object"||Array.isArray(cards))return cards
 return Object.fromEntries(Object.entries(cards).map(([id,c])=>{
  if(!c||!Array.isArray(c.views)||!c.views.some(v=>v.kind==="Print"))return [id,c]
  if(c.frameMode!=="linked"&&id!=="48c6cdda-c306-47bf-915f-1bfebe1a0aba")return [id,c]
  return [id,{...c,frameMode:"linked",views:c.nativeFrame===true||hasLinkedFinish(c,"Frame")?c.views:c.views.filter(v=>v.kind!=="Frame")}]
 }))
}
async function latest(){
 let cursor,n=0
 do{
  const result=await list({prefix,cursor,limit:1000})
  for(const blob of result.blobs){
   const match=blob.pathname.slice(prefix.length).match(/^(\d+)\.json$/)
   if(match)n=Math.max(n,Number(match[1]))
  }
  cursor=result.hasMore?result.cursor:undefined
 }while(cursor)
 return n
}
async function load(n){
 const path=n?prefix+n+".json":"showcase/catalog.json"
 const result=await get(path,{access:'private',useCache:false})
 if(!result&&n)throw Error('MissingVersion')
 const data=result?await new Response(result.stream).json():{revision:'',cards:{}}
 return {...data,cards:normalizePaperCards(data.cards),order:validShopOrder(data.order)?data.order:[]}
}
const id=/^[\w-]{1,100}$/
export async function catalog(){return load(await latest())}
export async function publicShop(req,res){
 try{
  const image=req.query?.image
  if(image!==undefined){
   if(typeof image!=='string'||!/^[a-f0-9-]{36}$/.test(image))return res.status(404).end()
   const png=req.query?.format==='png'
   const path='showcase/photos/'+image+(png?'.png':'.jpg')
   const stored=r2.enabled()?await r2.object('GET',path):null
   const file=stored?null:await get(path,{access:'private'})
   if(!stored&&!file)return res.status(404).end()
   res.setHeader('Content-Type',png?'image/png':'image/jpeg')
   res.setHeader('X-Content-Type-Options','nosniff')
   res.setHeader('Cache-Control','public,max-age=31536000,immutable')
   return res.end(Buffer.from(await (stored||new Response(file.stream)).arrayBuffer()))
  }
  return res.json(await catalog())
 }catch(e){const code=e?.constructor?.name||'Error';console.error('Catalog',code);return res.status(503).json({error:'No se pudo leer la tienda.',code})}
}
const validId=s=>typeof s==='string'&&id.test(s)&&!Object.hasOwn(Object.prototype,s)
export const validShopOrder=order=>validOrder(order,validId,1000)
const short=s=>typeof s==='string'&&s.length<=200
const source=s=>typeof s==='string'&&/^(original|gelato:\d{1,4}|(?:photo|png):[a-f0-9-]{36})$/.test(s)
const frameColours=["Black","White","Natural wood","Dark wood"]
const validPrice=n=>Number.isSafeInteger(n)&&n>=100&&n<=100000
// Variant IDs remain strictly validated. Frame price keys are compound keys:
// a permitted variant ID followed by an exact supported finish (including spaces).
const validFrameKey=k=>typeof k==="string"&&frameColours.some(f=>k.endsWith("-"+f)&&validId(k.slice(0,-f.length-1)))
const priceMap=(prices,key=validId)=>prices===undefined||(prices&&typeof prices==="object"&&!Array.isArray(prices)&&Object.entries(prices).every(([k,n])=>key(k)&&validPrice(n)))
const countryPrices=(c,key=validId)=>c===undefined||(c&&typeof c==="object"&&!Array.isArray(c)&&Object.entries(c).every(([country,prices])=>validCountry(country)&&country!=="ES"&&country!=="GB"&&prices!==undefined&&priceMap(prices,key)))
function valid(c){
 return c&&validShopPresentation(c)&&countryPrices(c.international)&&countryPrices(c.frameInternational,validFrameKey)&&
 priceMap(c.prices)&&priceMap(c.uk)&&priceMap(c.frameES,validFrameKey)&&priceMap(c.frameUK,validFrameKey)&&
 (!c.hiddenFrames||Array.isArray(c.hiddenFrames)&&c.hiddenFrames.length<4&&c.hiddenFrames.every(k=>frameColours.includes(k)))&&
 [c.originalPrintVariants,c.originalFrameVariants].every(list=>list===undefined||Array.isArray(list)&&list.length<=500&&list.every(validId))&&
 (c.showOriginalPrint===undefined||typeof c.showOriginalPrint==="boolean")&&(c.showOriginalFrame===undefined||typeof c.showOriginalFrame==="boolean")&&
 (c.defaultPrint===undefined||c.defaultPrint===""||validId(c.defaultPrint)&&c.defaultPrint!=="manual-a5")&&
 (!c.defaultFrame||frameColours.includes(c.defaultFrame)&&!c.hiddenFrames?.includes(c.defaultFrame))&&
 (!c.providers||typeof c.providers==="object"&&!Array.isArray(c.providers)&&Object.entries(c.providers).every(([k,v])=>validId(k)&&["Gelato","Printful","Printify"].includes(v)))&&
 (c.pairPrintId===undefined||typeof c.pairPrintId==="string"&&/^[a-f0-9-]{36}$/i.test(c.pairPrintId))&&(c.nativeFrame===undefined||typeof c.nativeFrame==="boolean")&&(c.frameMode===undefined||c.frameMode==="linked")&&(c.sale===undefined||typeof c.sale==="boolean")&&short(c.title)&&short(c.description)&&typeof c.hidden==='boolean'&&
 Array.isArray(c.disabled)&&c.disabled.every(validId)&&Array.isArray(c.views)&&c.views.length>0&&c.views.length<=30&&
 c.views.every(v=>v&&short(v.label)&&v.label.trim()&&['Print','Frame','Photograph','Detail','Mockup'].includes(v.kind)&&source(v.src)&&(v.modelMode===undefined||["auto","reference"].includes(v.modelMode))&&
 typeof v.models==='object'&&v.models&&!Array.isArray(v.models)&&Object.entries(v.models).every(([k,s])=>validId(k)&&source(s)))
}
export function shopCardError(cards){
 if(!cards||Array.isArray(cards)||typeof cards!=="object")return "Formato de catálogo incorrecto."
 for(const [k,c] of Object.entries(cards)){
  const title=typeof c?.title==="string"&&c.title.trim()?c.title.slice(0,100):"Ficha "+k.slice(0,100)
  if(!validId(k)||!valid(c))return title+": revisa los precios, nombres de vistas y campos de la ficha."
  if(!validPrintLinks(c.printLinks,k)||Object.keys(c.printLinks||{}).length&&(!c.views.some(v=>v.kind==='Print')||k.startsWith('printify-')))return title+": referencia de impresión vinculada no válida."
  for(const [id,l] of Object.entries(c.printLinks||{})){
   if(!c.views.some(v=>v.kind===linkedFinish(c,id))||l.provider==='Printify'&&!linkedPrintifyRef(c,id,cards))return title+": comprueba la referencia del proveedor vinculado."
  }
  if(k.startsWith("printify-")?!validPrintifySnapshot(c.printify,k):!!c.printify)return title+": referencia de Printify no válida."
 }
 return designLinkError(cards)
}
// Accept only canvas-style PNG chunks; reject text, EXIF, profiles and unknown payloads.
export function validShopPng(bytes){
 if(bytes.length<45||bytes.length>1000000||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return false
 let p=8,header=false,image=false
 while(p+12<=bytes.length){
  const n=bytes.readUInt32BE(p),type=bytes.toString('ascii',p+4,p+8),end=p+12+n
  if(end>bytes.length)return false
  if(!header){if(type!=='IHDR'||n!==13)return false;const w=bytes.readUInt32BE(p+8),h=bytes.readUInt32BE(p+12);if(!w||!h||w>1400||h>1400||bytes[p+16]!==8||![2,6].includes(bytes[p+17]))return false;header=true}
  else if(type==='IDAT')image=true
  else if(type==='IEND')return image&&n===0&&end===bytes.length
  else if(!Object.hasOwn({sRGB:1,gAMA:4,cHRM:32,pHYs:9,sBIT:4},type)||n!==({sRGB:1,gAMA:4,cHRM:32,pHYs:9,sBIT:4})[type])return false
  p=end
 }
 return false
}
export async function editShop(body,res,{latestVersion=latest,loadVersion=load,storeVersion=put}={}){
 try{
  if(body.action==='shopPhoto'){
   if(typeof body.data!=='string'||body.data.length>1300000)throw Error()
   const bytes=Buffer.from(body.data,'base64')
   const png=body.format==='png'
   if(png){if(!validShopPng(bytes))throw Error()}else{const info=jpegInfo(bytes);if(bytes.length>1000000||Math.max(info.width,info.height)>1400||info.hasPrivateMetadata)throw Error()}
   const type=png?'image/png':'image/jpeg'
   const key=randomUUID()
   const path='showcase/photos/'+key+(png?'.png':'.jpg')
   if(r2.enabled()){await r2.reserve(path,Math.max(10000,bytes.length));await r2.object('PUT',path,bytes,{'content-type':type,'if-none-match':'*'})}
   else await put(path,bytes,{access:'private',contentType:type,addRandomSuffix:false})
   return res.json({source:(png?'png:':'photo:')+key})
  }
  const ordering=body.action==='shopOrder',revision=body.revision
  if(ordering&&!validShopOrder(body.order))return res.status(400).json({error:'Revisa el orden de los productos.'})
  const editedCards=ordering?null:normalizePaperCards(body.cards)
  const invalid=ordering?null:shopCardError(editedCards)
  if(invalid)return res.status(400).json({error:invalid})
  const n=await latestVersion(),current=await loadVersion(n)
  const cards=ordering?current.cards:editedCards
  const order=ordering?body.order:current.order
  if(current.revision!==revision){
   if(JSON.stringify(ordering?current.order:current.cards)===JSON.stringify(ordering?order:cards))return res.json(current)
   return res.status(409).json({error:"Ya hay otra versión publicada. Revisa los cambios antes de volver a guardar.",conflict:true})
  }
  const next={revision:randomUUID(),cards,order}
  await storeVersion(prefix+(n+1)+".json",Buffer.from(JSON.stringify(next)),{access:"private",contentType:"application/json",addRandomSuffix:false,allowOverwrite:false})
  return res.json(next)
 }catch(e){
  const code=e?.constructor?.name||"Error"
  console.error("Studio save",code)
  return res.status(503).json({error:"No se ha podido guardar ("+code+"). Conserva el borrador y reintenta."})
 }
}
