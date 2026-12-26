import {useState,useRef,useEffect} from "react"
import {jpegInfo} from "./jpeg.js"
import {uploadPrivate} from "./privateFiles.js"
import {galleryPrice} from "./galleryData.js"
import {canonicalFolder} from "./galleryCollections.js"

const initial={title:"",location:"Serengeti",story:"",date:"",camera:"",lens:"",settings:{aperture:"",shutter:"",iso:""}}
const fromPhoto=p=>({...initial,...Object.fromEntries(["title","location","story","date","camera","lens"].map(k=>[k,p?.[k]||initial[k]])),settings:{...initial.settings,...p?.settings}})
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
 for(const q of [.81,.72,.6]){
  preview=canvas.toDataURL("image/jpeg",q)
  if(preview.length<1300000)break
 }
 const result={info,preview,width:canvas.width,height:canvas.height};canvas.width=1
 if(preview.length>1300000)throw Error("No se pudo crear la copia web.")
 return result
}
const validPrice=n=>n!==""&&Number.isFinite(+n)&&+n>=1&&+n<=1000
export default function GalleryEditor({request,gallery,onLoadOriginal}){
 const {data,projects,destinations,refresh,error}=gallery
 const [mode,setMode]=useState("new"),[editId,pick]=useState(1)
 const [file,setFile]=useState(null),[processed,setProcessed]=useState(null),[meta,setMeta]=useState(initial),[price,setPrice]=useState("9.95"),[active,setActive]=useState(false),[busy,lock]=useState(false),[note,setNote]=useState("")
 const [parent,setParent]=useState("Tanzania"),[folder,setFolder]=useState(""),[query,setQuery]=useState("")
 const pending=useRef(null),baseline=useRef(data.revision)
 const editing=mode==="edit", selected=projects.find(p=>p.id===editId)
 const resetFile=()=>{setProcessed(null);setFile(null);pending.current=null}
 function open(next,id=editId){
  setMode(next);pick(id);resetFile();setNote("");baseline.current=data.revision
  if(next==="edit"){setMeta(fromPhoto(projects.find(p=>p.id===id)));setPrice((galleryPrice(data,id)/100).toFixed(2))}
  else{setMeta({...initial,location:meta.location});setPrice("9.95");setActive(false)}
 }
 // Keep the edit form bound to the initial revision, so unrelated edits cannot be overwritten.
 useEffect(()=>{if(!editing)baseline.current=data.revision},[data.revision,editing])
 const field=(k,v)=>setMeta(m=>({...m,[k]:v}))
 async function choose(f){
  if(!f)return
  lock(true);setNote("Leyendo JPG y preparando copia web.");resetFile()
  try{
   const p=await inspect(f);setFile(f);setProcessed(p);const {info}=p
   if(editing)setMeta(m=>({...m,date:info.date||m.date,camera:info.camera||m.camera,lens:info.lens||m.lens,settings:{...m.settings,...info.settings}}))
   else setMeta(m=>({...m,title:m.title||f.name.replace(/\.jpe?g$/i,""),date:info.date||m.date,camera:info.camera||m.camera,lens:info.lens||m.lens,settings:{...m.settings,...info.settings}}))
   setNote(info.hasExif?"Metadatos detectados. Revisa los campos y la información privada del JPG.":"Sin EXIF disponible; conserva o completa los campos que conozcas.")
  }catch(e){setNote(e.message)}finally{lock(false)}
 }
 async function save(){
  if(!meta.title.trim()||!validPrice(price)||(!editing&&(!file||!processed)))return
  if(file&&!confirm(editing?"¿Reemplazar la imagen web y el JPG original de descarga? Se conserva el precio configurado, el estado de venta y el acceso a compras anteriores. Revisa los derechos y metadatos del nuevo archivo.":active?"¿Publicar y activar la descarga del JPG original por "+price+" €? Se entregan sus metadatos; confirma que tienes los derechos y no contiene información privada.":"¿Publicar la copia reducida, con el JPG original privado y la venta en pausa?"))return
  lock(true)
  try{
   const fresh=await refresh()
   if(editing&&fresh.revision!==baseline.current)throw Error("El catálogo cambió. Vuelve a seleccionar la fotografía para cargar su última versión.")
   if(file&&!pending.current){
    setNote("Reservando espacio privado en R2.")
    const token=await request({action:editing?"galleryReplacePrepare":"galleryPrepare",...(editing?{id:editId}:{}),size:file.size})
    setNote("Subiendo JPG original sin modificar.")
    await uploadPrivate(token,file,"image/jpeg")
    pending.current=token
   }
   setNote("Guardando los cambios en la galería.")
   const token=pending.current
   const id=editing?editId:token.id
   if(editing||!fresh.photos.some(p=>p.id===id))await request({action:editing?"galleryEdit":"galleryPublish",id,price:Math.round(+price*100),...(!editing?{active}:{}),metadata:meta,...(token?{version:token.version,preview:processed.preview.split(",")[1]}:{}),revision:fresh.revision})
   const updated=await refresh();baseline.current=updated.revision;resetFile()
   if(!editing){setMode("edit");pick(id)}
   setNote(editing?"Cambios guardados.":"Fotografía publicada. "+(active?"Descarga activada.":"Venta en pausa."))
  }catch(e){setNote(e.message+" Conserva esta pestaña para reintentar.")}finally{lock(false)}
 }
 async function createFolder(){
  if(!folder.trim())return
  lock(true);setNote("Creando colección.")
  try{
   const fresh=await refresh()
   if(editing&&fresh.revision!==baseline.current)throw Error("El catálogo cambió. Vuelve a seleccionar la fotografía.")
   const result=await request({action:"galleryCollection",parent,name:folder,revision:fresh.revision})
   const updated=await refresh();baseline.current=updated.revision
   const created=result.collections?.at(-1)?.name
   if(created)field("location",created)
   setFolder("");setNote("Colección creada. Guarda la fotografía para moverla a esta colección.")
  }catch(e){setNote(e.message)}finally{lock(false)}
 }
 const visibleProjects=projects.filter(p=>(p.title+" "+p.location).toLowerCase().includes(query.toLowerCase())||p.id===editId)
 return <details><summary style={{cursor:"pointer",padding:"12px 0"}}>Gestionar galería · publicar, organizar y editar fotos</summary>
 <p>Sube un JPG original: Studio conserva la resolución completa en R2 privado y genera una copia pública de hasta 1400 px, sin EXIF ni GPS.</p>
 {error&&<p role="alert">{error} <button type="button" disabled={busy} onClick={()=>refresh().catch(()=>{})}>Actualizar galería</button></p>}
 <fieldset disabled={busy} style={{display:"grid",gap:12,border:0,padding:0,minWidth:0}}>
 <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" aria-pressed={!editing} onClick={()=>open("new")}>Nueva fotografía</button><button type="button" aria-pressed={editing} onClick={()=>open("edit")}>Editar existente</button></div>
 {editing&&<><label>Buscar fotografía<input value={query} placeholder="Título o colección" onChange={e=>setQuery(e.target.value)}/></label>
 <label>Fotografía<select value={editId} onChange={e=>open("edit",+e.target.value)}>{visibleProjects.map(p=><option key={p.id} value={p.id}>{p.title} · {p.location}</option>)}</select></label>
 <button type="button" onClick={()=>open("edit",editId)}>Recargar datos guardados</button></>}
 <label>{editing?"Reemplazar JPG original (opcional)":"JPG original"}<input type="file" accept="image/jpeg" onChange={e=>{choose(e.target.files[0]);e.target.value=""}}/></label>
 {(processed||editing&&selected)&&<img src={processed?.preview||selected.image} alt={processed?"Nueva vista web":"Vista actual"} style={{width:"100%",maxHeight:230,objectFit:"contain"}}/>}
 {processed&&<><small>Original: {processed.info.width} × {processed.info.height} px · {(processed.info.width*processed.info.height/1e6).toFixed(1)} MP · {(file.size/1e6).toFixed(1)} MB<br/>Web: {processed.width} × {processed.height} px</small><button type="button" onClick={resetFile}>Quitar archivo seleccionado</button></>}
 <label>Título<input value={meta.title} maxLength={120} onChange={e=>field("title",e.target.value)}/></label>
 <label>Colección<select value={canonicalFolder(meta.location)} onChange={e=>field("location",e.target.value)}>{destinations.map(d=><optgroup key={d.name} label={d.name}>{d.folders.map(f=><option key={f} value={canonicalFolder(f)}>{f}</option>)}</optgroup>)}</select></label>
 <details><summary>Crear nueva colección</summary><div style={{display:"grid",gap:8,paddingTop:10}}>
 <label>Dentro de<select value={parent} onChange={e=>setParent(e.target.value)}>{destinations.map(d=><option key={d.name}>{d.name}</option>)}</select></label>
 <label>Nombre<input maxLength={60} value={folder} onChange={e=>setFolder(e.target.value)} placeholder="Nombre de la nueva colección"/></label>
 <button type="button" disabled={!folder.trim()||!!error} onClick={createFolder}>Crear colección</button></div></details>
 <label>Descripción<textarea value={meta.story} maxLength={2000} onChange={e=>field("story",e.target.value)}/></label>
 {["date","camera","lens"].map((k,i)=><label key={k}>{["Fecha","Cámara","Objetivo"][i]}<input value={meta[k]} maxLength={120} onChange={e=>field(k,e.target.value)}/></label>)}
 {["aperture","shutter","iso"].map((k,i)=><label key={k}>{["Apertura","Obturación","ISO"][i]}<input value={meta.settings[k]} maxLength={30} onChange={e=>field("settings",{...meta.settings,[k]:e.target.value})}/></label>)}
 <label>Precio de descarga (€)<input type="number" min="1" max="1000" step=".01" value={price} onChange={e=>setPrice(e.target.value)}/></label>
 {!editing&&<label style={{display:"flex",alignItems:"center"}}><input type="checkbox" style={{width:"auto"}} checked={active} onChange={e=>setActive(e.target.checked)}/> Activar venta digital al publicar</label>}
 <button type="button" disabled={!meta.title.trim()||!validPrice(price)||!!error||(!editing&&!processed)} onClick={save}>{editing?"Guardar cambios":"Publicar en la galería"}</button>
 {file&&<button type="button" onClick={()=>onLoadOriginal(file,{title:meta.title,location:meta.location})}>Usar este original en el diseño</button>}
 <p role="status">{note}</p></fieldset></details>
}
