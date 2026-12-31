import {destinationName} from './destinationNames.js'
import {useState,useRef,useEffect} from "react"
import {jpegInfo} from "./jpeg.js"
import {uploadPrivate,verifiedDownload} from "./privateFiles.js"
import {galleryPrice} from "./galleryData.js"
import {canonicalFolder,validCoordinates,galleryDestinations} from "./galleryCollections.js"
import GalleryOrganization from "./GalleryOrganization.jsx"
import {land} from "./earth.js"
const initial={title:"",location:"Serengeti",story:"",date:"",camera:"",lens:"",settings:{aperture:"",shutter:"",iso:""}}
const fromPhoto=p=>({...initial,...Object.fromEntries(["title","location","story","date","camera","lens"].map(k=>[k,p?.[k]||initial[k]])),settings:{...initial.settings,...p?.settings}})
async function inspect(file){
 if(!/\.jpe?g$/i.test(file.name)&&file.type!=="image/jpeg"||file.size<10000||file.size>100000000)throw Error("Elige un JPG original de hasta 100 MB.")
 const info=jpegInfo(new Uint8Array(await file.slice(0,1048576).arrayBuffer()))
 if(Math.max(info.width,info.height)<2400)throw Error("Elige el JPG original (minimo 2400 px).")
 let img
 try{img=await createImageBitmap(file)}catch{
  const url=URL.createObjectURL(file)
  try{img=new Image();img.src=url;await img.decode()}finally{URL.revokeObjectURL(url)}
 }
 const canvas=document.createElement("canvas")
 const k=Math.min(1,1400/Math.max(img.width,img.height))
 canvas.width=Math.round(img.width*k);canvas.height=Math.round(img.height*k)
 canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);img.close?.()
 let preview
 for(const q of [.81,.72,.6]){
  preview=canvas.toDataURL("image/jpeg",q)
  if(preview.length<1300000)break
 }
 const result={info,preview,width:canvas.width,height:canvas.height};canvas.width=1
 if(preview.length>1300000)throw Error("No se pudo crear la copia web.")
 return result
}
function DestinationFields({name,lat,lon,setLat,setLon}){
 const valid=lat!==""&&lon!==""&&validCoordinates(+lat,+lon)
 return <>
 <p>Marca el lugar en el mapa o introduce las coordenadas exactas. No se publica tu ubicacion personal.</p>
 <svg role="img" aria-label="Mapa del mundo, pulsa para situar el destino" viewBox="0 0 360 180" style={{width:"100%",background:"#e1edf0",borderRadius:10,cursor:"crosshair",display:"block"}} onClick={e=>{const b=e.currentTarget.getBoundingClientRect();setLon(((e.clientX-b.left)/b.width*360-180).toFixed(4));setLat((90-(e.clientY-b.top)/b.height*180).toFixed(4))}}>
  {land.map((poly,i)=><polygon key={i} points={poly.map(([x,y])=>[x+180,90-y].join(",")).join(" ")} fill="#a5bba2" stroke="#899f84" strokeWidth=".35"/>)}
  {valid&&<><circle cx={+lon+180} cy={90-lat} r="4" fill="#d77d45" stroke="white" strokeWidth="1.5"/><circle cx={+lon+180} cy={90-lat} r="1" fill="white"/></>}
 </svg>
 <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
 <label>Latitud<input type="number" step="any" min="-90" max="90" value={lat} onChange={e=>setLat(e.target.value)}/></label>
 <label>Longitud<input type="number" step="any" min="-180" max="180" value={lon} onChange={e=>setLon(e.target.value)}/></label></div>
 {name.trim()&&<a href={"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(name.trim())} target="_blank" rel="noreferrer">Buscar {name.trim()} en Google Maps (copia las coordenadas)</a>}
 </>
}
const validPrice=n=>n!==""&&Number.isFinite(+n)&&+n>=1&&+n<=1000
export default function GalleryEditor({request,gallery,onLoadOriginal}){
 const {data,projects,destinations,refresh,error}=gallery
 const [mode,setMode]=useState("new"),[editId,pick]=useState(1)
 const [file,setFile]=useState(null),[processed,setProcessed]=useState(null),[meta,setMeta]=useState(initial),[price,setPrice]=useState("9.95"),[active,setActive]=useState(false),[busy,lock]=useState(false),[note,setNote]=useState("")
 const [parent,setParent]=useState("Tanzania"),[folder,setFolder]=useState(""),[query,setQuery]=useState("")
 const [destinationMode,setDestinationMode]=useState("new"),[place,setPlace]=useState(""),[lat,setLat]=useState(""),[lon,setLon]=useState("")
 const [reuseVersion,setReuse]=useState(null),[approved,approve]=useState(false),[progress,setProgress]=useState(null),[savedId,setSavedId]=useState(null)
 const pending=useRef(null),baseline=useRef(data.revision)
 const editing=mode==="edit", selected=projects.find(p=>p.id===editId)
 const resetFile=()=>{setProcessed(null);setFile(null);pending.current=null;setReuse(null);approve(false);setProgress(null)}
 function open(next,id=editId){
  setMode(next);pick(id);resetFile();setNote("");setSavedId(null);baseline.current=data.revision
  if(next==="edit"){setMeta(fromPhoto(projects.find(p=>p.id===id)));setPrice((galleryPrice(data,id)/100).toFixed(2))}
  else{setMeta({...initial,location:meta.location});setPrice("9.95");setActive(false)}
 }
 useEffect(()=>{if(!editing)baseline.current=data.revision},[data.revision,editing])
 useEffect(()=>{if(!editing){const folders=destinations.flatMap(d=>d.folders.map(canonicalFolder));if(folders.length&&!folders.includes(canonicalFolder(meta.location)))field("location",folders[0]);if(!destinations.some(d=>d.name===parent))setParent(destinations[0]?.name||"")}},[data.revision,editing])
 const field=(k,v)=>setMeta(m=>({...m,[k]:v}))
 function applyFile(f,p,version=null){
  setFile(f);setProcessed(p);setReuse(version);approve(false);const {info}=p
  setMeta(m=>({...m,...(!editing?{title:m.title||f.name.replace(/\.jpe?g$/i,"")}:{}) ,date:info.date||m.date,camera:info.camera||m.camera,lens:info.lens||m.lens,settings:{...m.settings,...info.settings}}))
  setNote(version?"JPG privado recuperado. Comprueba la vista previa y guarda para actualizar la imagen publica.":info.hasExif?"Metadatos detectados. Revisa los campos y el JPG.":"Sin EXIF: conserva o completa los campos.")
 }
 async function choose(f){
  if(!f)return
  lock(true);setNote("Leyendo JPG y preparando copia web.");resetFile()
  try{const jpg=f.type==="image/jpeg"?f:new File([f],f.name,{type:"image/jpeg"});applyFile(jpg,await inspect(jpg))}
  catch(e){setNote(e.message)}finally{lock(false)}
 }
 async function loadStored(){
  lock(true);resetFile();setNote("Recuperando original privado desde R2, sin cobrar ni modificarlo.")
  try{
   const receipt=await request({action:"originalVerifyDelivery",id:editId}),blob=await verifiedDownload(receipt)
   if(!receipt.version)throw Error("El servidor no confirmo la version.")
   const f=new File([blob],selected.title+".jpg",{type:"image/jpeg"})
   applyFile(f,await inspect(f),receipt.version)
  }catch(e){setNote("No se pudo cargar el original: "+e.message)}finally{lock(false)}
 }
 async function save(){
  if(!meta.title.trim()||!validPrice(price)||(!editing&&(!file||!processed))||(file&&!approved))return
  lock(true);setSavedId(null)
  try{
   setNote("Comprobando el catalogo antes de guardar.")
   const fresh=await refresh()
   if(editing&&fresh.revision!==baseline.current)throw Error("El catalogo cambio. Vuelve a seleccionar la fotografia para cargar su ultima version.")
   if(file&&!reuseVersion){
    if(!pending.current){
     setNote("Reservando espacio privado en R2.")
     pending.current=await request({action:editing?"galleryReplacePrepare":"galleryPrepare",...(editing?{id:editId}:{}),size:file.size})
    }
    const token=pending.current
    const status=()=>request({action:"galleryUploadStatus",id:token.id,version:token.version,size:file.size})
    let check=await status()
    if(!check.stored){
     setNote("Subiendo JPG original sin modificar.");setProgress(0)
     let uploadError
     try{await uploadPrivate(check,file,"image/jpeg",setProgress)}catch(e){uploadError=e}
     check=await status()
     if(!check.stored)throw uploadError||Error("R2 no confirmo el JPG. Pulsa guardar de nuevo.")
    }
    setProgress(100)
   }
   setNote("Original confirmado. Guardando la copia web y el catalogo.")
   const token=pending.current,id=editing?editId:token.id
   if(editing||!fresh.photos.some(p=>p.id===id))await request({action:editing?"galleryEdit":"galleryPublish",id,price:Math.round(+price*100),...(!editing?{active}:{}),metadata:meta,...(token?{version:token.version}:{}),...(reuseVersion?{reuseVersion}:{}),...(processed?{preview:processed.preview.split(",")[1]}:{}),revision:fresh.revision})
   const updated=await refresh(),saved=updated.photos.find(p=>p.id===id)
   if(!saved||saved.title!==meta.title.trim()||saved.location!==canonicalFolder(meta.location))throw Error("El servidor aun no muestra el cambio. Comprueba el catalogo antes de reintentar.")
   baseline.current=updated.revision;resetFile();setSavedId(id);setMode("edit");pick(id);setMeta(fromPhoto(saved))
   if(processed){
    const r=await fetch(saved.image,{cache:"no-store",signal:AbortSignal.timeout(15000)})
    if(!r.ok||r.headers.get("content-type")?.split(";")[0]!=="image/jpeg"){setNote("Catalogo guardado, pero no se pudo comprobar la imagen publica. Abre la foto para verificarla.");return}
    const web=jpegInfo(new Uint8Array(await r.arrayBuffer()))
    if(Math.max(web.width,web.height)>1400){setNote("Catalogo guardado, pero la vista web no pudo verificarse.");return}
   }
   setNote(editing?"Cambios guardados y verificados.":"Fotografia publicada y verificada. "+(active?"Descarga activada.":"Venta en pausa."))
  }catch(e){setNote(e.message+" Conserva esta pestana y vuelve a pulsar Guardar si no se ha publicado.")}finally{lock(false)}
 }
 async function createFolder(){
  if(!folder.trim())return
  lock(true);setNote("Creando coleccion.")
  try{
   const fresh=await refresh()
   if(editing&&fresh.revision!==baseline.current)throw Error("El catalogo cambio. Vuelve a seleccionar la fotografia.")
   const result=await request({action:"galleryCollection",parent,name:folder,revision:fresh.revision})
   const updated=await refresh();baseline.current=updated.revision
   const created=result.collections?.at(-1)?.name
   if(created)field("location",created)
   setFolder("");setNote("Coleccion creada. Guarda la fotografia para moverla alli.")
  }catch(e){setNote(e.message)}finally{lock(false)}
 }
 async function saveDestination(){
  if(!place.trim()||lat===""||lon===""||!validCoordinates(+lat,+lon))return
  lock(true);setNote("Guardando destino y posicion en el mapa.")
  try{
   const fresh=await refresh()
   if(editing&&fresh.revision!==baseline.current)throw Error("El catalogo cambio. Vuelve a seleccionar la fotografia.")
   const result=await request({action:destinationMode==="new"?"galleryDestination":"galleryMovePin",name:place,lat:+lat,lon:+lon,revision:fresh.revision})
   const updated=await refresh();baseline.current=updated.revision
   const name=destinationMode==="new"?result.places.at(-1).name:place
   field("location",name);setParent(name);setPlace("");setLat("");setLon("");setDestinationMode("new")
   setNote("Destino guardado. Ya aparece en Works y en el mapa. Puedes publicar fotos directamente o crear subcolecciones.")
  }catch(e){setNote(e.message)}finally{lock(false)}
 }
 const visibleProjects=projects.filter(p=>(p.title+" "+p.location).toLowerCase().includes(query.toLowerCase())||p.id===editId)
 function afterOrganization(updated,previousRevision){
  if(!editing||baseline.current===previousRevision)baseline.current=updated.revision
  else setNote("Organización guardada. Recarga la fotografía antes de guardar sus cambios.")
  const destinations=galleryDestinations(updated),folders=destinations.flatMap(d=>d.folders.map(canonicalFolder))
  if(!folders.includes(canonicalFolder(meta.location)))field("location",updated.photos.find(p=>p.id===editId)?.location||folders[0])
  if(!destinations.some(d=>d.name===parent))setParent(destinations[0]?.name||"")
 }
 return <details><summary style={{cursor:"pointer",padding:"12px 0"}}>Gestionar galeria - publicar, organizar y editar fotos</summary>
 <p>Sube un JPG original: Studio conserva la resolucion completa en R2 privado y genera una copia publica de hasta 1400 px, sin EXIF ni GPS.</p>
 {error&&<p role="alert">{error} <button type="button" disabled={busy} onClick={()=>refresh().catch(()=>{})}>Actualizar galeria</button></p>}
 <button type="button" disabled={busy} onClick={async()=>{lock(true);setNote("Comprobando lectura y guardado sin modificar fotografias.");try{const result=await request({action:"galleryCheck"});await refresh();setNote("Almacenamiento verificado: lectura y guardado correctos. "+result.photos+" cambios de fotos y "+result.places+" destinos nuevos guardados.")}catch(e){setNote("No se pudo verificar el guardado: "+e.message)}finally{lock(false)}}}>Comprobar conexion de la galeria</button>
 <GalleryOrganization gallery={gallery} request={request} afterSave={afterOrganization} locked={busy}/>
 <fieldset disabled={busy} style={{display:"grid",gap:12,border:0,padding:0,minWidth:0}}>
 <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" aria-pressed={!editing} onClick={()=>open("new")}>Nueva fotografia</button><button type="button" aria-pressed={editing} onClick={()=>open("edit")}>Editar existente</button></div>
 <details><summary>Crear o situar un destino en el mapa</summary><div style={{display:"grid",gap:8,paddingTop:10}}>
 <label>Accion<select value={destinationMode} onChange={e=>{setDestinationMode(e.target.value);setPlace("");setLat("");setLon("")}}><option value="new">Nuevo destino</option>{data.places?.length>0&&<option value="move">Cambiar pin de un destino creado</option>}</select></label>
 {destinationMode==="new"?<label>Nombre del destino<input maxLength={60} value={place} onChange={e=>setPlace(e.target.value)} placeholder="Ej. Costa Rica, Noruega"/></label>:<label>Destino<select value={place} onChange={e=>{const d=data.places.find(p=>p.name===e.target.value);setPlace(d?.name||"");setLat(d?String(d.lat):"");setLon(d?String(d.lon):"")}}><option value="">Selecciona un destino</option>{data.places.map(d=><option key={d.name} value={d.name}>{destinationName(d.name)}</option>)}</select></label>}
 <DestinationFields {...{name:place,lat,lon,setLat,setLon}}/><button type="button" disabled={!place.trim()||lat===""||lon===""||!validCoordinates(+lat,+lon)||!!error} onClick={saveDestination}>{destinationMode==="new"?"Crear destino":"Guardar posicion"}</button></div></details>
 {editing&&<><label>Buscar fotografia<input value={query} placeholder="Titulo o coleccion" onChange={e=>setQuery(e.target.value)}/></label>
 <label>Fotografia<select value={editId} onChange={e=>open("edit",+e.target.value)}>{visibleProjects.map(p=><option key={p.id} value={p.id}>{p.title} · {p.location}</option>)}</select></label>
 <button type="button" onClick={()=>open("edit",editId)}>Recargar datos guardados</button><button type="button" onClick={loadStored}>Recuperar JPG de R2 para actualizar vista web</button></>}
 <label>{editing?"Reemplazar JPG original (opcional)":"JPG original"}<input type="file" accept="image/jpeg,.jpg,.jpeg" onChange={e=>{choose(e.target.files[0]);e.target.value=""}}/></label>
 {(processed||editing&&selected)&&<img src={processed?.preview||selected.image} alt={processed?"Nueva vista web":"Vista actual"} style={{width:"100%",maxHeight:230,objectFit:"contain"}}/>}
 {processed&&<><small>Original: {processed.info.width} × {processed.info.height} px · {(processed.info.width*processed.info.height/1e6).toFixed(1)} MP · {(file.size/1e6).toFixed(1)} MB<br/>Web: {processed.width} × {processed.height} px</small><button type="button" onClick={resetFile}>Quitar archivo seleccionado</button></>}
 <label>Titulo<input value={meta.title} maxLength={120} onChange={e=>field("title",e.target.value)}/></label>
 <label>Coleccion<select value={canonicalFolder(meta.location)} onChange={e=>field("location",e.target.value)}>{destinations.map(d=><optgroup key={d.name} label={d.name}>{d.folders.map(f=><option key={f} value={canonicalFolder(f)}>{f===d.name?"General - "+f:f}</option>)}</optgroup>)}</select></label>
 <details><summary>Crear nueva subcoleccion</summary><div style={{display:"grid",gap:8,paddingTop:10}}>
 <label>Dentro de<select value={parent} onChange={e=>setParent(e.target.value)}>{destinations.map(d=><option key={d.name}>{d.name}</option>)}</select></label>
 <label>Nombre<input maxLength={60} value={folder} onChange={e=>setFolder(e.target.value)} placeholder="Nombre de la nueva coleccion"/></label>
 <button type="button" disabled={!folder.trim()||!!error} onClick={createFolder}>Crear subcoleccion</button></div></details>
 <label>Descripcion<textarea value={meta.story} maxLength={2000} onChange={e=>field("story",e.target.value)}/></label>
 {["date","camera","lens"].map((k,i)=><label key={k}>{["Fecha","Camara","Objetivo"][i]}<input value={meta[k]} maxLength={120} onChange={e=>field(k,e.target.value)}/></label>)}
 {["aperture","shutter","iso"].map((k,i)=><label key={k}>{["Apertura","Obturacion","ISO"][i]}<input value={meta.settings[k]} maxLength={30} onChange={e=>field("settings",{...meta.settings,[k]:e.target.value})}/></label>)}
 <label>Precio de descarga (€)<input type="number" min="1" max="1000" step=".01" value={price} onChange={e=>setPrice(e.target.value)}/></label>
 {!editing&&<label style={{display:"flex",alignItems:"center"}}><input type="checkbox" style={{width:"auto"}} checked={active} onChange={e=>{setActive(e.target.checked);approve(false)}}/> Activar venta digital al publicar</label>}
 {file&&<label style={{display:"flex",alignItems:"center",gap:8}}><input type="checkbox" style={{width:"auto"}} checked={approved} onChange={e=>approve(e.target.checked)}/>{reuseVersion?"Confirmo que esta es la nueva imagen publica.":editing?"Confirmo sustituir la foto publica y el JPG de descarga. He revisado derechos y metadatos.":active?"Confirmo publicar y vender el JPG original. He revisado derechos y metadatos.":"Confirmo publicar la copia web con el original privado."}</label>}
 {progress!==null&&<progress value={progress} max="100" aria-label="Progreso de subida" style={{width:"100%"}}/>}
 <button type="button" disabled={!meta.title.trim()||!validPrice(price)||(!editing&&!processed)||(!!file&&!approved)} onClick={save}>{editing?"Guardar cambios":"Publicar en la galeria"}</button>
 {file&&<button type="button" onClick={()=>onLoadOriginal(file,{title:meta.title,location:meta.location})}>Usar este original en el diseno</button>}
 <p role="status">{note}</p>{savedId&&<a href={"/#photo="+savedId} target="_blank" rel="noreferrer">Ver fotografia publicada</a>}</fieldset></details>
}
