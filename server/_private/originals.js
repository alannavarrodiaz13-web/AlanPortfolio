import * as r2 from "./r2.js"
import {createHash,randomUUID} from "node:crypto"
import {namedOriginals} from "./named-originals.js"
import {get,head,put,issueSignedToken,presignUrl} from "@vercel/blob"
import {generateClientTokenFromReadWriteToken} from "@vercel/blob/client"
import {findPhoto,validPrice,currentReplacement} from "./gallery.js"

const index=id=>"gallery/licenses/"+id+".json"
const original=(id,version)=>"gallery/masters/"+id+"/"+version+".jpg"
const namedVersion=(id,version)=>"gallery/named/"+id+"/"+version+".json"
const uuid=/^[a-f0-9-]{36}$/
const project=findPhoto
const versionFor=sha=>[sha.slice(0,8),sha.slice(8,12),sha.slice(12,16),sha.slice(16,20),sha.slice(20,32)].join("-")
function verifiedFile(file,entry){
 return !!file&&file.headers.get("content-type")==="image/jpeg"&&Number(file.headers.get("content-length"))===entry.size
}
async function namedSource(id,version){
 const receipt=await r2.record(namedVersion(id,version))
 if(!receipt)return null
 const entry=namedOriginals[id]
 if(!entry||version!==versionFor(entry.sha256)||receipt.sha256!==entry.sha256||receipt.path!==entry.path||receipt.size!==entry.size)throw Error("R2_VERSION")
 const file=await r2.object("HEAD",entry.path)
 if(!verifiedFile(file,entry)||r2.strongTag(file.headers.get("etag"))!==receipt.etag)throw Error("R2_CHANGED")
 return receipt
}
async function canonicalFile(id,version){
 const file=await r2.object("HEAD",original(id,version))
 if(!file)return null
 const size=Number(file.headers.get("content-length"))
 if(file.headers.get("content-type")!=="image/jpeg"||!Number.isSafeInteger(size)||size<10000||size>100000000)throw Error("R2_FILE")
 return {size}
}
async function r2Delivery(id,version){
 const canonical=await canonicalFile(id,version)
 if(canonical)return {url:r2.signed("GET",original(id,version)),size:canonical.size}
 const receipt=await namedSource(id,version)
 if(!receipt)return null
 const headers={"if-match":receipt.etag}
 return {url:r2.signed("GET",receipt.path,300,headers),headers,sha256:receipt.sha256,size:receipt.size}
}
export async function master(id){
 if(r2.enabled()){
  const entry=await r2.record(index(id))
  if(entry){
   const replacement=await currentReplacement(id)
   if(replacement){if(!uuid.test(replacement)||!await canonicalFile(id,replacement))throw Error("R2_VERSION");return {version:replacement,active:entry.active,storage:"r2",managed:true}}
   if(!uuid.test(entry.version)||!(entry.named?await namedSource(id,entry.version):await canonicalFile(id,entry.version)))throw Error("R2_VERSION")
   return {...entry,storage:"r2"}
  }
 }
 return legacy(id)
}
async function legacy(id){
 const file=await get(index(id),{access:"private",useCache:false})
 return file?await new Response(file.stream).json():null
}
export async function manageOriginal({id,action,version,active,size}){
 if(action==="originalUsage")return r2.enabled()?await r2.reserve():null
 if(!Number.isInteger(id)||!await project(id))throw Error()
 if(action==="originalVerifyDelivery"||action==="originalSetVerifiedSale"){
  if(!r2.enabled())throw Error("R2_FILE")
  const entry=await master(id)
  if(!entry||entry.storage!=="r2")throw Error("R2_FILE")
  if(action==="originalVerifyDelivery"){
   const result=await r2Delivery(id,entry.version)
   if(!result)throw Error("R2_FILE")
   return result
  }
  if(typeof active!=="boolean")throw Error()
  const {PRINT_SALES,STRIPE_PUBLIC_KEY,STRIPE_SECRET_KEY}=process.env
  if(active&&(PRINT_SALES!=="live"||!STRIPE_PUBLIC_KEY?.startsWith("pk_live_")||! /^(sk|rk)_live_/.test(STRIPE_SECRET_KEY||"")))throw Error("STRIPE_OFF")
  if(entry.active!==active)await r2.saveRecord(index(id),{version:entry.version,active,...(entry.named?{named:true}:{})})
  return {available:true,active,r2:true,stored:true}
 }
 if(action==="originalLinkNamed"){
  if(!r2.enabled())throw Error()
  const entry=namedOriginals[id]
  if(!entry)throw Error()
  const existing=await r2.record(index(id))
  if(existing){
   if(!uuid.test(existing.version)||!(existing.named?await namedSource(id,existing.version):await r2.object("HEAD",original(id,existing.version))))throw Error("R2_VERSION")
   return {state:"existing",active:!!existing.active}
  }
  const file=await r2.object("GET",entry.path)
  if(!verifiedFile(file,entry))throw Error("R2_FILE")
  const bytes=Buffer.from(await file.arrayBuffer())
  if(bytes.length!==entry.size||createHash("sha256").update(bytes).digest("hex")!==entry.sha256)throw Error("R2_HASH")
  const version=versionFor(entry.sha256),etag=r2.strongTag(file.headers.get("etag"))
  const path=namedVersion(id,version),receipt={...entry,etag}
  try{await r2.saveRecord(path,receipt,true)}catch(e){if(!["R2 409","R2 412"].includes(e.message))throw e}
  const confirmed=await namedSource(id,version)
  if(!confirmed||confirmed.etag!==etag)throw Error("R2_VERSION")
  let active=false
  try{active=(await legacy(id))?.active===true}catch{/* Blocked legacy storage must not activate sales. */}
  try{await r2.saveRecord(index(id),{version,active,named:true},true)}catch(e){
   if(!["R2 409","R2 412"].includes(e.message))throw e
   const saved=await master(id)
   if(!saved||saved.storage!=="r2")throw e
   return {state:"existing",active:!!saved.active}
  }
  return {state:"copied",active}
 }
 if(action==="originalMigrate"){
  if(!r2.enabled())throw Error()
  if(await r2.record(index(id)))return {state:"existing"}
  const entry=await legacy(id)
  if(!entry)return {state:"empty"}
  if(!uuid.test(entry.version)||typeof entry.active!=="boolean")throw Error()
  const path=original(id,entry.version)
  const file=await get(path,{access:"private",useCache:false})
  if(!file)throw Error()
  await r2.copyVerified(path,Buffer.from(await new Response(file.stream).arrayBuffer()))
  await r2.saveRecord(index(id),entry,true)
  return {state:"copied"}
 }
 if(action==="originalToken"){
  if(await currentReplacement(id))throw Error("Usa el editor de galería para reemplazar la fotografía.")
  const version=randomUUID(),pathname=original(id,version)
  if(r2.enabled()){
   await r2.reserve(pathname,size)
   return {version,uploadUrl:r2.signed("PUT",pathname,900,{"content-length":String(size),"content-type":"image/jpeg","if-none-match":"*"})}
  }
  const token=await generateClientTokenFromReadWriteToken({pathname,validUntil:Date.now()+900000,allowedContentTypes:["image/jpeg"],maximumSizeInBytes:100000000,addRandomSuffix:false,allowOverwrite:false})
  return {version,pathname,token}
 }
 if(action==="originalStatus"&&r2.enabled()&&!await r2.record(index(id))){
  try{const entry=await legacy(id);return {r2:true,available:!!entry,active:!!entry?.active}}
  catch{return {r2:true,available:true,legacyUnavailable:true}}
 }
 const current=action==="originalSave"&&version?null:await master(id)
 if(action==="originalStatus")return {available:!!current,active:!!current?.active,r2:r2.enabled(),stored:current?.storage==="r2",managed:!!current?.managed}
 if(action!=="originalSave"||typeof active!=="boolean")throw Error()
 if(version&&await currentReplacement(id))throw Error("Usa el editor de galería para reemplazar la fotografía.")
 if(version!==undefined&&(!uuid.test(version)||typeof version!=="string"))throw Error()
 const v=version||current?.version
 if(!v)throw Error()
 if(r2.enabled()){
  if(!version&&current?.named){
   if(!await namedSource(id,v))throw Error("R2_VERSION")
   await r2.saveRecord(index(id),{version:v,active,named:true})
   return {active,available:true,r2:true,stored:true}
  }
  const path=original(id,v)
  if(!version&&current?.storage!=="r2"){
   const previous=await get(path,{access:"private",useCache:false})
   if(!previous)throw Error()
   await r2.copyVerified(path,Buffer.from(await new Response(previous.stream).arrayBuffer()))
  }
  const file=await r2.object("HEAD",path)
  const size=Number(file?.headers.get("content-length"))
  if(!file||!(size>=10000&&size<=100000000)||file.headers.get("content-type")!=="image/jpeg")throw Error()
  await r2.saveRecord(index(id),{version:v,active})
  return {active,available:true,r2:true,stored:true}
 }
 const file=await head(original(id,v))
 if(file.size<10000||file.contentType!=="image/jpeg")throw Error()
 await put(index(id),JSON.stringify({version:v,active}),{contentType:"application/json",access:"private",allowOverwrite:true,addRandomSuffix:false,cacheControlMaxAge:60})
 return {active,available:true}
}
export async function delivery(session){
 const m=session.metadata||{}
 if(session.payment_status!=="paid"||session.mode!=="payment"||!validPrice(Number(m.price??995))||session.amount_total!==Number(m.price??995)||session.currency!=="eur"||m.kind!=="personal-jpeg"||!/^\d{1,10}$/.test(m.photo||"")||!uuid.test(m.version)||session.created<Date.now()/1000-7*86400)throw Error()
 const pathname=original(Number(m.photo),m.version)
 if(r2.enabled()){
  const result=await r2Delivery(Number(m.photo),m.version)
  if(result)return result
 }
 const signed=await issueSignedToken({pathname,operations:["get","head"],validUntil:Date.now()+300000})
 const {presignedUrl}=await presignUrl(signed,{access:"private",operation:"get",pathname})
 return {url:presignedUrl}
}
export {project}
