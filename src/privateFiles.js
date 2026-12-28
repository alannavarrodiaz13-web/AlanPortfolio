export async function uploadPrivate(data,file,contentType,onProgress){
 if(data.reused===true){onProgress?.(100);return}
 if(data.uploadUrl){
  if(onProgress){
   await new Promise((resolve,reject)=>{const xhr=new XMLHttpRequest();xhr.open("PUT",data.uploadUrl);xhr.timeout=240000;xhr.setRequestHeader("Content-Type",contentType);xhr.setRequestHeader("If-None-Match","*");xhr.upload.onprogress=e=>{if(e.lengthComputable)onProgress(Math.round(e.loaded/e.total*100))};xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(Error("R2 no confirmo la subida ("+xhr.status+")."));xhr.onerror=()=>reject(Error("No se pudo conectar con R2. Comprueba la conexion o los permisos CORS."));xhr.ontimeout=()=>reject(Error("La subida tardo demasiado. Reintenta."));xhr.send(file)});return
  }
  const response=await fetch(data.uploadUrl,{method:"PUT",body:file,headers:{"Content-Type":contentType,"If-None-Match":"*"},referrerPolicy:"no-referrer",redirect:"error"})
  if(!response.ok)throw Error("No se pudo subir el archivo a R2 ("+response.status+").")
  return
 }
 const {put}=await import("@vercel/blob/client")
 await put(data.pathname,file,{access:"private",token:data.token,contentType,multipart:file.size>4500000})
}
export async function fileFingerprint(file){
 const digest=await crypto.subtle.digest("SHA-256",await file.arrayBuffer())
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("")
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
