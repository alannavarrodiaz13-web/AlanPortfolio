import {useState,useRef,useEffect} from "react"
import {destinations} from "./data.js"
import {jpegInfo} from "./jpeg.js"
import {uploadPrivate} from "./privateFiles.js"
import {galleryPrice} from "./galleryData.js"
const folders=destinations.flatMap(d=>d.folders)
const initial={title:"",location:"Serengeti",story:"",date:"",camera:"",lens:"",settings:{aperture:"",shutter:"",iso:""}}
async function inspect(file){
 if(file.type!=="image/jpeg"||file.size<10000||file.size>100000000)throw Error("Elige un JPG original de hasta 100 MB.")
 const info=jpegInfo(new Uint8Array(await file.slice(0,1048576).arrayBuffer()))
 if(Math.max(info.width,info.height)<2400)throw Error("Elige el JPG original (mínimo 2400 px).")
 const img=await createImageBitmap(file)
 const canvas=document.createElement("canvas")
 const k=Math.min(1,1400/Math.max(img.width,img.height))
 canvas.width=Math.round(img.width*k);canvas.height=Math.round(img.height*k)
 canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);img.close()
 let preview
 for(const q of [.83,.72,.6]){
  preview=canvas.toDataURL("image/jpeg",q)
  if(preview.length<1300000)break
 }
 const result={info,preview,width:canvas.width,height:canvas.height};canvas.width=1
 if(preview.length>1300000)throw Error("No se pudo crear la copia web.")
 return result
}
export default function GalleryEditor({request,gallery,onLoadOriginal}){
 const {data,projects,refresh,error}=gallery
 const [file,setFile]=useState(null),[processed,setProcessed]=useState(null),[meta,setMeta]=useState(initial),[price,setPrice]=useState("9.95"),[active,setActive]=useState(false),[busy,lock]=useState(false),[note,setNote]=useState("")
 const [editId,pick]=useState(1),[editPrice,setEditPrice]=useState("9.95")
 const pending=useRef(null)
 useEffect(()=>{setEditPrice((galleryPrice(data,editId)/100).toFixed(2))},[data.revision,editId])
 const field=(k,v)=>setMeta(m=>({...m,[k]:v}))
 async function choose(f){
  if(!f)return
  lock(true);setNote("Leyendo JPG y preparando copia web…");setProcessed(null);setFile(null);pending.current=null
  try{
   const p=await inspect(f);setFile(f);setProcessed(p);const {info}=p
   setMeta({...initial,title:f.name.replace(/\.jpe?g$/i,""),location:meta.location,date:info.date||"",camera:info.camera||"",lens:info.lens||"",settings:{...initial.settings,...info.settings}})
   setNote(info.hasExif?"Metadatos detectados. Revisa los campos y cualquier información privada incluida en el JPG.":"Sin EXIF disponible; rellena los campos que conozcas.")
  }catch(e){setNote(e.message)}finally{lock(false)}
 }
 async function publish(){
  if(!file||!processed||!meta.title.trim()||!Number.isFinite(+price)||+price<1||+price>1000)return
  if(!confirm(active?"¿Publicar esta fotografía y activar la descarga del JPG original por "+price+" €? Se entregan sus metadatos. Confirma los derechos y que no contiene información privada.":"¿Publicar la copia web reducida, dejando el JPG original privado y la venta en pausa?"))return
  lock(true)
  try{
   const fresh=await refresh()
   if(!pending.current){
    setNote("Reservando espacio privado en R2…")
    const token=await request({action:"galleryPrepare",size:file.size})
    setNote("Subiendo JPG original sin modificar…")
    await uploadPrivate(token,file,"image/jpeg")
    pending.current=token
   }
   setNote("Guardando la copia web y publicando…")
   const {id,version}=pending.current
   if(!fresh.photos.some(p=>p.id===id))await request({action:"galleryPublish",id,version,price:Math.round(+price*100),active,metadata:meta,preview:processed.preview.split(",")[1],revision:fresh.revision})
   await refresh();pending.current=null;setNote("Fotografía publicada. "+(active?"Descarga activada.":"Venta en pausa."));setFile(null);setProcessed(null)
  }catch(e){setNote(e.message+" · Conserva esta pestaña para reintentar.")}finally{lock(false)}
 }
 async function changePrice(){
  lock(true);setNote("Guardando precio…")
  try{
   await request({action:"galleryPrice",id:editId,price:Math.round(+editPrice*100),revision:data.revision})
   await refresh();setNote("Precio de descarga actualizado.")
  }catch(e){setNote(e.message);await refresh().catch(()=>{})}finally{lock(false)}
 }
 const valid=n=>Number.isFinite(+n)&&+n>=1&&+n<=1000
 return <details><summary style={{cursor:"pointer",padding:"12px 0"}}>Publicar fotografías nuevas y editar precios digitales</summary>
 <p>Un solo JPG original. Studio conserva el archivo completo en R2 privado y crea una copia pública de hasta 1400 px, sin EXIF ni GPS. La calidad del JPG adquirido no cambia.</p>
 {error&&<p role="alert">{error} <button type="button" disabled={busy} onClick={()=>refresh().catch(()=>{})}>Actualizar galería</button></p>}
 <fieldset disabled={busy} style={{display:"grid",gap:12,border:0,padding:0,minWidth:0}}>
 <label>JPG original<input type="file" accept="image/jpeg" onChange={e=>{choose(e.target.files[0]);e.target.value=""}}/></label>
 {processed&&<><img src={processed.preview} alt="Vista web reducida" style={{width:"100%",maxHeight:230,objectFit:"contain"}}/><small>Original: {processed.info.width} × {processed.info.height} px · {(processed.info.width*processed.info.height/1e6).toFixed(1)} MP · {(file.size/1e6).toFixed(1)} MB<br/>Web: {processed.width} × {processed.height} px</small>
 <label>Título<input value={meta.title} maxLength={120} onChange={e=>field("title",e.target.value)}/></label>
 <label>Colección<select value={meta.location} onChange={e=>field("location",e.target.value)}>{folders.map(f=><option key={f}>{f}</option>)}</select></label>
 <label>Descripción<textarea value={meta.story} maxLength={2000} onChange={e=>field("story",e.target.value)}/></label>
 {["date","camera","lens"].map((k,i)=><label key={k}>{["Fecha","Cámara","Objetivo"][i]}<input value={meta[k]} maxLength={120} onChange={e=>field(k,e.target.value)}/></label>)}
 {["aperture","shutter","iso"].map((k,i)=><label key={k}>{["Apertura","Obturación","ISO"][i]}<input value={meta.settings[k]} maxLength={30} onChange={e=>field("settings",{...meta.settings,[k]:e.target.value})}/></label>)}
 <label>Precio de descarga (€)<input type="number" min="1" max="1000" step=".01" value={price} onChange={e=>setPrice(e.target.value)}/></label>
 <label style={{display:"flex",alignItems:"center"}}><input type="checkbox" style={{width:"auto"}} checked={active} onChange={e=>setActive(e.target.checked)}/> Activar venta digital al publicar</label>
 <button disabled={!meta.title.trim()||!valid(price)||!!error} onClick={publish}>Publicar en la galería</button>
 <button onClick={()=>onLoadOriginal(file,{title:meta.title,location:meta.location})}>Usar este original en el diseño</button></>}
 <hr/><label>Fotografía · cambiar precio de descarga<select value={editId} onChange={e=>pick(+e.target.value)}>{projects.map(p=><option key={p.id} value={p.id}>{p.title} · {p.location}</option>)}</select></label>
 <label>Precio (€)<input type="number" min="1" max="1000" step=".01" value={editPrice} onChange={e=>setEditPrice(e.target.value)}/></label>
 <button disabled={!valid(editPrice)||!!error} onClick={changePrice}>Guardar precio digital</button>
 <p role="status">{note}</p></fieldset></details>
}
