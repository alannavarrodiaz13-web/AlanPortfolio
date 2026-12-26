export async function uploadPrivate(data,file,contentType){
 if(data.uploadUrl){
  const response=await fetch(data.uploadUrl,{method:"PUT",body:file,headers:{"Content-Type":contentType,"If-None-Match":"*"},referrerPolicy:"no-referrer",redirect:"error"})
  if(!response.ok)throw Error("No se pudo subir el archivo a R2 ("+response.status+").")
  return
 }
 const {put}=await import("@vercel/blob/client")
 await put(data.pathname,file,{access:"private",token:data.token,contentType,multipart:file.size>4500000})
}

// Used by both the buyer and the authenticated Studio's no-payment test.
export async function verifiedDownload({url,headers,sha256,size}){
 const response=await fetch(url,{headers,referrerPolicy:"no-referrer",redirect:"error",cache:"no-store"})
 if(!response.ok)throw Error("Download unavailable ("+response.status+")")
 const blob=await response.blob()
 if(size!==undefined&&(blob.size!==size||blob.type!=="image/jpeg"))throw Error("Incorrect JPEG")
 if(sha256){
  const digest=await crypto.subtle.digest("SHA-256",await blob.arrayBuffer())
  if(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("")!==sha256)throw Error("Incorrect JPEG fingerprint")
 }
 return blob
}
