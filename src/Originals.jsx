import {useState,useEffect} from "react"
import {projects as builtIn} from "./data"
import {galleryPrice} from "./galleryData.js"
import {uploadPrivate,verifiedDownload} from "./privateFiles.js"
const sendOriginal=(data,file)=>uploadPrivate(data,file,"image/jpeg")
async function fingerprint(source){
 const img=await createImageBitmap(source,{resizeWidth:32,resizeHeight:32,resizeQuality:"high"})
 const canvas=document.createElement("canvas")
 canvas.width=canvas.height=32
 const c=canvas.getContext("2d");c.drawImage(img,0,0);img.close()
 return c.getImageData(0,0,32,32).data
}
function error(a,b){
 let sum=0
 for(let i=0;i<a.length;i+=4)for(let k=0;k<3;k++)sum+=(a[i+k]-b[i+k])**2
 return Math.sqrt(sum/3072)
}
function Preview({file}){
 const [url,set]=useState("")
 useEffect(()=>{const u=URL.createObjectURL(file);set(u);return ()=>URL.revokeObjectURL(u)},[file])
 return url?<img style={{width:"100%"}} src={url} alt="Original"/>:null
}
export default function Originals({request,onLoadOriginal,gallery}){
 const {projects,data}=gallery; const price=(id=1)=>(galleryPrice(data,id)/100).toFixed(2).replace(".",",")+" €";
 const [id,pick]=useState(1),[matches,save]=useState({}),[states,update]=useState({}),[busy,lock]=useState(false),[msg,status]=useState("")
 const [usage,meter]=useState(null)
 useEffect(()=>{if(!busy)request({action:"originalUsage"}).then(meter).catch(()=>meter(null))},[busy])
 const photo=projects.find(p=>p.id===id),file=matches[id]?.file
 const check=async id=>{const r=await request({action:"originalStatus",id});update(s=>({...s,[id]:r}));return r}
 useEffect(()=>{check(id).catch(()=>status("No se pudo consultar el original."))},[id,data.revision])
 async function scan(files){
  lock(true)
  try{
   const refs=[]
   for(const p of projects){
    const r=await fetch(p.image)
    if(r.ok)refs.push([p.id,await fingerprint(await r.blob())])
   }
   const best={}
   const photos=files.filter(f=>/\.jpe?g$/i.test(f.name))
   for(const [i,f] of photos.entries()){
    status("Comparando en tu dispositivo · "+(i+1)+" / "+photos.length)
    try{
     const pix=await fingerprint(f)
     const [first,second]=refs.map(([id,a])=>({id,d:error(a,pix)})).sort((a,b)=>a.d-b.d)
     if(first.d<14&&first.d<second.d*.65&&(!best[first.id]||first.d<best[first.id].d))best[first.id]={file:f,d:first.d}
    }catch{continue}
   }
   save(best);status(Object.keys(best).length+" coincidencias. Revisa las fotos antes de activar la venta.")
  }catch{status("No se pudo completar la comparación.")}finally{lock(false)}
 }
 async function batch(files){
  lock(true)
  let done=0,skip=0
  const failed=[]
  for(const f of files){
   const key=Number(f.name.match(/^(\d+)\.jpg$/i)?.[1])
   const p=projects.find(p=>p.id===key)
   try{
    if(!p||f.type!=="image/jpeg"||f.size>100000000)throw Error()
    status("Verificando "+p.title+" · "+(done+skip+failed.length+1)+" / "+files.length)
    const r=await check(key)
    if(r.available){skip++;continue}
    const web=await fetch(p.image)
    if(!web.ok||error(await fingerprint(await web.blob()),await fingerprint(f))>16)throw Error()
    const img=await createImageBitmap(f)
    const ok=Math.max(img.width,img.height)>=2400
    img.close()
    if(!ok)throw Error()
    const data=await request({action:"originalToken",id:key,size:f.size})
    await sendOriginal(data,f)
    await request({action:"originalSave",id:key,version:data.version,active:true})
    if(!(await check(key)).active)throw Error()
    done++
   }catch(e){failed.push(f.name+" "+e.message.slice(0,55))}
  }
  status("Activadas "+done+" · ya guardadas "+skip+" · pendientes "+failed.length+" "+failed.join(", "))
  lock(false)
 }
 async function migrate(){
  if(!confirm("¿Copiar a R2 privado los JPG de Vercel y verificar cada copia? Se conservarán las versiones existentes y el estado de venta."))return
  lock(true)
  let copied=0,existing=0
  const failed=[]
  try{
   for(const p of builtIn){
    status("Verificando · "+p.title)
    try{
     const {state}=await request({action:"originalMigrate",id:p.id})
     if(state==="copied")copied++
     if(state==="existing")existing++
    }catch{failed.push(p.id)}
   }
   await check(id).catch(()=>{})
   status("Copiados y verificados: "+copied+" · ya en R2: "+existing+" · pendientes: "+(failed.join(", ")||"ninguno"))
  }finally{lock(false)}
 }
 async function linkNamed(){
  if(!confirm("¿Vincular las 49 fotografías de Porfolio Originals en R2? Se verificará la huella de cada JPG y se guardará una referencia privada sin duplicar la fotografía. No cambies ni borres los JPG vinculados de R2. Las ventas ya activas se conservan cuando Vercel permite consultarlas; las demás quedarán en pausa."))return
  lock(true)
  let copied=0,existing=0,paused=0
  const failed=[]
  try{
   for(const p of builtIn){
    status("Verificando originales de R2: "+p.id+" / "+projects.length+" — "+p.title)
    try{
     const r=await request({action:"originalLinkNamed",id:p.id})
     if(r.state==="copied"){copied++;if(!r.active)paused++}
     else if(r.state==="existing")existing++
     else failed.push(p.id)
    }catch(e){failed.push(p.id+": "+String(e.message||"Error").slice(0,100))}
   }
   await check(id).catch(()=>{})
   status("Vinculados y verificados: "+copied+" - ya guardados: "+existing+" - nuevas vinculaciones en pausa: "+paused+" - pendientes: "+(failed.join("; ")||"ninguno"))
  }finally{lock(false)}
 }
 async function verify(id){
  const result=await request({action:"originalVerifyDelivery",id})
  const blob=await verifiedDownload(result)
  return blob.size
 }
 async function testDownload(load=false){
  lock(true);status("Verificando la descarga desde R2, sin pago.")
  try{
   const blob=await verifiedDownload(await request({action:"originalVerifyDelivery",id}))
   if(load)onLoadOriginal(new File([blob],photo.title+".jpg",{type:"image/jpeg"}),photo)
   status("Descarga privada verificada: "+photo.title+" · "+(blob.size/1e6).toFixed(2)+" MB. No se ha cobrado nada.")
  }catch(e){status("No se pudo verificar la descarga: "+e.message)}finally{lock(false)}
 }
 async function setAll(active){
  if(!confirm(active?"¿Activar todas las descargas a sus precios configurados? Los clientes recibirán los JPG originales, incluidos metadatos. Confirma que tienes permiso para venderlos y que no incluyen información privada.":"¿Pausar todas las descargas digitales? Los pedidos ya pagados conservarán su acceso."))return
  lock(true)
  let done=0
  const failed=[]
  try{
   if(active){
    status("Comprobando la entrega de las dos modalidades de almacenamiento, sin cobro.")
    for(const id of [1,2])await verify(id)
   }
   for(const p of projects){
    status((active?"Activando ":"Pausando ")+p.title+" · "+(done+failed.length+1)+" / "+projects.length)
    try{
     const r=await request({action:"originalSetVerifiedSale",id:p.id,active})
     if(r.active!==active)throw Error("Estado no confirmado")
     update(s=>({...s,[p.id]:r}));done++
    }catch(e){failed.push(p.id+": "+String(e.message).slice(0,100))}
   }
   status((active?"Descargas activas: ":"Descargas en pausa: ")+done+" / "+projects.length+" — pendientes: "+(failed.join("; ")||"ninguna"))
  }catch(e){status("No se cambió el estado de venta: la prueba de descarga falló. "+e.message)}finally{lock(false)}
 }
 const [batchFiles,prepare]=useState([])
 async function publish(active,upload){
  lock(true)
  try{
   let version
   if(upload){
    if(file.type!=="image/jpeg"||file.size>100000000)throw Error("Elige un JPG de hasta 100 MB.")
    const img=await createImageBitmap(file)
    const ok=Math.max(img.width,img.height)>=2400
    img.close()
    if(!ok)throw Error("Parece una copia reducida. Elige un JPG de al menos 2400 px de lado largo.")
    status("Subiendo al almacén privado…")
    const data=await request({action:"originalToken",id,size:file.size})
    await sendOriginal(data,file)
    version=data.version
   }
   const r=await request({action:"originalSave",id,version,active})
   update(s=>({...s,[id]:r}));status(active?"Descarga activada.":"Venta digital pausada.")
  }catch(e){status(e.message)}finally{lock(false)}
 }
 return <details><summary style={{cursor:"pointer",padding:"12px 0"}}>Descargas digitales y almacenamiento</summary>
 <p>Aqui puedes comprobar el JPG original privado, usarlo para un producto o activar y pausar su venta. Para subir o sustituir fotografias, usa Gestionar galeria.</p>
 {usage&&<div><label>Almacenamiento de originales (Cloudflare R2) · {(usage.used/1e9).toFixed(3)} GB de 9 GB
 <progress style={{width:"100%"}} value={Math.min(usage.limit,usage.used+usage.reserved)} max={usage.limit}/></label>
 <small>{Math.floor(usage.remaining/1e6)} MB disponibles · {Math.ceil(usage.reserved/1e6)} MB de subidas pendientes</small>
 {usage.remaining<10000&&<p role="alert">Subidas bloqueadas por el límite de almacenamiento.</p>}</div>}
 <fieldset disabled={busy} style={{display:"grid",gap:12,border:0,padding:0,minWidth:0}}>
 
 {states[id]?.stored&&<><button type="button" onClick={()=>testDownload()}>Probar descarga de esta foto sin cobrar</button>{onLoadOriginal&&<button type="button" onClick={()=>testDownload(true)}>Usar original de R2 en el diseño</button>}</>}
 
 
 <select aria-label="Fotografía de la galería" value={id} onChange={e=>{pick(+e.target.value);status("")}}>{projects.map(p=><option key={p.id} value={p.id}>{matches[p.id]?"✓ ":""}{p.title} · {p.location}</option>)}</select>
 <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6}}><img style={{width:"100%"}} src={photo.image} alt="Portfolio"/>{file&&<Preview file={file}/>}</div>
 <small>{file?file.name:"Sin candidato seleccionado"} · {states[id]?.legacyUnavailable?"Vercel no disponible":states[id]?.active?"En venta":states[id]?.available?"En pausa":"Sin venta activa"}</small>
 {!states[id]?.stored&&!states[id]?.managed&&<><label>Elegir JPG manualmente<input type="file" accept="image/jpeg" onChange={e=>{const f=e.target.files[0];if(f)save({...matches,[id]:{file:f}});e.target.value=""}}/></label>
 <button disabled={!file} onClick={()=>{if(confirm("¿Vender "+file.name+" como "+photo.title+" por "+price(id)+"?"))publish(true,true)}}>Subir y activar descarga</button></>}
 {states[id]?.stored&&<small>Para cambiar la foto y el archivo de descarga juntos, usa el editor de galería.</small>}
 {states[id]?.available&&!states[id]?.legacyUnavailable&&<button onClick={()=>publish(!states[id].active,false)}>{states[id].active?"Pausar descarga":"Reactivar descarga"}</button>}
 <details><summary>Herramientas avanzadas de migracion y venta masiva</summary>
 <p>Solo para recuperar archivos antiguos de Vercel o activar/pausar todas las descargas a la vez. No necesitas usarlas para subir fotos nuevas.</p>
 {states[id]?.r2&&<><button type="button" onClick={migrate}>Copiar originales antiguos de Vercel a R2</button><button type="button" onClick={linkNamed}>Vincular Porfolio Originals desde R2</button><button type="button" onClick={()=>setAll(true)}>Activar todas las descargas</button><button type="button" onClick={()=>setAll(false)}>Pausar todas las descargas</button></>}
 <label>Comparar carpeta Camera en este dispositivo<input type="file" multiple webkitdirectory="" onChange={e=>{scan([...e.target.files]);e.target.value=""}}/></label>
 <p>Usa el número de la foto como nombre, por ejemplo 1.jpg para Elephants. Se contrasta el contenido y se omiten los originales ya guardados.</p>
 <label>JPG numerados<input type="file" multiple accept="image/jpeg" onChange={e=>prepare([...e.target.files])}/></label>
 <button disabled={!batchFiles.length} onClick={()=>batch(batchFiles)}>Activar {batchFiles.length} originales a sus precios guardados</button></details>
 </fieldset><p role="status">{msg}</p></details>
}
