import * as r2 from "./r2.js"
import {randomUUID,randomInt} from "node:crypto"
import {projects as builtIn,destinations} from "../../src/data.js"
import {jpegInfo} from "../../src/jpeg.js"
const path="gallery/catalog.json",uuid=/^[a-f0-9-]{36}$/
const license=id=>"gallery/licenses/"+id+".json"
const original=(id,v)=>"gallery/masters/"+id+"/"+v+".jpg"
const preview=id=>"gallery/previews/"+id+".jpg"
const folders=new Set(destinations.flatMap(d=>d.folders))
export const validPrice=n=>Number.isSafeInteger(n)&&n>=100&&n<=100000
const validId=n=>Number.isSafeInteger(n)&&n>=1&&n<2000000000
const dynamicId=n=>validId(n)&&n>=1000000000
const clean=(s,n)=>typeof s==="string"?s.trim().slice(0,n):""
export function publicPhoto(id,metadata){
 const title=clean(metadata?.title,120),folder=metadata?.location,story=clean(metadata?.story,2000)
 if(!dynamicId(id)||!title||!folders.has(folder))throw Error("Revisa el título y la colección.")
 const settings=Object.fromEntries(["aperture","shutter","iso"].map(k=>[k,clean(metadata?.settings?.[k],30)]).filter(([,v])=>v))
 return {id,title,location:folder==="Costa Brava"?"Roses":folder,story,image:"/api/photograph?preview="+id,
  date:clean(metadata?.date,40),camera:clean(metadata?.camera,120),lens:clean(metadata?.lens,120),...(Object.keys(settings).length?{settings}:{})}
}
const empty=()=>({revision:"",photos:[],prices:{}})
async function load(){
 if(!r2.enabled())return {data:empty(),tag:null}
 const file=await r2.object("GET",path)
 if(!file)return {data:empty(),tag:null}
 const tag=r2.strongTag(file.headers.get("etag")),data=await file.json()
 if(!Array.isArray(data.photos)||typeof data.prices!=="object"||typeof data.revision!=="string")throw Error("Catálogo no disponible")
 return {data,tag}
}
export async function gallery(){return (await load()).data}
export async function findPhoto(id){
 const num=Number(id);if(!validId(num))return null
 return builtIn.find(p=>p.id===num)||(await gallery()).photos.find(p=>p.id===num)||null
}
export async function priceOf(id,data){return (data||await gallery()).prices[id]??995}
async function update(data,tag){
 const next={...data,revision:randomUUID()}
 await r2.object("PUT",path,JSON.stringify(next),{"content-type":"application/json",...(tag?{"if-match":tag}:{"if-none-match":"*"})})
 return next
}
export async function serveGallery(req,res){
 if(req.query.preview!==undefined){
  const id=Number(req.query.preview)
  if(!dynamicId(id)||!(await gallery()).photos.some(p=>p.id===id))return res.status(404).end()
  const file=await r2.object("GET",preview(id))
  if(!file||file.headers.get("content-type")!=="image/jpeg")return res.status(404).end()
  const bytes=Buffer.from(await file.arrayBuffer());if(bytes.length>1000000)throw Error()
  res.setHeader("Content-Type","image/jpeg");res.setHeader("X-Content-Type-Options","nosniff")
  res.setHeader("Cache-Control","public, max-age=86400")
  return res.end(bytes)
 }
 return res.json(await gallery())
}
export async function manageGallery(body){
 if(!r2.enabled())throw Error("R2 no está disponible.")
 const {action,id,version,price,revision,active}=body
 if(action==="galleryPrepare"){
  const {size}=body
  if(!Number.isSafeInteger(size)||size<10000||size>100000000)throw Error("JPG de 10 KB a 100 MB.")
  const data=await gallery()
  let id=randomInt(1000000000,2000000000)
  while(data.photos.some(p=>p.id===id)||await r2.record(license(id)))id=randomInt(1000000000,2000000000)
  const version=randomUUID(),key=original(id,version)
  await r2.reserve(key,size)
  return {id,version,uploadUrl:r2.signed("PUT",key,900,{"content-length":String(size),"content-type":"image/jpeg","if-none-match":"*"})}
 }
 const {data,tag}=await load()
 if(revision!==data.revision)throw Error("La galería cambió. Actualiza antes de guardar.")
 if(action==="galleryPrice"){
  if(!validPrice(price)||!validId(id)||!await findPhoto(id))throw Error("Revisa el precio.")
  return update({...data,prices:{...data.prices,[id]:price}},tag)
 }
 if(action!=="galleryPublish"||!dynamicId(id)||typeof version!=="string"||!uuid.test(version)||!validPrice(price)||typeof active!=="boolean")throw Error("Datos no válidos.")
 if(data.photos.some(p=>p.id===id))throw Error("Esta fotografía ya está publicada.")
 const p=publicPhoto(id,body.metadata)
 const master=await r2.object("HEAD",original(id,version)),size=Number(master?.headers.get("content-length"))
 if(!master||master.headers.get("content-type")!=="image/jpeg"||size<10000||size>100000000)throw Error("Falta el JPG original.")
 const source=await r2.object("GET",original(id,version),undefined,{range:"bytes=0-1048575"})
 const dimensions=jpegInfo(new Uint8Array(await source.arrayBuffer()))
 if(Math.max(dimensions.width,dimensions.height)<2400)throw Error("Original demasiado pequeño (mínimo 2400 px).")
 if(typeof body.preview!=="string"||body.preview.length>1300000)throw Error("Copia web demasiado grande.")
 const bytes=Buffer.from(body.preview,"base64"),web=jpegInfo(bytes)
 if(bytes.length>1000000||Math.max(web.width,web.height)>1400||web.hasPrivateMetadata)throw Error("Copia web no válida.")
 if(active){
  const {PRINT_SALES,STRIPE_PUBLIC_KEY,STRIPE_SECRET_KEY}=process.env
  if(PRINT_SALES!=="live"||!STRIPE_PUBLIC_KEY?.startsWith("pk_live_")||! /^(sk|rk)_live_/.test(STRIPE_SECRET_KEY||""))throw Error("Stripe en producción no disponible.")
 }
 const existing=await r2.record(license(id))
 if(existing&&existing.version!==version)throw Error("ID ya reservado.")
 if(!await r2.object("HEAD",preview(id))){
  await r2.reserve(preview(id),Math.max(10000,bytes.length))
  await r2.object("PUT",preview(id),bytes,{"content-type":"image/jpeg","if-none-match":"*"})
 }
 // Keep the paid original private. Publish the catalogue last.
 await r2.saveRecord(license(id),{version,active})
 return update({...data,photos:[...data.photos,p],prices:{...data.prices,[id]:price}},tag)
}
