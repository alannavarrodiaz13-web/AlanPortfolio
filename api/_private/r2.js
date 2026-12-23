import {createHash,createHmac} from "node:crypto"

const hash=data=>createHash("sha256").update(data).digest("hex")
const mac=(key,value)=>createHmac("sha256",key).update(value).digest()
export function enabled(){
 const {R2_ACCOUNT_ID:id,R2_ACCESS_KEY_ID:key,R2_SECRET_ACCESS_KEY:secret,R2_BUCKET:bucket}=process.env
 return /^[a-f0-9]{32}$/.test(id)&&!!key&&!!secret&&!!bucket&&/^[a-z0-9-]{3,63}$/.test(bucket)
}
// S3 SigV4 query authentication. Restrict signing to internal gallery paths.
export function signed(method,path,seconds=300,headers={}){
 if(!enabled()||!/^gallery\/(masters\/\d+\/[a-f0-9-]{36}\.jpg|licenses\/\d+\.json)$/.test(path))throw Error("Invalid R2 configuration or path")
 const {R2_ACCOUNT_ID:id,R2_ACCESS_KEY_ID:key,R2_SECRET_ACCESS_KEY:secret,R2_BUCKET:bucket}=process.env
 const host=id+".r2.cloudflarestorage.com",uri="/"+bucket+"/"+path
 const time=new Date().toISOString().replace(/[:-]|\.\d{3}/g,""),day=time.slice(0,8)
 const scope=day+"/auto/s3/aws4_request",algorithm="AWS4-HMAC-SHA256"
 const fields={...headers,host},names=Object.keys(fields).sort(),list=names.join(";")
 const query=new URLSearchParams({"X-Amz-Algorithm":algorithm,"X-Amz-Credential":key+"/"+scope,"X-Amz-Date":time,"X-Amz-Expires":String(seconds),"X-Amz-SignedHeaders":list}).toString()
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
export async function copyVerified(path,bytes){
 if(bytes.length<10000||bytes.length>100000000||bytes[0]!==255||bytes[1]!==216)throw Error()
 if(!await object("HEAD",path))await object("PUT",path,bytes,{"content-type":"image/jpeg","if-none-match":"*"})
 const r=await object("GET",path)
 if(!r||r.headers.get("content-type")!=="image/jpeg"||hash(Buffer.from(await r.arrayBuffer()))!==hash(bytes))throw Error("Copy verification failed")
}