import * as r2 from "./r2.js"
import {head,issueSignedToken,presignUrl} from "@vercel/blob"
import {generateClientTokenFromReadWriteToken} from "@vercel/blob/client"

export async function printUpload(pathname,size){
 if(!r2.printPath.test(pathname)||!Number.isSafeInteger(size)||size<10000||size>150000000)throw Error("Invalid PNG size")
 if(r2.enabled()){
  // Content-addressed names are used only for new Studio production PNGs.
  // The trusted owner hashes the exact file; never overwrite an existing object.
  if(/^field\/[a-f0-9]{64}\.png$/.test(pathname)){
   const existing=await r2.object("HEAD",pathname)
   if(existing){
    if(existing.headers.get("content-type")!=="image/png"||Number(existing.headers.get("content-length"))!==size)throw Error("Existing PNG does not match")
    return {pathname,reused:true}
   }
  }
  await r2.reserve(pathname,size)
  return {pathname,uploadUrl:r2.signed("PUT",pathname,900,{"content-length":String(size),"content-type":"image/png","if-none-match":"*"})}
 }
 const token=await generateClientTokenFromReadWriteToken({pathname,validUntil:Date.now()+900000,allowedContentTypes:["image/png"],maximumSizeInBytes:150000000,addRandomSuffix:false,allowOverwrite:false})
 return {token,pathname}
}

export async function printFileUrl(pathname,seconds=86400){
 if(!r2.printPath.test(pathname))throw Error("Invalid PNG path")
 if(r2.enabled()){
  const file=await r2.object("HEAD",pathname)
  if(file){
   const size=Number(file.headers.get("content-length"))
   if(file.headers.get("content-type")!=="image/png"||!Number.isSafeInteger(size)||size<10000||size>150000000)throw Error("Invalid PNG")
   return r2.signed("GET",pathname,seconds)
  }
 }
 // Preserve print files uploaded before R2 was connected.
 const file=await head(pathname)
 if(file.contentType!=="image/png"||file.size<1000||file.size>150000000)throw Error("Invalid PNG")
 const token=await issueSignedToken({pathname,operations:["get","head"],validUntil:Date.now()+seconds*1000})
 const {presignedUrl}=await presignUrl(token,{access:"private",operation:"get",pathname})
 return presignedUrl
}
