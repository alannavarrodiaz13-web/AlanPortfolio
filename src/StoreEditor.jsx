import {useEffect,useState} from "react"
import {ProductCard} from "./Shop"
import {defaults,fetchShop,imageFor,labelOf,newView,variantPhoto} from "./catalog.js"
import "./editor.css"

async function photoData(file){
 const img=await createImageBitmap(file)
 const canvas=document.createElement("canvas")
 const k=Math.min(1,2000/Math.max(img.width,img.height))
 canvas.width=Math.round(img.width*k);canvas.height=Math.round(img.height*k)
 const ctx=canvas.getContext("2d")
 ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height)
 ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close()
 for(const q of [.91,.78,.62]){
  const data=canvas.toDataURL("image/jpeg",q).split(",")[1]
  if(data.length<3500000)return data
 }
 throw Error("Prueba con una imagen más pequeña.")
}
export default function StoreEditor({request,close}){
 const [data,set]=useState(null),[draft,update]=useState({}),[id,pick]=useState("")
 const [pos,select]=useState(0),[choice,choose]=useState(""),[busy,lock]=useState(false),[msg,notify]=useState("")
 const dirty=Object.keys(draft).length>0
 useEffect(()=>{fetchShop().then(set).catch(e=>notify(e.message))},[])
 useEffect(()=>{
  if(!dirty)return
  const warn=e=>{e.preventDefault();e.returnValue=""}
  window.addEventListener("beforeunload",warn)
  return ()=>window.removeEventListener("beforeunload",warn)
 },[dirty])
 function leave(){if(!dirty||confirm("¿Salir sin publicar los cambios?"))close()}
 const p=data?.items.find(i=>i.id===id)||data?.items[0]
 if(!p)return <main className="storeEdit"><button onClick={leave}>← Studio</button><p>{msg||(data?"No hay productos activos.":"Cargando productos…")}</p></main>
 const card=draft[p.id]||data.cards[p.id]||defaults(p)
 const views=card.views,view=views[pos]
 const enabled=p.variants.filter(v=>!card.disabled.includes(v.id))
 const variant=enabled.find(v=>v.id===choice)||enabled[0]
 const override=view.models[variant?.id]
 function change(patch){notify("");update({...draft,[p.id]:{...card,...patch}})}
 function changeView(patch){change({views:views.map((v,i)=>i===pos?{...v,...patch}:v)})}
 function assign(src,one){
  if(!one)return changeView({src})
  const models={...view.models}
  if(src)models[variant.id]=src
  else delete models[variant.id]
  changeView({models})
 }
 async function upload(file,one){
  if(!file)return
  lock(true);notify("Preparando foto…")
  try{
   const data=await photoData(file)
   const {source}=await request({action:"shopPhoto",data})
   assign(source,one)
  }catch(e){notify("No se pudo subir la foto. "+e.message)}finally{lock(false)}
 }
 async function publish(){
  lock(true);notify("Publicando…")
  try{
   const cards={...data.cards,...draft}
   if(Object.values(cards).some(c=>!c.title.trim()||c.views.some(v=>!v.label.trim())))throw Error("Falta un título o un nombre de vista.")
   const saved=await request({action:"shopSave",cards,revision:data.revision})
   set({...data,...saved});update({});notify("Publicado. Abre Shop para verlo.")
  }catch(e){notify(e.message)}finally{lock(false)}
 }
 function move(step){
  const next=views.slice()
  next.splice(pos+step,0,...next.splice(pos,1));change({views:next});select(pos+step)
 }
 const sources=[...(p.original?[["original","Foto del portfolio"]]:[]),...p.photos.map((_,i)=>["gelato:"+i,"Gelato "+(i+1)])]
 function sourcePicker(one){
  const current=one?override:view.src
  return <div className="sourceList">
   {one&&<button aria-pressed={!override} onClick={()=>assign("",true)}>Automática</button>}
   {sources.map(([src,label])=><button key={src} aria-pressed={src===current} onClick={()=>assign(src,one)}>
    <img alt="" src={imageFor(p,src)} referrerPolicy="no-referrer"/>{label}</button>)}
   <label className="fileButton">{current?.startsWith("photo:")?"Cambiar foto":"+ Subir foto"}<input hidden type="file" accept="image/*" onChange={e=>{upload(e.target.files[0],one);e.target.value=""}}/></label>
  </div>
 }
 return <main className="storeEdit">
  <header><button disabled={busy} onClick={leave}>← Studio</button><a href="/#shop" target="_blank" rel="noreferrer">Ver Shop ↗</a>
   <button className="publishShop" disabled={busy||!dirty} onClick={publish}>Publicar cambios{dirty?" ("+Object.keys(draft).length+")":""}</button>
   <span role="status">{msg||(dirty?"Borrador sin publicar":"")}</span></header>
  <fieldset disabled={busy} className="editorGrid">
   <div className="editorPreview">
    <label>Producto<select value={p.id} onChange={e=>{pick(e.target.value);select(0);choose("");notify("")}}>
     {data.items.map(i=><option key={i.id} value={i.id}>{draft[i.id]?"• ":""}{i.title}</option>)}
    </select></label>
    <div className="site"><div className="fn-grid"><ProductCard key={p.id} p={p} card={card} position={pos} select={i=>{if(!busy)select(i)}} choice={choice} choose={choose} editor/></div></div>
    <p>{card.hidden?"Oculto en Shop":"Vista previa"} · Pulsa una vista para editarla. La primera será la portada.</p>
   </div>
   <div className="editorControls">
    <h1>Editar tienda</h1>
    <p>Solo cambia la ficha pública. El diseño de impresión se edita en <a target="_blank" rel="noreferrer" href={"https://dashboard.gelato.com/stores/aa587d2f-1a07-43ad-98cd-bcd5e38bb787/products/edit/"+p.id}>Gelato ↗</a>.</p>
    <label>Título<input maxLength={200} value={card.title} onChange={e=>change({title:e.target.value})}/></label>
    <label>Texto pequeño<input maxLength={200} value={card.description} onChange={e=>change({description:e.target.value})}/></label>
    <label><input type="checkbox" checked={!card.hidden} onChange={()=>change({hidden:!card.hidden})}/> Mostrar en Shop</label>
    <h2>Vistas</h2>
    <div className="sourceList">{views.map((v,i)=><button key={i} aria-pressed={pos===i} onClick={()=>select(i)}>{i+1} · {v.label}</button>)}
    <button disabled={views.length>=30} onClick={()=>{change({views:[...views,newView("Mockup","gelato:0","View "+(views.length+1))]});select(views.length)}}>+ Añadir</button></div>
    <div className="sourceList">
     <button disabled={!pos} onClick={()=>move(-1)}>← Antes</button><button disabled={pos===views.length-1} onClick={()=>move(1)}>Después →</button>
     <button disabled={views.length===1} onClick={()=>{change({views:views.filter((_,i)=>i!==pos)});select(Math.max(0,pos-1))}}>Quitar vista</button>
    </div>
    <label>Tipo de vista<select value={view.kind} onChange={e=>{const kind=e.target.value;changeView({kind,label:kind,src:kind==="Mockup"?"gelato:0":p.original?"original":view.src})}}>
     {["Print","Frame","Photograph","Detail","Mockup"].map(k=><option key={k}>{k}</option>)}
    </select></label>
    <label>Nombre del botón<input maxLength={60} value={view.label} onChange={e=>changeView({label:e.target.value})}/></label>
    <strong>Imagen general de esta vista</strong>{sourcePicker(false)}
    {variant&&p.phone&&<>
     <h2>Foto por modelo</h2>
     <label>Modelo<select value={variant.id} onChange={e=>choose(e.target.value)}>{enabled.map(v=><option key={v.id} value={v.id}>{labelOf(v)}{view.models[v.id]?" ✓":""}</option>)}</select></label>
     <p>{override?"Foto propia":view.src==="gelato:0"&&variantPhoto(p,variant)?"Imagen específica de Gelato":"Se usa la foto general"}. Elige una imagen para «{view.label}» de {labelOf(variant)}. Los demás modelos no cambiarán.</p>
     {sourcePicker(true)}
    </>}
    <details><summary>Variantes visibles · {enabled.length} de {p.variants.length}</summary>
     <p>Para añadir otro tamaño, créalo en Gelato y vuelve a abrir el editor.</p>
     {p.variants.map(v=><label key={v.id}><input type="checkbox" checked={!card.disabled.includes(v.id)} disabled={enabled.length===1&&enabled[0].id===v.id} onChange={e=>change({disabled:e.target.checked?card.disabled.filter(id=>id!==v.id):[...card.disabled,v.id]})}/> {labelOf(v)}</label>)}
    </details>
    <button onClick={()=>{if(confirm("¿Recuperar los valores iniciales de esta ficha?")){change(defaults(p));select(0);choose("")}}}>Restablecer ficha</button>
    <button disabled={!draft[p.id]} onClick={()=>{const next={...draft};delete next[p.id];update(next);select(0);choose("");notify("")}}>Descartar cambios de esta ficha</button>
   </div>
  </fieldset>
 </main>
}
