import {useState,useEffect} from "react"
import {projects} from "./data"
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
export default function Originals({request}){
 const [id,pick]=useState(1),[matches,save]=useState({}),[states,update]=useState({}),[busy,lock]=useState(false),[msg,status]=useState("")
 const photo=projects.find(p=>p.id===id),file=matches[id]?.file
 const check=async id=>{const r=await request({action:"originalStatus",id});update(s=>({...s,[id]:r}));return r}
 useEffect(()=>{check(id).catch(()=>status("No se pudo consultar el original."))},[id])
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
    const data=await request({action:"originalToken",id})
    const {put}=await import("@vercel/blob/client")
    await put(data.pathname,file,{access:"private",token:data.token,contentType:"image/jpeg",multipart:file.size>4500000})
    version=data.version
   }
   const r=await request({action:"originalSave",id,version,active})
   update(s=>({...s,[id]:r}));status(active?"Descarga activada.":"Venta digital pausada.")
  }catch(e){status(e.message)}finally{lock(false)}
 }
 return <details><summary style={{cursor:"pointer",padding:"12px 0"}}>Galería · originales y descargas</summary>
 <p>9,95 € · Uso personal. El cliente recibe el JPG que subas, incluidos sus metadatos. Revisa ubicación y derechos antes de vender.</p>
 <fieldset disabled={busy} style={{display:"grid",gap:12,border:0,padding:0,minWidth:0}}>
 <label>Comparar carpeta Camera en este dispositivo<input type="file" multiple webkitdirectory="" onChange={e=>{scan([...e.target.files]);e.target.value=""}}/></label>
 <select aria-label="Fotografía de la galería" value={id} onChange={e=>{pick(+e.target.value);status("")}}>{projects.map(p=><option key={p.id} value={p.id}>{matches[p.id]?"✓ ":""}{p.title} · {p.location}</option>)}</select>
 <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6}}><img style={{width:"100%"}} src={photo.image} alt="Portfolio"/>{file&&<Preview file={file}/>}</div>
 <small>{file?file.name:"Sin candidato seleccionado"} · {states[id]?.active?"En venta":states[id]?.available?"En pausa":"Sin venta activa"}</small>
 <label>Elegir JPG manualmente<input type="file" accept="image/jpeg" onChange={e=>{const f=e.target.files[0];if(f)save({...matches,[id]:{file:f}});e.target.value=""}}/></label>
 <button disabled={!file} onClick={()=>{if(confirm("¿Vender "+file.name+" como "+photo.title+" por 9,95 €?"))publish(true,true)}}>Subir y activar descarga</button>
 {states[id]?.available&&<button onClick={()=>publish(!states[id].active,false)}>{states[id].active?"Pausar descarga":"Reactivar descarga"}</button>}
 </fieldset><p role="status">{msg}</p></details>
}