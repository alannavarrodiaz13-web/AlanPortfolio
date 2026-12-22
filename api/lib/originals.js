import {randomUUID} from "node:crypto"
import {get,head,put,issueSignedToken,presignUrl} from "@vercel/blob"
import {generateClientTokenFromReadWriteToken} from "@vercel/blob/client"
import {projects} from "../../src/data.js"

const index=id=>"gallery/licenses/"+id+".json"
const original=(id,version)=>"gallery/masters/"+id+"/"+version+".jpg"
const uuid=/^[a-f0-9-]{36}$/
const project=id=>projects.find(p=>p.id===Number(id))
export async function master(id){
 const file=await get(index(id),{access:"private",useCache:false})
 return file?await new Response(file.stream).json():null
}
export async function manageOriginal({id,action,version,active}){
 if(!project(id)||!Number.isInteger(id))throw Error()
 if(action==="originalToken"){
  const version=randomUUID(),pathname=original(id,version)
  const token=await generateClientTokenFromReadWriteToken({pathname,validUntil:Date.now()+900000,allowedContentTypes:["image/jpeg"],maximumSizeInBytes:100000000,addRandomSuffix:false,allowOverwrite:false})
  return {version,pathname,token}
 }
 const current=await master(id)
 if(action==="originalStatus")return {available:!!current,active:!!current?.active}
 if(action!=="originalSave"||typeof active!=="boolean")throw Error()
 if(version!==undefined&&(!uuid.test(version)||typeof version!=="string"))throw Error()
 const v=version||current?.version
 if(!v)throw Error()
 const file=await head(original(id,v))
 if(file.size<10000||file.contentType!=="image/jpeg")throw Error()
 await put(index(id),JSON.stringify({version:v,active}),{contentType:"application/json",access:"private",allowOverwrite:true,addRandomSuffix:false,cacheControlMaxAge:60})
 return {active,available:true}
}
export async function delivery(session){
 const m=session.metadata||{}
 if(session.payment_status!=="paid"||session.mode!=="payment"||session.amount_total!==995||session.currency!=="eur"||m.kind!=="personal-jpeg"||!project(m.photo)||!uuid.test(m.version)||session.created<Date.now()/1000-7*86400)throw Error()
 const pathname=original(Number(m.photo),m.version)
 const signed=await issueSignedToken({pathname,operations:["get","head"],validUntil:Date.now()+300000})
 const {presignedUrl}=await presignUrl(signed,{access:"private",operation:"get",pathname})
 return {url:presignedUrl}
}
export {project}