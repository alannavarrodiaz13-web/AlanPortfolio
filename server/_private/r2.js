import {createHash,createHmac} from "node:crypto"
import {namedPaths} from "./named-originals.js"

const hash=data=>createHash("sha256").update(data).digest("hex")
const mac=(key,value)=>createHmac("sha256",key).update(value).digest()
export function enabled(){
 const {R2_ACCOUNT_ID:id,R2_ACCESS_KEY_ID:key,R2_SECRET_ACCESS_KEY:secret,R2_BUCKET:bucket}=process.env
 return /^[a-f0-9]{32}$/.test(id)&&!!key&&!!secret&&!!bucket&&/^[a-z0-9-]{3,63}$/.test(bucket)
}
// S3 SigV4 query authentication. Restrict signing to internal storage paths.
export const printPath=/^(?:field\/(?:[a-f0-9-]{36}|[a-f0-9]{64})|frames\/[a-f0-9-]{36})\.png$/
export function signed(method,path,seconds=300,headers={},cursor=""){
 const named=namedPaths.has(path)&&["GET","HEAD"].includes(method)
 const mockup=/^showcase\/photos\/[a-f0-9-]{36}\.(?:jpg|png)$/.test(path)&&["GET","HEAD","PUT"].includes(method)
 const print=printPath.test(path)&&["GET","HEAD","PUT"].includes(method)
 const model=(/^studio\/gelato-models\/(?:Print|PrintVertical|Frame|FrameVertical|Tote|Case)\.json$/.test(path)||path==="studio/gelato-templates.json")&&["GET","HEAD","PUT"].includes(method)
 if(!enabled()||!model&&!named&&!print&&!mockup&&!(path===""&&method==="GET")&&!["gallery/quota.json","gallery/catalog.json"].includes(path)&&!/^gallery\/(masters\/\d+\/[a-f0-9-]{36}\.jpg|licenses\/\d+\.json|previews\/\d+(?:\/[a-f0-9-]{36})?\.jpg|named\/\d+\/[a-f0-9-]{36}\.json)$/.test(path))throw Error("Invalid R2 configuration or path")
 const {R2_ACCOUNT_ID:id,R2_ACCESS_KEY_ID:key,R2_SECRET_ACCESS_KEY:secret,R2_BUCKET:bucket}=process.env
 const encode=s=>encodeURIComponent(s).replace(/[!'()*]/g,c=>"%"+c.charCodeAt(0).toString(16).toUpperCase())
 const host=id+".r2.cloudflarestorage.com",uri="/"+bucket+"/"+path.split("/").map(encode).join("/")
 const time=new Date().toISOString().replace(/[:-]|\.\d{3}/g,""),day=time.slice(0,8)
 const scope=day+"/auto/s3/aws4_request",algorithm="AWS4-HMAC-SHA256"
 const fields={...headers,host},names=Object.keys(fields).sort(),list=names.join(";")
 let query=new URLSearchParams({"X-Amz-Algorithm":algorithm,"X-Amz-Credential":key+"/"+scope,"X-Amz-Date":time,"X-Amz-Expires":String(seconds),"X-Amz-SignedHeaders":list}).toString()
 if(!path)query+=(cursor?"&continuation-token="+encodeURIComponent(cursor).replace(/[!'()*]/g,c=>"%"+c.charCodeAt(0).toString(16).toUpperCase()):"")+"&list-type=2"
 const canonical=[method,uri,query,names.map(k=>k+":"+fields[k]+"\n").join(""),list,"UNSIGNED-PAYLOAD"].join("\n")
 const signingKey=[day,"auto","s3","aws4_request"].reduce(mac,"AWS4"+secret)
 const signature=mac(signingKey,[algorithm,time,scope,hash(canonical)].join("\n")).toString("hex")
 return "https://"+host+uri+"?"+query+"&X-Amz-Signature="+signature
}
export async function object(method,path,body,headers={}){
 const r=await fetch(signed(method,path,300,headers),{method,body,headers,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(45000)})
 if(r.status===404&&method!=="PUT")return null
 if(!r.ok)throw Error("R2 "+r.status)
 return r
}
export async function record(path){
 const r=await object("GET",path)
 return r?r.json():null
}
export async function saveRecord(path,data,create=false){
 await object("PUT",path,JSON.stringify(data),{"content-type":"application/json",...(create?{"if-none-match":"*"}:{})})
}
export function strongTag(value){
 const match=/^(?:"([a-f0-9]{32}(?:-\d+)?)"|([a-f0-9]{32}(?:-\d+)?))$/i.exec(value||"")
 if(!match)throw Error("R2_ETAG")
 return '"'+(match[1]||match[2])+'"'
}
// A read of a JSON catalog must not depend on transport ETag headers.
// For conditional writes use the observed strong ETag, a verified HEAD,
// or the MD5 of the exact bytes for our own single-PUT JSON objects.
function mutableTag(value){
 const match=/^(?:"([a-zA-Z0-9._:+/-]{1,128})"|([a-zA-Z0-9._:+/-]{1,128}))$/.exec(value||"")
 return match?'"'+(match[1]||match[2])+'"':null
}
export async function jsonRecord(path,forWrite=false){
 const response=await object("GET",path)
 if(!response)return {data:null,tag:null,bytes:null}
 const bytes=Buffer.from(await response.arrayBuffer())
 const data=JSON.parse(bytes.toString("utf8"))
 if(!forWrite)return {data,tag:null,bytes}
 let tag=mutableTag(response.headers.get("etag"))
 if(!tag){
  const head=await object("HEAD",path)
  if(!head)throw Error("R2_RECORD_CHANGED")
  tag=mutableTag(head.headers.get("etag"))
  if(tag){
   const check=await object("GET",path,undefined,{"if-match":tag})
   if(!check||!Buffer.from(await check.arrayBuffer()).equals(bytes))throw Error("R2_RECORD_CHANGED")
  }else tag='"'+createHash("md5").update(bytes).digest("hex")+'"'
 }
 return {data,tag,bytes}
}
export async function copyVerified(path,bytes){
 if(bytes.length<10000||bytes.length>100000000||bytes[0]!==255||bytes[1]!==216)throw Error()
 if(!await object("HEAD",path)){
  await reserve(path,bytes.length)
  await object("PUT",path,bytes,{"content-type":"image/jpeg","if-none-match":"*"})
 }
 const r=await object("GET",path)
 if(!r||r.headers.get("content-type")!=="image/jpeg"||hash(Buffer.from(await r.arrayBuffer()))!==hash(bytes))throw Error("Copy verification failed")
}
// Include old versions and pending signed PUTs. Never release an unconfirmed
// upload just because the URL expired: a request could still be in flight.
const limit=9_000_000_000,margin=2_000_000,ledger="gallery/quota.json"
// Bucket-wide accounting. Keep original photos separate from production files.
export function storageBreakdown(files){
 const groups={originals:{bytes:0,count:0},production:{bytes:0,count:0},previews:{bytes:0,count:0},orders:{bytes:0,count:0},other:{bytes:0,count:0}}
 for(const [key,size] of files){
  const group=/^(Porfolio og\/|gallery\/masters\/)/.test(key)?'originals':key.startsWith('field/')?'production':/^(gallery\/previews\/|showcase\/photos\/)/.test(key)?'previews':key.startsWith('frames/')?'orders':'other'
  groups[group].bytes+=size
  if(size>0)groups[group].count++
 }
 return groups
}
async function inventory(){
 const files=new Map()
 let cursor=""
 for(let page=0;page<100;page++){
  const r=await fetch(signed("GET","",300,{},cursor),{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)})
  if(!r.ok)throw Error("R2 inventory")
  const xml=await r.text()
  const entries=[...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)]
  if(!xml.includes("<ListBucketResult")||Number(xml.match(/<KeyCount>(\d+)<\/KeyCount>/)?.[1])!==entries.length)throw Error()
  for(const [,entry] of entries){
   const key=entry.match(/<Key>([\s\S]+?)<\/Key>/)?.[1],size=Number(entry.match(/<Size>(\d+)<\/Size>/)?.[1])
   if(!key||!Number.isSafeInteger(size)||files.has(key))throw Error()
   files.set(key,size)
  }
  if(xml.includes("<IsTruncated>false</IsTruncated>"))return files
  cursor=xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/)?.[1]
  if(!cursor)throw Error()
 }
 throw Error("Inventory incomplete")
}
export async function reserve(path,size){
 if(path&&(!Number.isSafeInteger(size)||size<10000||size>(printPath.test(path)?150000000:100000000)))throw Error()
 for(let n=0;n<4;n++){
  const {data:old,tag}=await jsonRecord(ledger,!!path)
  const pending=old?old.pending:{}
  if(!pending||typeof pending!=="object"||Array.isArray(pending))throw Error("R2_QUOTA_RECORD")
  const files=await inventory()
  const used=[...files.values()].reduce((a,b)=>a+b,0)
  let reserved=0
  for(const [key,bytes] of Object.entries(pending)){
   if(!Number.isSafeInteger(bytes)||bytes<10000)throw Error()
   if(files.has(key))delete pending[key]
   else reserved+=bytes
  }
  const remaining=Math.max(0,limit-used-reserved-margin)
  if(!path)return {used,reserved,limit,remaining,breakdown:storageBreakdown(files)}
  if(files.has(path))throw Error()
  if(pending[path]===size)return
  if(pending[path]||size>remaining||Object.keys(pending).length>=5000)throw Error("R2_LIMIT")
  pending[path]=size
  const headers={"content-type":"application/json",...(old?{"if-match":n%2?tag.slice(1,-1):tag}:{"if-none-match":"*"})}
  const result=await fetch(signed("PUT",ledger,300,headers),{method:"PUT",headers,body:JSON.stringify({pending}),redirect:"error",signal:AbortSignal.timeout(10000)})
  if(result.ok)return
  if(![409,412].includes(result.status))throw Error()
 }
 throw Error("Concurrent reservations")
}
