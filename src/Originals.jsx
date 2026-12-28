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
 const [usage,meter]=useState(null),[checkingUsage,setCheckingUsage]=useState(false)
 async function refreshUsage(){setCheckingUsage(true);try{meter(await request({action:"originalUsage"}))}catch{meter(null)}finally{setCheckingUsage(false)}}
 useEffect(()=>{if(!busy)refreshUsage()},[busy])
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
  if(load&&!confirm("¿Cargar esta fotografía en el diseño actual? Sustituye la imagen y el título del diseño abierto, pero no publica ni cambia la galería."))return
  lock(true);status("Verificando la descarga desde R2, sin pago.")
  try{
   const blob=await verifiedDownload(await request({action:"originalVerifyDelivery",id}))
   if(load)onLoadOriginal(new File([blob],photo.title+".jpg",{type:"image/jpeg"}),photo)
   else{const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=photo.title.replace(/[<>:"/\\|?*]/g,"_")+"-original.jpg";a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)}
   status((load?"Original cargado en el diseño: ":"JPG verificado; descarga de prueba iniciada: ")+photo.title+" · "+(blob.size/1e6).toFixed(2)+" MB. No se ha cobrado nada ni se ha creado un pedido.")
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
 <p>Para subir o sustituir fotos usa Gestionar galería. Aquí puedes verificar lo que recibe un comprador, recuperar el original para diseñar productos y controlar su venta digital.</p>
 {usage&&<div><label>Almacenamiento total de Cloudflare R2 · {(usage.used/1e9).toFixed(2)} GB de 9 GB
 <progress style={{width:"100%"}} value={Math.min(usage.limit,usage.used+usage.reserved)} max={usage.limit}/></label>
 <small>{Math.floor(usage.remaining/1e6)} MB disponibles · {Math.ceil(usage.reserved/1e6)} MB de subidas pendientes</small>
 {usage.breakdown&&<><table><thead><tr><th>Qué ocupa espacio</th><th>Archivos</th><th>Tamaño</th></tr></thead><tbody>{[['originals','Fotografías originales'],['production','PNG para fabricación'],['previews','Vistas web y mockups'],['orders','Archivos de pedidos'],['other','Otros archivos y datos']].map(([key,label])=>{const group=usage.breakdown[key];return group&&<tr key={key}><th>{label}</th><td>{group.count}</td><td>{group.bytes>=1e9?(group.bytes/1e9).toFixed(2)+' GB':(group.bytes/1e6).toFixed(2)+' MB'}</td></tr>})}</tbody></table><small>Crear productos también ocupa espacio: los PNG de impresión se guardan por separado. Los archivos idénticos nuevos se reutilizan; los anteriores se conservan para no afectar a productos ni pedidos.</small></>}
 {usage.remaining<10000&&<p role="alert">Subidas bloqueadas por el límite de almacenamiento.</p>}</div>}
 <button type="button" disabled={checkingUsage||busy} onClick={refreshUsage}>{checkingUsage?"Consultando almacenamiento…":"Actualizar almacenamiento"}</button>
 <fieldset disabled={busy} style={{display:"grid",gap:12,border:0,padding:0,minWidth:0}}>
 <label>1. Selecciona la fotografía<select aria-label="Fotografía de la galería" value={id} onChange={e=>{pick(+e.target.value);status("")}}>{projects.map(p=><option key={p.id} value={p.id}>{matches[p.id]?"✓ ":""}{p.title} · {p.location}</option>)}</select></label>
 <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6}}><img style={{width:"100%"}} src={photo.image} alt="Portfolio"/>{file&&<Preview file={file}/>}</div>
 <small>{states[id]?states[id].stored?"Original guardado en R2":states[id].legacyUnavailable?"Vercel no disponible":"Original no confirmado en R2":"Consultando original…"} · {states[id]?.active?"En venta por "+price(id):states[id]?.available?"En pausa":"Sin venta activa"}{file?" · Candidato: "+file.name:""}</small>
 <strong>2. Prueba o utiliza el original</strong>
 <button type="button" disabled={!states[id]?.stored} onClick={()=>testDownload()}>Descargar JPG de prueba · gratis</button>
 <p>Descarga el mismo JPG completo que recibiría un comprador, con su calidad y metadatos. Comprueba su integridad sin pasar por Stripe, sin cobrar y sin crear un pedido. Solo tú puedes hacerlo desde Studio.</p>
 {onLoadOriginal&&<><button type="button" disabled={!states[id]?.stored} onClick={()=>testDownload(true)}>Cargar original para diseñar un producto</button><p>Recupera el JPG de alta resolución de Cloudflare R2 y lo inserta en el editor de diseños de Studio. Así puedes crear una impresión, bolsa o funda con la máxima calidad sin buscar el archivo en tu ordenador. No se publica nada automáticamente.</p></>}
 <p role="status">{msg}</p>
 {!states[id]?.stored&&!states[id]?.managed&&<><label>Elegir JPG manualmente<input type="file" accept="image/jpeg" onChange={e=>{const f=e.target.files[0];if(f)save({...matches,[id]:{file:f}});e.target.value=""}}/></label>
 <button disabled={!file} onClick={()=>{if(confirm("¿Vender "+file.name+" como "+photo.title+" por "+price(id)+"?"))publish(true,true)}}>Subir y activar descarga</button></>}
 {states[id]?.stored&&<small>Para cambiar la foto y el archivo de descarga juntos, usa el editor de galería.</small>}
 {states[id]?.available&&!states[id]?.legacyUnavailable&&<button onClick={()=>publish(!states[id].active,false)}>{states[id].active?"Pausar descarga":"Reactivar descarga"}</button>}
 <details><summary>Herramientas avanzadas · recuperación y ventas masivas</summary>
 <p>Estas herramientas son excepcionales. Si los originales ya están en R2 y las ventas funcionan, no necesitas usarlas. Las fotos nuevas se publican desde Gestionar galería.</p>
 {states[id]?.r2&&<><strong>Recuperar originales antiguos</strong><button type="button" onClick={migrate}>Copiar originales antiguos de Vercel a R2</button><p>Solo si todavía hay originales privados en Vercel: los copia y verifica en R2. No borra Vercel ni duplica los ya recuperados.</p><button type="button" onClick={linkNamed}>Vincular Porfolio Originals desde R2</button><p>Para los 49 JPG antiguos que ya subiste a Porfolio Originals: comprueba que coincidan y guarda su referencia sin copiar de nuevo. No es para fotos nuevas.</p><strong>Ventas de todas las fotos</strong><button type="button" onClick={()=>setAll(true)}>Activar todas las descargas</button><p>Habilita la venta de todas las fotos con originales verificados a sus precios configurados. No realiza una compra ni cobra.</p><button type="button" onClick={()=>setAll(false)}>Pausar todas las descargas</button><p>Impide nuevas compras digitales temporalmente. Los compradores anteriores conservan sus descargas.</p></>}
 <strong>Buscar originales que falten en tu ordenador</strong>
 <label>Comparar una carpeta de fotos<input type="file" multiple webkitdirectory="" onChange={e=>{scan([...e.target.files]);e.target.value=""}}/></label>
 <p>Elige una carpeta (por ejemplo Camera). Compara las imágenes con la galería en tu dispositivo para localizar posibles originales. No los sube ni cambia la venta.</p>
 <label>JPG numerados para recuperación masiva<input type="file" multiple accept="image/jpeg" onChange={e=>prepare([...e.target.files])}/></label>
 <p>Solo si te faltan originales antiguos: nombra cada archivo con su identificador, por ejemplo 1.jpg para Elephants. Verifica las coincidencias, omite los ya guardados y activa los que falten.</p>
 <button disabled={!batchFiles.length} onClick={()=>{if(confirm("¿Subir y activar los JPG numerados que falten? Se habilitará su venta a los precios guardados. Comprueba derechos y metadatos."))batch(batchFiles)}}>Verificar y activar {batchFiles.length} originales</button></details>
 </fieldset></details>
}
