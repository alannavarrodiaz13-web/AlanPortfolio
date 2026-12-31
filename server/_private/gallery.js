import {destinationName} from '../../src/destinationNames.js'
import * as r2 from "./r2.js"
import {randomUUID,randomInt,createHash} from "node:crypto"
import {projects as builtIn} from "../../src/data.js"
import {galleryDestinations,newCollection,newDestination,validCoordinates,canonicalFolder,mergePhotos,validateFeatured,validateFeaturedDescriptions,removeGalleryCollection,validatePhotoOrder} from "../../src/galleryCollections.js"
import {jpegInfo} from "../../src/jpeg.js"
const path="gallery/catalog.json",uuid=/^[a-f0-9-]{36}$/
const license=id=>"gallery/licenses/"+id+".json"
const original=(id,v)=>"gallery/masters/"+id+"/"+v+".jpg"
const preview=(id,v)=>"gallery/previews/"+id+(v?"/"+v:"")+".jpg"
const previewUrl=(id,v)=>"/api/photograph?preview="+id+(v?"&v="+v:"")
const previewVersion=(id,version)=>createHash("sha256").update("preview:"+id+":"+version).digest("hex").slice(0,32).replace(/^(........)(....)(....)(....)(............)$/,"$1-$2-$3-$4-$5")
export const validPrice=n=>Number.isSafeInteger(n)&&n>=100&&n<=100000
const validId=n=>Number.isSafeInteger(n)&&n>=1&&n<2000000000
const dynamicId=n=>validId(n)&&n>=1000000000
const clean=(s,n)=>typeof s==="string"?s.trim().slice(0,n):""
export function publicPhoto(id,metadata,data={},previous=null,image=previewUrl(id)){
 const title=clean(metadata?.title,120),folder=canonicalFolder(metadata?.location),story=clean(metadata?.story,2000)
 const folders=galleryDestinations(data).flatMap(d=>d.folders).map(canonicalFolder)
 if(!(previous?validId(id):dynamicId(id))||!title||!folders.includes(folder))throw Error("Revisa el título y la colección.")
 const settings=Object.fromEntries(["aperture","shutter","iso"].map(k=>[k,clean(metadata?.settings?.[k],30)]).filter(([,v])=>v))
 return {id,title,location:folder,story,image,
  date:clean(metadata?.date,40),camera:clean(metadata?.camera,120),lens:clean(metadata?.lens,120),...(Object.keys(settings).length?{settings}:{}),
  ...(previous?.path?{path:previous.path}:{}),...(previous?.albums?{albums:previous.albums}:{}),...(previous?.width?{width:previous.width,height:previous.height}:{})}
}
const empty=()=>({revision:"",photos:[],prices:{},collections:[],places:[],versions:{},removedBuiltIn:[],featured:null,featuredDescriptions:{},photoOrder:[]})
async function load(forWrite=false){
 if(!r2.enabled())return {data:empty(),tag:null}
 const {data:stored,tag,bytes}=await r2.jsonRecord(path,forWrite)
 if(!stored)return {data:empty(),tag:null,bytes:null}
 const data={...empty(),...stored}
 if(!Array.isArray(data.photos)||!Array.isArray(data.collections)||!Array.isArray(data.places)||!Array.isArray(data.removedBuiltIn)||data.featured!==null&&!Array.isArray(data.featured)||!data.versions||typeof data.prices!=="object"||typeof data.revision!=="string")throw Error("R2_CATALOG_FORMAT")
 return {data,tag,bytes}
}
export async function gallery(){return (await load()).data}
const findIn=(data,id)=>mergePhotos(builtIn,data.photos).find(p=>p.id===id)||null
export async function findPhoto(id){
 const num=Number(id);if(!validId(num))return null
 return findIn(await gallery(),num)
}
export async function priceOf(id,data){return (data||await gallery()).prices[id]??995}
export async function currentReplacement(id){return (await gallery()).versions[id]||null}
async function update(data,tag){
 const next={...data,revision:randomUUID()}
 const headers={"content-type":"application/json",...(tag?{"if-match":tag}:{"if-none-match":"*"})}
 try{await r2.object("PUT",path,JSON.stringify(next),headers)}catch(e){
  if(!tag||!["R2 409","R2 412"].includes(e.message))throw e
  const latest=await load(true);if(latest.tag!==tag||latest.data.revision!==data.revision)throw e
  await r2.object("PUT",path,JSON.stringify(next),{...headers,"if-match":tag.slice(1,-1)})
 }
 return next
}
const publicCatalog=({photos,prices,revision,collections,places,removedBuiltIn,featured,featuredDescriptions,photoOrder})=>({photos,prices,revision,collections,places,removedBuiltIn,featured,featuredDescriptions,photoOrder})
export async function serveGallery(req,res){
 if(req.query.preview!==undefined){
  const id=Number(req.query.preview),v=req.query.v
  if(!validId(id)||(v!==undefined&&(typeof v!=="string"||!uuid.test(v))))return res.status(404).end()
  const p=(await gallery()).photos.find(p=>p.id===id)
  if(!p||p.image!==previewUrl(id,v))return res.status(404).end()
  const file=await r2.object("GET",preview(id,v))
  if(!file||file.headers.get("content-type")!=="image/jpeg")return res.status(404).end()
  const bytes=Buffer.from(await file.arrayBuffer());if(bytes.length>1000000)throw Error()
  res.setHeader("Content-Type","image/jpeg");res.setHeader("X-Content-Type-Options","nosniff")
  res.setHeader("Cache-Control",v?"public, max-age=31536000, immutable":"public, max-age=86400")
  return res.end(bytes)
 }
 return res.json(publicCatalog(await gallery()))
}
async function validateFiles(id,version,body){
 if(typeof version!=="string"||!uuid.test(version))throw Error("Versión no válida.")
 const master=await r2.object("HEAD",original(id,version)),size=Number(master?.headers.get("content-length"))
 if(!master||master.headers.get("content-type")!=="image/jpeg"||size<10000||size>100000000)throw Error("Falta el JPG original.")
 const source=await r2.object("GET",original(id,version),undefined,{range:"bytes=0-1048575"})
 const dimensions=jpegInfo(new Uint8Array(await source.arrayBuffer()))
 if(Math.max(dimensions.width,dimensions.height)<2400)throw Error("Original demasiado pequeño (mínimo 2400 px).")
 return validatePreview(body)
}
function validatePreview(body){
 if(typeof body.preview!=="string"||body.preview.length>1300000)throw Error("Copia web demasiado grande.")
 const bytes=Buffer.from(body.preview,"base64"),web=jpegInfo(bytes)
 if(bytes.length>1000000||Math.max(web.width,web.height)>1400||web.hasPrivateMetadata)throw Error("Copia web no válida.")
 return {bytes,web}
}
async function savePreview(id,v,bytes){
 const key=preview(id,v)
 if(!await r2.object("HEAD",key)){
  await r2.reserve(key,Math.max(10000,bytes.length))
  await r2.object("PUT",key,bytes,{"content-type":"image/jpeg","if-none-match":"*"})
 }else{
  const existing=await r2.object("GET",key)
  if(!existing||!Buffer.from(await existing.arrayBuffer()).equals(bytes))throw Error("La copia web no coincide con la subida anterior.")
 }
}
function live(){
 const {PRINT_SALES,STRIPE_PUBLIC_KEY,STRIPE_SECRET_KEY}=process.env
 return PRINT_SALES==="live"&&STRIPE_PUBLIC_KEY?.startsWith("pk_live_")&&/^(sk|rk)_live_/.test(STRIPE_SECRET_KEY||"")
}
export async function manageGallery(body){
 if(!r2.enabled())throw Error("R2 no está disponible.")
 const {action,id,version,price,revision,active}=body
 if(action==="galleryPrepare"||action==="galleryReplacePrepare"){
  const {size}=body
  if(!Number.isSafeInteger(size)||size<10000||size>100000000)throw Error("JPG de 10 KB a 100 MB.")
  const data=await gallery()
  let target=id
  if(action==="galleryReplacePrepare"){
   if(!validId(id)||!findIn(data,id)||!await r2.record(license(id)))throw Error("Primero vincula el original privado de esta foto en R2.")
  }else{
   target=randomInt(1000000000,2000000000)
   while(data.photos.some(p=>p.id===target)||await r2.record(license(target)))target=randomInt(1000000000,2000000000)
  }
  const version=randomUUID(),key=original(target,version)
  await r2.reserve(key,size)
  return {id:target,version,uploadUrl:r2.signed("PUT",key,900,{"content-length":String(size),"content-type":"image/jpeg","if-none-match":"*"})}
 }
 if(action==="galleryUploadStatus"){
  const {size}=body;if(!validId(id)||typeof version!=="string"||!uuid.test(version)||!Number.isSafeInteger(size)||size<10000||size>100000000)throw Error("Datos de subida no validos.")
  const key=original(id,version),file=await r2.object("HEAD",key)
  if(file){if(file.headers.get("content-type")!=="image/jpeg"||Number(file.headers.get("content-length"))!==size)throw Error("El JPG guardado no coincide con el seleccionado.")
   return {id,version,stored:true}}
  await r2.reserve(key,size)
  return {id,version,stored:false,uploadUrl:r2.signed("PUT",key,900,{"content-length":String(size),"content-type":"image/jpeg","if-none-match":"*"})}
 }
 const {data,tag,bytes:catalogBytes}=await load(true)
 if(action==="galleryCheck"){
  if(catalogBytes){
   const headers={"content-type":"application/json","if-match":tag}
   try{await r2.object("PUT",path,catalogBytes,headers)}catch(e){
    if(!["R2 409","R2 412"].includes(e.message))throw e
    const latest=await load(true);if(latest.tag!==tag||latest.data.revision!==data.revision)throw e
    await r2.object("PUT",path,catalogBytes,{...headers,"if-match":tag.slice(1,-1)})
   }
   const verified=await load();if(verified.data.revision!==data.revision||!verified.bytes.equals(catalogBytes))throw Error("R2_RECORD_CHANGED")
  }
  return {ok:true,revision:data.revision,photos:data.photos.length,places:data.places.length}
 }
 if(revision!==data.revision)throw Error("La galería cambió. Actualiza antes de guardar.")
 if(action==="galleryDestination"){
  const place=newDestination(data,body.name,body.lat,body.lon)
  return publicCatalog(await update({...data,places:[...data.places,place]},tag))
 }
 if(action==="galleryMovePin"){
  if(!data.places.some(p=>destinationName(p.name)===destinationName(body.name))||!validCoordinates(body.lat,body.lon))throw Error("Destino o coordenadas no validas.")
  return publicCatalog(await update({...data,places:data.places.map(p=>destinationName(p.name)===destinationName(body.name)?{...p,lat:body.lat,lon:body.lon}:p)},tag))
 }
 if(action==="galleryCollection"){
  const collection=newCollection(data,body.parent,body.name)
  return publicCatalog(await update({...data,collections:[...data.collections,collection]},tag))
 }
 if(action==="galleryRemoveCollection")return publicCatalog(await update(removeGalleryCollection(data,builtIn,body.name,body.kind,body.moveTo),tag))
 if(action==="galleryOrder")return publicCatalog(await update({...data,photoOrder:validatePhotoOrder(data,body.ids)},tag))
 if(action==="galleryFeatured"){
  const featured=validateFeatured(data,body.ids)
  return publicCatalog(await update({...data,featured,featuredDescriptions:validateFeaturedDescriptions(data,featured,body.descriptions)},tag))
 }
 const previous=validId(id)?findIn(data,id):null
 if(action==="galleryPrice"){
  if(!validPrice(price)||!previous)throw Error("Revisa el precio.")
  return publicCatalog(await update({...data,prices:{...data.prices,[id]:price}},tag))
 }
 if(action==="galleryEdit"){
  if(!previous||!validPrice(price))throw Error("Revisa la fotografía y el precio.")
  const p=publicPhoto(id,body.metadata,data,previous,previous.image)
  let versions=data.versions
  if(body.reuseVersion!==undefined){
   if(version!==undefined)throw Error("Selecciona solo un original.")
   const {master}=await import("./originals.js"),entry=await master(id)
   if(!entry||entry.storage!=="r2"||entry.version!==body.reuseVersion)throw Error("El original privado cambio. Vuelve a cargarlo.")
   const {bytes,web}=validatePreview(body),v=previewVersion(id,entry.version+":"+createHash("sha256").update(bytes).digest("hex"))
   await savePreview(id,v,bytes);p.image=previewUrl(id,v);p.width=web.width;p.height=web.height
  }else if(version!==undefined){
   if(!await r2.record(license(id)))throw Error("Primero vincula el original privado de esta foto en R2.")
   const {bytes,web}=await validateFiles(id,version,body),v=previewVersion(id,version)
   await savePreview(id,v,bytes)
   p.image=previewUrl(id,v);p.width=web.width;p.height=web.height
   // One compare-and-swap changes both the public preview and private original pointer.
   // Preserve the license's sale status and all previous original versions.
   versions={...versions,[id]:version}
  }
  return publicCatalog(await update({...data,photos:data.photos.some(x=>x.id===id)?data.photos.map(x=>x.id===id?p:x):[...data.photos,p],versions,prices:{...data.prices,[id]:price}},tag))
 }
 if(action!=="galleryPublish"||!dynamicId(id)||!validPrice(price)||typeof active!=="boolean")throw Error("Datos no válidos.")
 if(previous)throw Error("Esta fotografía ya está publicada.")
 const p=publicPhoto(id,body.metadata,data)
 const {bytes,web}=await validateFiles(id,version,body)
 if(active&&!live())throw Error("Stripe en producción no disponible.")
 const existing=await r2.record(license(id))
 if(existing&&existing.version!==version)throw Error("ID ya reservado.")
 await savePreview(id,undefined,bytes)
 p.width=web.width;p.height=web.height
 await r2.saveRecord(license(id),{version,active})
 return publicCatalog(await update({...data,photos:[...data.photos,p],prices:{...data.prices,[id]:price}},tag))
}
