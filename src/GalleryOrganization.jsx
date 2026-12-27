import {useState} from "react"
import OrderPanel from "./OrderPanel.jsx"
import {inFolder} from "./data.js"
import {canonicalFolder,collectionRemovalPlan,featuredIds,featuredDescription,featuredDescriptionLimit} from "./galleryCollections.js"

export default function GalleryOrganization({gallery,request,afterSave,locked}){
 const {data,projects,destinations,refresh,error}=gallery
 const [busy,setBusy]=useState(false),[note,setNote]=useState("")
 const [selection,select]=useState(""),[moveTo,move]=useState("")
 const [draft,setDraft]=useState(null),[candidate,pick]=useState("")
 const [descriptions,setDescriptions]=useState({})
 const canSave=!busy&&!locked&&gallery.loaded&&!error
 const photoScopes=[{value:"",label:"Todas las fotos",contains:()=>true},...destinations.flatMap(d=>d.folders.map(f=>({value:"folder:"+f,label:d.name===f?d.name+" (general)":d.name+" / "+f,contains:p=>inFolder(p,f)})))]
 async function saveOrder(ids,revision){
  setBusy(true)
  try{await request({action:"galleryOrder",ids,revision});const updated=await refresh();afterSave(updated,revision)}finally{setBusy(false)}
 }
 const entries=destinations.flatMap(d=>[{name:d.name,kind:"destination",label:d.name+" (destino y subcolecciones)"},...d.folders.filter(f=>f!==d.name).map(f=>({name:f,kind:"folder",label:d.name+" / "+f}))])
 const entry=entries.find(e=>e.kind+":"+e.name===selection)
 let plan=null,problem=""
 if(entry)try{plan=collectionRemovalPlan(data,projects,entry.name,entry.kind)}catch(e){problem=e.message}
 const ids=draft??featuredIds(data),choices=projects.filter(p=>!ids.includes(p.id))
 async function save(change,success){
  setBusy(true);setNote("Guardando en la galería…")
  try{
   await request({...change,revision:data.revision})
   const updated=await refresh();afterSave(updated,data.revision);setNote(success);return true
  }catch(e){setNote(e.message+". Actualiza la galería si otra pestaña ha hecho cambios.");return false}finally{setBusy(false)}
 }
 async function remove(){
  if(!entry||!plan||plan.affected.length&&!moveTo)return
  const text=plan.affected.length?` Se moverán ${plan.affected.length} fotografías a ${moveTo}.`:" No contiene fotografías que haya que mover."
  if(!confirm(`¿Eliminar ${entry.name} de la galería${entry.kind==="destination"?" y del mapa":""}?${text} No se borrarán JPGs, productos ni descargas.`))return
  if(await save({action:"galleryRemoveCollection",name:entry.name,kind:entry.kind,moveTo},"Colección eliminada. Las fotografías originales y sus ventas se conservan.")){select("");move("")}
 }
 const swap=(i,delta)=>{const copy=[...ids];[copy[i],copy[i+delta]]=[copy[i+delta],copy[i]];setDraft(copy)}
 return <fieldset disabled={busy} className="galleryOrganization" style={{display:"grid",gap:10,minWidth:0,border:0,padding:0}}>
  <details><summary>Ordenar fotos de la galería</summary>
   <OrderPanel items={projects.map(p=>({...p,subtitle:p.location}))} order={data.photoOrder} revision={data.revision} scopes={photoScopes} disabled={!canSave} onSave={saveOrder} saveLabel="Publicar orden de las fotos"/>
  </details>
  <details><summary>Organizar y eliminar destinos o colecciones</summary>
   <div style={{display:"grid",gap:10,paddingTop:10}}>
    <p>Eliminar una colección quita su nombre de Works y, si es un destino, también su pin del mapa. Las fotos y los JPG privados no se borran.</p>
    {!gallery.loaded&&<p role="status">{error?"No se pudo consultar la galería.":"Cargando colecciones…"} <button type="button" onClick={()=>refresh().catch(()=>{})}>Actualizar colecciones</button></p>}
    <label>Destino o colección<select value={selection} onChange={e=>{select(e.target.value);move("");setNote("")}}><option value="">Selecciona…</option>{entries.map(e=><option key={e.kind+":"+e.name} value={e.kind+":"+e.name}>{e.label}</option>)}</select></label>
    {problem&&<p role="alert">{problem}</p>}
    {plan&&<><p>{plan.affected.length?`${plan.affected.length} fotografías deberán moverse a otra colección.`:"No hay fotografías que mover."}</p>
     {!!plan.affected.length&&<label>Mover las fotografías a<select value={moveTo} onChange={e=>move(e.target.value)}><option value="">Elige su nueva colección…</option>{plan.remaining.map(d=><optgroup key={d.name} label={d.name}>{d.folders.map(f=><option key={f} value={canonicalFolder(f)}>{f===d.name?"General – "+f:f}</option>)}</optgroup>)}</select></label>}
     <button type="button" disabled={!canSave||!!plan.affected.length&&!moveTo} onClick={remove}>Eliminar {entry.name}</button></>}
   </div>
  </details>
  <details><summary>Featured · editar fotografías de portada ({ids.length})</summary>
   <div style={{display:"grid",gap:10,paddingTop:10}}>
    <p>Las fotos aparecen en el mismo orden que aquí, tanto en el inicio como en Works → Featured. Puedes añadir cualquier foto de la galería.</p>
    {ids.map((id,i)=>{const p=projects.find(p=>p.id===id),value=descriptions[id]??featuredDescription(data,p).slice(0,featuredDescriptionLimit);return p&&<div key={id} className="featuredEditCard"><div className="featuredEditRow"><img src={p.image} alt="" loading="lazy"/><span>{p.title}<br/><small>{p.location}</small></span><div className="featuredEditActions"><button type="button" aria-label={"Subir "+p.title} disabled={i===0} onClick={()=>swap(i,-1)}>↑</button><button type="button" aria-label={"Bajar "+p.title} disabled={i===ids.length-1} onClick={()=>swap(i,1)}>↓</button><button type="button" aria-label={"Quitar "+p.title} onClick={()=>setDraft(ids.filter(n=>n!==id))}>×</button></div></div><label>Descripción breve · solo en Featured<textarea rows={2} maxLength={featuredDescriptionLimit} value={value} onChange={e=>setDescriptions(prev=>({...prev,[id]:e.target.value}))}/><small>{value.length}/{featuredDescriptionLimit} caracteres</small></label></div>})}
    <label>Añadir fotografía<select value={candidate} onChange={e=>pick(e.target.value)}><option value="">Selecciona una foto…</option>{choices.map(p=><option key={p.id} value={p.id}>{p.title} · {p.location}</option>)}</select></label>
    <button type="button" disabled={!choices.some(p=>String(p.id)===candidate)} onClick={()=>{setDraft([...ids,+candidate]);pick("")}}>Añadir a Featured</button>
    <button type="button" disabled={!canSave||draft===null&&!Object.keys(descriptions).length} onClick={async()=>{const texts=Object.fromEntries(ids.map(id=>[id,(descriptions[id]??featuredDescription(data,projects.find(p=>p.id===id))).slice(0,featuredDescriptionLimit)]));if(await save({action:"galleryFeatured",ids,descriptions:texts},"Featured publicado correctamente.")){setDraft(null);setDescriptions({})}}}>Guardar Featured</button>
    {(draft!==null||Object.keys(descriptions).length>0)&&<button type="button" onClick={()=>{setDraft(null);setDescriptions({})}}>Descartar cambios de Featured</button>}
   </div>
  </details>
  <p role="status">{note}</p>
 </fieldset>
}
