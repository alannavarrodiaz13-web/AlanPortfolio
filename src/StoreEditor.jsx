import {useEffect,useState} from "react"
import {ProductCard,shopVariants,finishes} from "./Shop"
import {suggested,fonts,euros,defaults,fetchShop,imageFor,labelOf,newView,resolveProductView,preferredVariant} from "./catalog.js"
import "./editor.css"
import PriceEditor from "./PriceEditor.jsx"
import {automatePrices,applyCountryQuotes,saveQuotes,readAutoQuotes} from "./autoPricing.js"
import {addPrintLinks,removePrintLinks,linkedPrints,linkedId,linkedVariants,isLinkedPrint,collectLinkedQuotes,linkedProductIds} from "./linkedPrints.js"
import {countries} from "./countries.js"

async function photoData(file){
 const img=await createImageBitmap(file)
 const canvas=document.createElement("canvas")
 const k=Math.min(1,1400/Math.max(img.width,img.height))
 canvas.width=Math.round(img.width*k);canvas.height=Math.round(img.height*k)
 const ctx=canvas.getContext("2d")
 ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height)
 ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close()
 for(const q of [.82,.72,.6]){
  const data=canvas.toDataURL("image/jpeg",q).split(",")[1]
  if(data.length<1300000)return data
 }
 throw Error("Prueba con una imagen más pequeña.")
}
const draftKey="studio.shop.draft.v2"
export default function StoreEditor({request,close,webCopy}){
 const [data,set]=useState(null),[draft,update]=useState({}),[id,pick]=useState("")
 const [pos,select]=useState(0),[choice,choose]=useState(""),[busy,lock]=useState(false),[msg,notify]=useState("")
 const dirty=Object.keys(draft).length>0
 const [attempt,retry]=useState(0)
 const [mode,setMode]=useState("off")
 useEffect(()=>{
  let active=true
  fetch("/api/checkout").then(r=>r.json()).then(c=>setMode(c.mode)).catch(()=>{})
  fetchShop({preview:true,editor:true,request}).then(result=>{
   if(!active)return
   set(result);notify("");select(0);choose("")
   if(result.preview)return
   try{
    const saved=JSON.parse(localStorage.getItem(draftKey))
    if(saved?.draft&&Object.keys(saved.draft).length){
     if(saved.revision===result.revision||confirm("Hay un borrador local anterior. ¿Recuperarlo sobre las fichas actuales?")){
      update(saved.draft);pick(Object.keys(saved.draft)[0]);notify("Borrador recuperado. Revisa antes de publicar.")
     }else localStorage.removeItem(draftKey)
    }
   }catch{notify("No se pudo recuperar el borrador local.")}
  }).catch(e=>{if(active)notify(e.message)})
  return ()=>{active=false}
 },[attempt])
 useEffect(()=>{
  if(!data||data.preview)return
  try{
   if(dirty)localStorage.setItem(draftKey,JSON.stringify({revision:data.revision,draft}))
   else localStorage.removeItem(draftKey)
  }catch{notify("Sin copia local. Mantén esta pestaña abierta.")}
 },[data,draft,dirty])
 useEffect(()=>{
  if(!dirty)return
  const warn=e=>{e.preventDefault();e.returnValue=""}
  window.addEventListener("beforeunload",warn)
  return ()=>window.removeEventListener("beforeunload",warn)
 },[dirty])
 function leave(){if(!dirty||confirm("¿Volver a Studio dejando el borrador sin publicar?"))close()}
 const reconnect=<button onClick={()=>{notify("Conectando…");retry(n=>n+1)}}>Reintentar conexión</button>
 const p=data?.items.find(i=>i.id===id)||data?.items[0]
 if(!p)return <main className="storeEdit"><button onClick={leave}>← Studio</button><p>{msg||(data?"No hay productos activos.":"Cargando productos…")}</p></main>
 const card=draft[p.id]||data.cards[p.id]||defaults(p)
 const views=card.views,view=views[pos]
 const enabled=shopVariants(p,card).filter(v=>!card.disabled.includes(v.id))
 const variant=enabled.find(v=>v.id===choice)||enabled.find(v=>p.phone&&p.title.toLowerCase().endsWith(labelOf(v).toLowerCase()))||preferredVariant(p,card,enabled,choice,true)
 const override=view.models[variant?.id]
 function change(patch){notify("");update({...draft,[p.id]:{...card,...patch}})}
 async function refreshGelato(){
  lock(true);notify('Buscando productos nuevos de Gelato…')
  try{const latest=await fetchShop({preview:true,editor:true,request});if(latest.preview)throw Error('No se pudo consultar la lista completa.')
   set({...data,items:latest.items});notify('Productos actualizados. Se conservan tus cambios.')
  }catch(e){notify(e.message)}finally{lock(false)}
 }
 async function connectPrint(source,label){
  lock(true)
  try{
   if(source.status!=="active"){
    notify('Activando la lámina existente en Gelato. No se crea ningún pedido.')
    // Keep the separate supplier listing hidden before activating it, without publishing any drafts.
    if(!data.cards[source.id]?.hidden){
     const hiddenCard={...(data.cards[source.id]||defaults(source)),hidden:true}
     const saved=await request({action:"shopSave",cards:{...data.cards,[source.id]:hiddenCard},revision:data.revision})
     set(prev=>({...prev,...saved}))
    }
    const activated=await request({action:'gelatoActivatePrint',productId:source.id})
    source={...source,...activated}
    set(prev=>({...prev,items:prev.items.map(item=>item.id===source.id?source:item)}))
   }
   const eligible={...source,variants:source.variants.filter(v=>v.connectionStatus==='connected'&&v.productUid?.startsWith('flat_'))}
   if(source.status!=='active'||!eligible.variants.length)throw Error('Gelato no confirma variantes conectadas de lámina sin marco.')
   let next={...card,printLinks:addPrintLinks(card,eligible,label)},applied=0,failed=0
   const added=linkedVariants(next).filter(v=>!linkedPrints(card)[v.id]);if(!added.length){notify('Este producto ya está vinculado.');return}
   update(prev=>({...prev,[p.id]:next}))
   const destinations=Object.keys(countries)
   for(const [i,country] of destinations.entries()){
    notify('Consultando '+(i+1)+'/'+destinations.length+' · '+countries[country])
    try{const result=await request({action:'quote',productId:source.id,country});const quotes=Object.fromEntries(eligible.variants.filter(v=>result.quotes?.[v.id]).map(v=>[linkedId(v.id),result.quotes[v.id]]))
     const priced=applyCountryQuotes(next,added,country,quotes,{},false);next=priced.card;applied+=priced.applied;saveQuotes(p.id,country,{...readAutoQuotes(p.id)[country]?.prints,...quotes},undefined)
    }catch{failed++}
   }
   if(card.sale===undefined)delete next.sale;else next.sale=card.sale
   update(prev=>({...prev,[p.id]:next}));choose(added[0].id);select(Math.max(0,views.findIndex(v=>v.kind==='Print')));notify('Vinculado · '+applied+' precios calculados'+(failed?' · '+failed+' países sin consulta confirmada':'')+'. Revisa y pulsa Publicar solo esta ficha.')
  }catch(e){notify('No se pudo vincular: '+e.message)}finally{lock(false)}
 }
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
 async function quoteAll(overwrite=false){
  if(!confirm(overwrite?"¿Recalcular los precios de Gelato y Printify de todos los países? Solo se reemplazarán las tarifas comprobadas en el borrador.":"¿Completar los precios que faltan de Gelato y Printify? Se conservarán los precios existentes."))return
  lock(true)
  try{
   const result=await automatePrices({items:data.items,cards:{...data.cards,...draft},request,overwrite,onProgress:p=>notify("Calculando "+p.step+"/"+p.total+" · "+p.title+" · "+p.country),onProduct:(id,card)=>update(previous=>({...previous,[id]:card}))})
   notify(result.applied+" precios calculados · "+result.unverified+" sin tarifa disponible · "+result.failed+" consultas fallidas. Publica el borrador cuando esté revisado.")
  }catch(e){notify(e.message)}finally{lock(false)}
 }
 async function reducePrices(){
  if(!confirm("¿Revisar todas las tarifas actuales de España y rebajar únicamente los precios que mantienen un margen estimado mínimo de 6 €? Solo se prepara un borrador."))return
  lock(true);const next={...draft};let count=0,min=Infinity,max=0,unverified=0
  try{for(const item of data.items){const c=next[item.id]||data.cards[item.id]||defaults(item);if(item.printify||c.hidden||!c.sale)continue;notify("Consultando "+c.title+"…");const prices={...c.prices},frameES={...c.frameES};const {quotes}=await request({action:"quote",productId:item.id}).catch(()=>({quotes:{}}));const {rates}=Object.keys(frameES).length?await request({action:"frameRates",productId:item.id}).catch(()=>({rates:{}})):{rates:{}};let changed=false
   const linkedQuotes=Object.keys(c.printLinks||{}).length?(await collectLinkedQuotes(request,item.id,c,'ES')).quotes:{};const lower=(values,key,q)=>{if(!values[key])return;if(!q){unverified++;return}const n=suggested(q.base,q.shipping,600),diff=values[key]-n;if(diff>0){values[key]=n;min=Math.min(min,diff);max=Math.max(max,diff);count++;changed=true}}
   for(const v of shopVariants(item,c)){if(c.disabled.includes(v.id)||c.providers?.[v.id]&&c.providers[v.id]!=="Gelato")continue;lower(prices,v.id,isLinkedPrint(v.id)?linkedQuotes[v.id]:quotes[v.id]);if(isLinkedPrint(v.id))continue;for(const n of Object.keys(finishes)){const key=v.id+"-"+n;lower(frameES,key,rates[key]?.uid===c.frameRefs?.[key]?rates[key]:null)}}
   if(changed){next[item.id]={...c,prices,frameES};update({...next})}
  }notify(count+" precios rebajados"+(count?" · ahorro "+euros(min)+" a "+euros(max):"")+" · "+unverified+" tarifas no verificadas, conservadas. Revisa antes de publicar.")}finally{lock(false)}
 }
 async function publish(only=false){
  if(only&&!draft[p.id])return
  lock(true);notify("Publicando…")
  try{
   const cards={...data.cards,...(only?{[p.id]:draft[p.id]}:draft)}
   if(Object.values(cards).some(c=>!c.title.trim()||c.views.some(v=>!v.label.trim())))throw Error("Falta un título o un nombre de vista.")
   if(Object.values(cards).some(c=>Object.values(c.prices||{}).some(n=>!Number.isSafeInteger(n)||n<100||n>100000)))throw Error("El precio debe estar entre 1 y 1.000 €.")
   const saved=await request({action:"shopSave",cards,revision:data.revision})
   set(prev=>({...prev,...saved}));update(prev=>only?Object.fromEntries(Object.entries(prev).filter(([id])=>id!==p.id)):{});notify("Publicado. Abre Shop para verlo.")
  }catch(e){
   if(e.conflict){
    try{
     const latest=await fetchShop({editor:true,request})
     if(confirm("Hay otra versión. ¿Mantener tus fichas editadas y cargar las demás de la última publicación?")){
      set(latest);select(0);notify("Revisa tus fichas y pulsa Publicar de nuevo.")
     }else notify(e.message)
    }catch{notify("No se pudo revisar la versión. Conserva el borrador.")}
   }else notify(e.message)
  }finally{lock(false)}
 }
 function move(step){
  const next=views.slice()
  next.splice(pos+step,0,...next.splice(pos,1));change({views:next});select(pos+step)
 }
 async function useCopy(){
  lock(true)
  try{
   const {source}=await request({action:"shopPhoto",data:webCopy.split(",")[1]})
   change({views:views.map((v,i)=>i===pos||(["Frame","Print"].includes(view.kind)&&["Frame","Print"].includes(v.kind))?{...v,src:source}:v)})
  }catch(e){notify(e.message)}finally{lock(false)}
 }
 const supplier=p.printify?"Printify":"Gelato",supplierUrl=p.printify?"https://printify.com/app/":"https://dashboard.gelato.com/stores/aa587d2f-1a07-43ad-98cd-bcd5e38bb787/products/edit/"+p.id
 const sources=[...(p.original?[["original","Foto del portfolio"]]:[]),...p.photos.map((_,i)=>["gelato:"+i,supplier+" "+(i+1)])]
 const automatic=p.phone&&view.kind==="Mockup"?resolveProductView(p,{...view,models:{}},variant):null
 function sourcePicker(one){
  const current=one?override:view.src
  const auto=one?automatic:null
  const choices=one&&p.phone&&view.kind==="Mockup"?[]:sources
  return <div className="sourceList">
   {one&&<button aria-pressed={!override} onClick={()=>assign("",true)}>{auto?.exact?"Usar mockup real de "+supplier:auto?.src?"Usar mockup de referencia":"Automática"}</button>}
   {auto?.src&&<img alt={auto.exact?"Mockup del modelo seleccionado":"Mockup de referencia"+(auto.referenceModel?": "+auto.referenceModel:"")} src={auto.src} referrerPolicy="no-referrer" style={{width:96,height:96,objectFit:"contain"}}/>}
   {choices.map(([src,label])=><button key={src} aria-pressed={src===current} onClick={()=>assign(src,one)}>
    <img alt="" src={imageFor(p,src)} referrerPolicy="no-referrer"/>{label}</button>)}
   <label className="fileButton">{current?.startsWith("photo:")?"Cambiar foto":"+ Subir foto"}<input hidden type="file" accept="image/*" onChange={e=>{upload(e.target.files[0],one);e.target.value=""}}/></label>
  </div>
 }
 return <main className="storeEdit">
  <header><button disabled={busy} onClick={leave}>← Studio</button><a href="/#shop" target="_blank" rel="noreferrer">Ver Shop ↗</a>
   {data.preview?reconnect:<button className="publishShop" disabled={busy||!dirty} onClick={()=>publish(false)}>Publicar cambios{dirty?" ("+Object.keys(draft).length+")":""}</button>}
   {!data.preview&&<button disabled={busy||!draft[p.id]} onClick={()=>publish(true)}>Publicar solo esta ficha</button>}
   <span role="status">{msg||(dirty?"Borrador sin publicar":"")}</span></header>
  <fieldset disabled={busy} className="editorGrid">
   <div className="editorPreview">
    <label>Producto<select value={p.id} onChange={e=>{pick(e.target.value);select(0);choose("");notify("")}}>
     {data.items.map(i=><option key={i.id} value={i.id}>{draft[i.id]?"• ":""}{i.title}</option>)}
    </select></label>
    <button onClick={refreshGelato}>Actualizar productos de Gelato</button>
    <div className="site"><div className="fn-grid"><ProductCard key={p.id} p={p} card={card} position={pos} select={i=>{if(!busy)select(i)}} choice={variant?.id||choice} choose={choose} editor/></div></div>
    <p>{data.preview?"Vista de Gelato":card.hidden?"Oculto en Shop":"Vista previa"}{!data.preview&&" · Pulsa una vista para editarla. La primera será la portada."}</p>
   </div>
   {data.preview?<div className="editorControls"><h1>Productos de Gelato</h1>
    <p role="status">Solo lectura · Las fichas de Studio no están disponibles. Puedes consultar los productos y sus imágenes. Tus borradores locales se conservan.</p>
    <p>Cuando se restablezca el almacenamiento, pulsa «Reintentar conexión» para editar y publicar.</p>
    <h2>Variantes</h2>{p.variants.map(v=><p key={v.id}>{labelOf(v)}</p>)}
   </div>:<div className="editorControls">
    <h1>Editar tienda</h1>
    <p>Solo cambia la ficha pública. El diseño de impresión se edita en <a target="_blank" rel="noreferrer" href={supplierUrl}>{supplier} ↗</a>.</p>
    <label>Título<input maxLength={200} value={card.title} onChange={e=>change({title:e.target.value})}/></label>
    <label>Texto pequeño<input maxLength={200} value={card.description} onChange={e=>change({description:e.target.value})}/></label>
    <label><input type="checkbox" checked={!card.hidden} onChange={()=>change({hidden:!card.hidden})}/> Mostrar en Shop</label>
    <label>Fuente del título en Shop<select value={card.shopFont||""} onChange={e=>change({shopFont:e.target.value})}><option value="">Original · Inter</option>{fonts.map(f=><option key={f}>{f}</option>)}</select></label>
    <label><input type="checkbox" checked={!card.mixedCase} onChange={e=>change({mixedCase:!e.target.checked})}/> Mayúsculas</label>
    <details><summary>Precios automáticos · +6 € (toda la tienda)</summary><p>Gelato y Printify: consulta los costes de los 12 países y calcula el precio con un beneficio estimado de 6 €. Solo modifica el borrador.</p><button onClick={()=>quoteAll(false)}>Completar precios de todos los países · +6 €</button>
    <button onClick={()=>quoteAll(true)}>Recalcular todos los precios · +6 €</button>
    <button onClick={reducePrices}>Rebajar precios Gelato de España · margen estimado mínimo 6 €</button></details>
    {!p.printify&&card.views.some(v=>v.kind==="Frame")&&<details><summary>Colores del marco</summary>
     <p>Selecciona los acabados que se ofrecen y el color inicial. Los precios se conservan al ocultarlos.</p>
     {Object.entries(finishes).map(([name,hex],i)=>{
      const hidden=card.hiddenFrames||[],on=!hidden.includes(name)
      return <label key={name}><input type="checkbox" checked={on} disabled={on&&hidden.length===3} onChange={()=>{
       const next=on?[...hidden,name]:hidden.filter(c=>c!==name)
       change({hiddenFrames:next,defaultFrame:next.includes(card.defaultFrame||"Black")?Object.keys(finishes).find(c=>!next.includes(c)):card.defaultFrame||"Black"})
      }}/><span style={{display:"inline-block",width:15,height:15,borderRadius:"50%",background:hex,border:"1px solid #0002",marginRight:6}}/>{["Negro","Blanco","Madera natural","Madera oscura"][i]}</label>
     })}
     <label>Color inicial<select value={card.defaultFrame||"Black"} onChange={e=>change({defaultFrame:e.target.value})}>{Object.keys(finishes).filter(name=>!card.hiddenFrames?.includes(name)).map(name=><option key={name}>{name}</option>)}</select></label>
    </details>}
    {!p.printify&&card.views.some(v=>v.kind==='Print')&&<LinkedPrintEditor key={p.id} {...{p,card,busy}} items={data.items} cards={{...data.cards,...draft}} onLink={connectPrint} onRemove={id=>{if(confirm('¿Desvincular este producto de la ficha? No se borra de Gelato.'))change(removePrintLinks(card,id))}}/>}
    {Object.keys(card.printLinks||{}).length>0&&<label>Papel y tamaño inicial en Shop<select value={enabled.some(v=>v.id===card.defaultPrint)?card.defaultPrint:""} onChange={e=>{change({defaultPrint:e.target.value});choose(e.target.value)}}>
     <option value="">Automático · más económico del tamaño inicial</option>{enabled.filter(v=>v.id!=="manual-a5").map(v=><option key={v.id} value={v.id}>{labelOf(v)}{!isLinkedPrint(v.id)?" · Papel original":""}</option>)}
    </select></label>}
    <PriceEditor key={p.id+Object.keys(card.printLinks||{}).join(',')} preferred={variant?.id} {...{p,card,change,request,busy,lock,notify,mode}}/>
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
    {webCopy&&<button onClick={useCopy}>Usar diseño de Studio · {["Frame","Print"].includes(view.kind)?"Print y Frame":view.label}</button>}
    {(!p.phone||view.kind!=="Mockup")&&<><strong>Imagen general de esta vista</strong>{sourcePicker(false)}</>}
    {variant&&p.phone&&<>
     <h2>Foto por modelo</h2>
     <label>Modelo<select value={variant.id} onChange={e=>choose(e.target.value)}>{enabled.map(v=><option key={v.id} value={v.id}>{labelOf(v)}{view.models[v.id]?" ✓":""}</option>)}</select></label>
     <p>{override?"Foto propia":automatic?.exact?"Imagen específica de "+supplier:automatic?.src?"Mockup de referencia"+(automatic.referenceModel?" · "+automatic.referenceModel:""):automatic?"Sin mockup disponible":"Imagen general"}. Elige una imagen para «{view.label}» de {labelOf(variant)}. Los demás modelos no cambiarán.</p>
     {sourcePicker(true)}
     <p>Automáticamente se usa el mockup del modelo si existe; si no, se muestra el mockup de referencia del producto. También puedes subir una imagen propia para este modelo sin cambiar los demás.</p>
     <a target="_blank" rel="noreferrer" href={supplierUrl}>Abrir este producto en {supplier}</a>
    </>}
    <details><summary>Variantes visibles · {enabled.length} de {shopVariants(p,card).length}</summary>
     <p>Para añadir otro tamaño, créalo en {supplier} y vuelve a importar el producto si es de Printify.</p>
     {shopVariants(p,card).map(v=><label key={v.id}><input type="checkbox" checked={!card.disabled.includes(v.id)} disabled={enabled.length===1&&enabled[0].id===v.id} onChange={e=>change({disabled:e.target.checked?card.disabled.filter(id=>id!==v.id):[...card.disabled,v.id]})}/> {labelOf(v)}</label>)}
    </details>
    <button onClick={()=>{if(confirm("¿Recuperar los valores iniciales de esta ficha?")){change(p.printify?{...defaults(p),printify:card.printify,providers:card.providers,sale:false,views:card.views}:defaults(p));select(0);choose("")}}}>Restablecer ficha</button>
    <button disabled={!draft[p.id]} onClick={()=>{const next={...draft};delete next[p.id];update(next);select(0);choose("");notify("")}}>Descartar cambios de esta ficha</button>
   </div>}
  </fieldset>
 </main>
}

function LinkedPrintEditor({p,card,items,cards,busy,onLink,onRemove}){
 const linked=Object.entries(linkedPrints(card)),used=linkedProductIds(Object.fromEntries(Object.entries(cards).filter(([id])=>id!==p.id)))
 const candidates=items.filter(i=>i.id!==p.id&&!i.phone&&!i.printify&&!used.has(i.id)&&!linked.some(([,l])=>l.productId===i.id)&&i.variants.some(v=>v.productUid?.startsWith('flat_')||/\bA[2345]\b|\d+\s*x\s*\d+(?:\.\d+)?\s*cm/i.test(v.title)))
 const suggested=p.id==='81703245-7ec0-48d4-b6c5-66c831ef5003'?candidates.find(i=>i.id==='9c5a6d42-8091-4860-b6e8-8903bc039260'):null
 const [selected,select]=useState(suggested?.id||''),[label,setLabel]=useState(suggested?'Matte paper · 200 gsm':'')
 const source=candidates.find(i=>i.id===selected),available=source?.variants.filter(v=>v.connectionStatus==='connected'&&v.productUid?.startsWith('flat_'))||[]
 const groups=[...new Set(linked.map(([,l])=>l.productId))]
 return <section className="priceBox pricingStudio"><h2>Vincular otra lámina a esta ficha</h2><p>El cliente verá una sola ficha. Las nuevas opciones de papel se añaden a Print; Frame conserva sus propias variantes y precios. No se crea ni se borra ningún producto en Gelato.</p>
 {groups.map(id=><div key={id}><strong>{items.find(i=>i.id===id)?.title||'Producto vinculado'}</strong><p>{linked.filter(([,l])=>l.productId===id).map(([,l])=>l.title).join(' · ')}</p><button disabled={busy} onClick={()=>onRemove(id)}>Desvincular de esta ficha</button></div>)}
 <label>Producto Gelato para Print<select value={source?.id||''} onChange={e=>{select(e.target.value);const item=candidates.find(i=>i.id===e.target.value);setLabel(item?.title||'')}}><option value="">Selecciona otra lámina</option>{candidates.map(i=><option key={i.id} value={i.id}>{i.title}{i.status!=='active'?' · Pendiente en Gelato':''}{!i.photos.length?' · Sin mockup':''}</option>)}</select></label>
 <label>Nombre del papel en la tienda<input maxLength={70} value={label} onChange={e=>setLabel(e.target.value)} placeholder="Matte paper · 200 gsm"/></label>
 {source&&<p>{source.status==='active'?available.length+' variantes de lámina conectadas.':'El producto está pendiente en Gelato; se puede activar desde aquí, sin pedidos ni cobros.'}{!source.photos.length?' No tiene mockup: se utilizará el diseño de la ficha como referencia.':''}</p>}
 <button disabled={busy||!source||(source.status==='active'&&!available.length)||!label.trim()} onClick={()=>onLink(source,label)}>{source?.status!=='active'?'Activar en Gelato, vincular y calcular precios · +6 €':'Vincular y calcular precios · +6 €'}</button><small>Los precios solo se aplican si Gelato confirma fabricación y envío; revisa el borrador y publícalo. El producto vinculado no aparecerá como una segunda ficha pública.</small></section>
}
