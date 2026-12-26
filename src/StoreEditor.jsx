import {useEffect,useState} from "react"
import {ProductCard,shopVariants,finishes} from "./Shop"
import {suggested,fonts,euros,defaults,fetchShop,imageFor,labelOf,newView,variantPhoto} from "./catalog.js"
import "./editor.css"
import {countries,countryPrice} from "./countries.js"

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
function PriceEditor({p,card,change,request,busy,lock,notify,mode}){
 const [british,setBritish]=useState({})
 const [target,setTarget]=useState("GB"),[margin,setMargin]=useState(5)
 const [international,setInternational]=useState(null)
 async function compareInternational(){
  lock(true);notify("Consultando producto y envío a "+countries[target]+"…")
  try{const [q,f]=await Promise.all([request({action:"quote",productId:p.id,country:target}),card.views.some(v=>v.kind==="Frame")?request({action:"frameRates",productId:p.id,country:target}).catch(()=>({rates:{}})):Promise.resolve({rates:{}})]);setInternational({country:target,quotes:q.quotes,rates:f.rates})}catch(e){notify(e.message)}finally{lock(false)}
 }
 function applyInternational(){
  if(!international)return;const {country,quotes,rates}=international,prices={},framePrices={},frameRefs={...card.frameRefs},providers={...card.providers}
  for(const v of visible){const q=quotes[v.id];if(q&&(!providers[v.id]||providers[v.id]==="Gelato"))prices[v.id]=suggested(q.base,q.shipping,margin*100);for(const n of Object.keys(finishes)){const k=v.id+"-"+n,r=rates[k];if(r&&(!providers[v.id]||providers[v.id]==="Gelato")){framePrices[k]=suggested(r.base,r.shipping,margin*100);frameRefs[k]=r.uid;if(v.id==="manual-a5")providers[v.id]="Gelato"}}}
  change({frameRefs,providers,...(country==="GB"?{uk:{...card.uk,...prices},frameUK:{...card.frameUK,...framePrices}}:{international:{...card.international,[country]:{...card.international?.[country],...prices}},frameInternational:{...card.frameInternational,[country]:{...card.frameInternational?.[country],...framePrices}}})})
 }
 async function ukCosts(){
  lock(true)
  try{
   const {quotes}=await request({action:"quote",productId:p.id,country:"GB"})
   setBritish(quotes)
   notify("Tarifas británicas disponibles para "+Object.keys(quotes).length+" variantes. Comprueba impuestos y comisiones antes de fijar precio.")
  }catch(e){notify(e.message)}finally{lock(false)}
 }
 const [frames,showFrames]=useState(null)
 async function checkFrames(){
  lock(true)
  try{showFrames(await request({action:"frameRates",productId:p.id}))}catch(e){notify(e.message)}finally{lock(false)}
 }
 const [costs,setCosts]=useState({})
 const [all,setAll]=useState("")
 const prices=card.prices||{}
 const visible=shopVariants(p).filter(v=>!card.disabled.includes(v.id))
 function price(id,amount,field="prices"){
  const next={...card[field]}
  if(amount)next[id]=amount
  else delete next[id]
  change({[field]:next})
 }
 async function calculate(){
  lock(true);notify("Consultando costes y envío a España…")
  try{
   const {quotes}=await request({action:"quote",productId:p.id})
   setCosts(quotes)
   const next={...prices}
   for(const v of visible){
    const c=!card.providers?.[v.id]&&quotes[v.id]
    if(c)next[v.id]=suggested(c.base,c.shipping,margin*100)
   }
   change({prices:next})
   notify("Cálculo disponible para "+visible.filter(v=>quotes[v.id]).length+" de "+visible.length+" variantes. Revisa antes de publicar.")
  }catch(e){notify(e.message)}finally{lock(false)}
 }
 return <details className="priceBox"><summary>Precios y venta · {visible.filter(v=>prices[v.id]).length} de {visible.length}</summary>
 <label>Margen estimado<select value={margin} onChange={e=>setMargin(+e.target.value)}>{[5,6,7].map(n=><option key={n}>{n}</option>)}</select></label>
 <p>Un artículo con envío nacional. Objetivo seleccionable de 5–7 € después del coste, el envío estándar medio, el IVA estimado del 21 % sobre la venta y Stripe (1,5 % + 0,25 €). No incluye devoluciones ni otros gastos.</p>
 {card.views.some(v=>v.kind==="Frame")&&<><button disabled={busy} onClick={checkFrames}>Consultar marcos de Gelato</button>
 {frames&&<div><p>España · Madera y papel de archivo 250 g/m² · {Object.keys(frames.rates).length} tarifas de {frames.count} combinaciones.</p>
 {visible.map(v=>Object.keys(finishes).map(name=>{
   const key=v.id+"-"+name,r=frames.rates[key]
   return r&&(!card.providers?.[v.id]||card.providers[v.id]==="Gelato")?<p key={key} title={r.uid}>{labelOf(v)} · {name} · {euros(suggested(r.base,r.shipping,margin*100))}</p>:null
 }))}
 <button disabled={busy||!Object.keys(frames.rates).length} onClick={()=>{
  const frameES={...card.frameES},frameRefs={...card.frameRefs},providers={...card.providers}
  for(const v of visible)for(const name of Object.keys(finishes)){
   const k=v.id+"-"+name,r=frames.rates[k]
   if((!card.providers?.[v.id]||card.providers[v.id]==="Gelato")&&r){frameES[k]=suggested(r.base,r.shipping,margin*100);frameRefs[k]=r.uid;if(v.id==="manual-a5")providers[v.id]="Gelato"}
  }
  change({frameES,frameRefs,providers})
 }}>Calcular precios de marco · margen elegido</button></div>}</>}
 <button onClick={calculate} disabled={busy}>Calcular precios España · margen elegido</button>
 <label>Precio común en euros<input type="number" step=".01" min="1" max="1000" value={all} onChange={e=>setAll(e.target.value)}/></label>
 <button disabled={!(Number(all)>=1&&Number(all)<=1000)} onClick={()=>change({prices:{...prices,...Object.fromEntries(visible.filter(v=>v.id!=="manual-a5").map(v=>[v.id,Math.round(Number(all)*100)]))}})}>Aplicar en España salvo A5 manual</button>
 <label>País de envío<select value={target} onChange={e=>{setTarget(e.target.value);setInternational(null)}}>{Object.entries(countries).filter(([c])=>c!=="ES").map(([c,n])=><option key={c} value={c}>{n}</option>)}</select></label>
 <button disabled={busy} onClick={compareInternational}>Comparar tarifas internacionales</button>
 {international&&<div><p>{countries[international.country]} · precios estimados con envío incluido; posibles aduanas e impuestos locales no incluidos.</p>{visible.map(v=>{const q=international.quotes[v.id];return <div key={v.id}>{q&&<p>{labelOf(v)}: producto {euros(q.base)} + envío {euros(q.shipping)} → {euros(suggested(q.base,q.shipping,margin*100))}</p>}{Object.keys(finishes).map(n=>{const r=international.rates[v.id+"-"+n];return r?<p key={n}>{labelOf(v)} · {n}: {euros(r.base)} + {euros(r.shipping)} → {euros(suggested(r.base,r.shipping,margin*100))}</p>:null})}</div>})}<button disabled={busy} onClick={applyInternational}>Aplicar tarifas verificadas a borrador</button></div>}
 <p>Tramitación manual. Cambiar de proveedor borra ambos precios de esa variante. Confirma la referencia en su catálogo antes de poner precio. Reino Unido se activa con su precio final en euros, envío incluido. A5 con marco requiere proveedor confirmado.</p>
 {visible.map(v=>{
  const c=!card.providers?.[v.id]&&costs[v.id]
  return <div key={v.id} className="priceRow"><label>{labelOf(v)} · España €<input type="number" min="1" max="1000" step=".01" placeholder="Sin precio" key={prices[v.id]??"empty"} defaultValue={prices[v.id]===undefined?"":prices[v.id]/100} onBlur={e=>price(v.id,Math.round(e.target.valueAsNumber*100))}/></label>
  <label>Reino Unido €<input type="number" step=".01" min="1" max="1000" placeholder="Desactivado" key={"gb"+(card.uk?.[v.id]??"")} defaultValue={card.uk?.[v.id]/100||""} onBlur={e=>price(v.id,Math.round(e.target.valueAsNumber*100),"uk")}/></label>
  <label>Proveedor<select value={card.providers?.[v.id]||""} onChange={e=>{
    const providers={...card.providers},uk={...card.uk},next={...prices}
    if(e.target.value)providers[v.id]=e.target.value
    else delete providers[v.id]
    delete uk[v.id];delete next[v.id]
    const clean=field=>Object.fromEntries(Object.entries(card[field]||{}).filter(([k])=>!k.startsWith(v.id+"-")))
    const clearInternational=(field,frames)=>Object.fromEntries(Object.entries(card[field]||{}).map(([c,prices])=>[c,Object.fromEntries(Object.entries(prices).filter(([k])=>frames?!k.startsWith(v.id+"-"):k!==v.id))]));
    change({providers,uk,prices:next,frameES:clean("frameES"),frameUK:clean("frameUK"),frameRefs:clean("frameRefs"),international:clearInternational("international",false),frameInternational:clearInternational("frameInternational",true)})
  }}><option value="">{v.id==="manual-a5"?"Pendiente":"Gelato"}</option>{v.id==="manual-a5"&&<option>Gelato</option>}<option>Printify</option>{card.providers?.[v.id]==="Printful"&&<option>Printful</option>}</select></label>
  {card.views.some(view=>view.kind==="Frame")&&<details><summary>Con marco · precio final por color</summary>
  <p>Confirma la disponibilidad del color y el precio con envío en el proveedor. En blanco solo se muestra la vista previa.</p>
  {Object.keys(finishes).map(name=>["frameES","frameUK"].map(field=>{
   const k=v.id+"-"+name,n=card[field]?.[k]
   return <label key={k+field}>{name} · {field==="frameES"?"ES":"UK"} €<input type="number" step=".01" min="1" max="1000" key={n??"empty"} defaultValue={n?n/100:""} placeholder="Sin venta" onBlur={e=>price(k,Math.round(e.target.valueAsNumber*100),field)}/></label>
  }))}</details>}
  {british[v.id]&&!card.providers?.[v.id]&&<small>Reino Unido · producto {euros(british[v.id].base)} + envío medio {euros(british[v.id].shipping)}</small>}
  {c&&<small>España · producto {euros(c.base)} + envío {euros(c.shipping)} · margen estimado {euros(Math.round((prices[v.id]||0)*(1/1.21-.015)-25-c.base-c.shipping))}</small>}</div>
 })}
 <label><input type="checkbox" checked={!!card.sale} onChange={e=>change({sale:e.target.checked})}/> Permitir comprar las variantes con precio</label>
 <p>{mode==="live"?"Stripe en producción":mode==="test"?"Stripe en pruebas. No se cobra.":"Stripe desactivado. Puedes publicar los precios."} Tramita cada pedido con el proveedor indicado en Stripe.</p>
 </details>
}
export default function StoreEditor({request,close,webCopy}){
 const [data,set]=useState(null),[draft,update]=useState({}),[id,pick]=useState("")
 const [pos,select]=useState(0),[choice,choose]=useState(""),[busy,lock]=useState(false),[msg,notify]=useState("")
 const dirty=Object.keys(draft).length>0
 const [attempt,retry]=useState(0)
 const [mode,setMode]=useState("off")
 useEffect(()=>{
  let active=true
  fetch("/api/checkout").then(r=>r.json()).then(c=>setMode(c.mode)).catch(()=>{})
  fetchShop({preview:true,editor:true}).then(result=>{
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
 const enabled=shopVariants(p).filter(v=>!card.disabled.includes(v.id))
 const variant=enabled.find(v=>v.id===choice)||enabled.find(v=>p.phone&&p.title.toLowerCase().endsWith(labelOf(v).toLowerCase()))||enabled[0]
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
 async function quoteAll(){
  if(!confirm("¿Calcular precios para las variantes visibles sin precio de toda la tienda? Revisa el borrador antes de publicarlo."))return
  lock(true)
  const next={...draft}
  let total=0,missing=0
  try{
   for(const item of data.items){
    const c=next[item.id]||data.cards[item.id]||defaults(item)
    const needed=item.variants.filter(v=>!c.providers?.[v.id]&&!c.disabled.includes(v.id)&&!c.prices?.[v.id])
    if(c.hidden||!needed.length)continue
    notify("Calculando "+c.title+"…")
    const {quotes}=await request({action:"quote",productId:item.id}).catch(()=>({quotes:{}}))
    const prices={...c.prices}
    for(const v of needed){
     const q=quotes[v.id]
     if(q){prices[v.id]=suggested(q.base,q.shipping);total++}else missing++
    }
    if(Object.keys(prices).length){next[item.id]={...c,prices};update({...next})}
   }
   notify(total+" precios nuevos · "+missing+" sin tarifa. Revisa antes de publicar.")
  }finally{lock(false)}
 }
 async function reducePrices(){
  if(!confirm("¿Revisar todas las tarifas actuales de España y rebajar únicamente los precios que mantienen un margen estimado mínimo de 5 €? Solo se prepara un borrador."))return
  lock(true);const next={...draft};let count=0,min=Infinity,max=0,unverified=0
  try{for(const item of data.items){const c=next[item.id]||data.cards[item.id]||defaults(item);if(c.hidden||!c.sale)continue;notify("Consultando "+c.title+"…");const prices={...c.prices},frameES={...c.frameES};const {quotes}=await request({action:"quote",productId:item.id}).catch(()=>({quotes:{}}));const {rates}=Object.keys(frameES).length?await request({action:"frameRates",productId:item.id}).catch(()=>({rates:{}})):{rates:{}};let changed=false
   const lower=(values,key,q)=>{if(!values[key])return;if(!q){unverified++;return}const n=suggested(q.base,q.shipping,500),diff=values[key]-n;if(diff>0){values[key]=n;min=Math.min(min,diff);max=Math.max(max,diff);count++;changed=true}}
   for(const v of shopVariants(item)){if(c.disabled.includes(v.id)||c.providers?.[v.id]&&c.providers[v.id]!=="Gelato")continue;lower(prices,v.id,quotes[v.id]);for(const n of Object.keys(finishes)){const key=v.id+"-"+n;lower(frameES,key,rates[key]?.uid===c.frameRefs?.[key]?rates[key]:null)}}
   if(changed){next[item.id]={...c,prices,frameES};update({...next})}
  }notify(count+" precios rebajados"+(count?" · ahorro "+euros(min)+" a "+euros(max):"")+" · "+unverified+" tarifas no verificadas, conservadas. Revisa antes de publicar.")}finally{lock(false)}
 }
 async function publish(){
  lock(true);notify("Publicando…")
  try{
   const cards={...data.cards,...draft}
   if(Object.values(cards).some(c=>!c.title.trim()||c.views.some(v=>!v.label.trim())))throw Error("Falta un título o un nombre de vista.")
   if(Object.values(cards).some(c=>Object.values(c.prices||{}).some(n=>!Number.isSafeInteger(n)||n<100||n>100000)))throw Error("El precio debe estar entre 1 y 1.000 €.")
   const saved=await request({action:"shopSave",cards,revision:data.revision})
   set({...data,...saved});update({});notify("Publicado. Abre Shop para verlo.")
  }catch(e){
   if(e.conflict){
    try{
     const latest=await fetchShop()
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
 const sources=[...(p.original?[["original","Foto del portfolio"]]:[]),...p.photos.map((_,i)=>["gelato:"+i,"Gelato "+(i+1)])]
 function sourcePicker(one){
  const current=one?override:view.src
  const exact=one&&p.phone&&view.kind==="Mockup"?variantPhoto(p,variant):null
  const choices=one&&p.phone&&view.kind==="Mockup"?[]:sources
  return <div className="sourceList">
   {one&&<button aria-pressed={!override} onClick={()=>assign("",true)}>{exact?"Usar mockup real de Gelato":"Automática"}</button>}
   {exact&&<img alt="Mockup de Gelato para el modelo seleccionado" src={exact} referrerPolicy="no-referrer" style={{width:96,height:96,objectFit:"contain"}}/>}
   {choices.map(([src,label])=><button key={src} aria-pressed={src===current} onClick={()=>assign(src,one)}>
    <img alt="" src={imageFor(p,src)} referrerPolicy="no-referrer"/>{label}</button>)}
   <label className="fileButton">{current?.startsWith("photo:")?"Cambiar foto":"+ Subir foto"}<input hidden type="file" accept="image/*" onChange={e=>{upload(e.target.files[0],one);e.target.value=""}}/></label>
  </div>
 }
 return <main className="storeEdit">
  <header><button disabled={busy} onClick={leave}>← Studio</button><a href="/#shop" target="_blank" rel="noreferrer">Ver Shop ↗</a>
   {data.preview?reconnect:<button className="publishShop" disabled={busy||!dirty} onClick={publish}>Publicar cambios{dirty?" ("+Object.keys(draft).length+")":""}</button>}
   <span role="status">{msg||(dirty?"Borrador sin publicar":"")}</span></header>
  <fieldset disabled={busy} className="editorGrid">
   <div className="editorPreview">
    <label>Producto<select value={p.id} onChange={e=>{pick(e.target.value);select(0);choose("");notify("")}}>
     {data.items.map(i=><option key={i.id} value={i.id}>{draft[i.id]?"• ":""}{i.title}</option>)}
    </select></label>
    <div className="site"><div className="fn-grid"><ProductCard key={p.id} p={p} card={card} position={pos} select={i=>{if(!busy)select(i)}} choice={variant?.id||choice} choose={choose} editor/></div></div>
    <p>{data.preview?"Vista de Gelato":card.hidden?"Oculto en Shop":"Vista previa"}{!data.preview&&" · Pulsa una vista para editarla. La primera será la portada."}</p>
   </div>
   {data.preview?<div className="editorControls"><h1>Productos de Gelato</h1>
    <p role="status">Solo lectura · Las fichas de Studio no están disponibles. Puedes consultar los productos y sus imágenes. Tus borradores locales se conservan.</p>
    <p>Cuando se restablezca el almacenamiento, pulsa «Reintentar conexión» para editar y publicar.</p>
    <h2>Variantes</h2>{p.variants.map(v=><p key={v.id}>{labelOf(v)}</p>)}
   </div>:<div className="editorControls">
    <h1>Editar tienda</h1>
    <p>Solo cambia la ficha pública. El diseño de impresión se edita en <a target="_blank" rel="noreferrer" href={"https://dashboard.gelato.com/stores/aa587d2f-1a07-43ad-98cd-bcd5e38bb787/products/edit/"+p.id}>Gelato ↗</a>.</p>
    <label>Título<input maxLength={200} value={card.title} onChange={e=>change({title:e.target.value})}/></label>
    <label>Texto pequeño<input maxLength={200} value={card.description} onChange={e=>change({description:e.target.value})}/></label>
    <label><input type="checkbox" checked={!card.hidden} onChange={()=>change({hidden:!card.hidden})}/> Mostrar en Shop</label>
    <label>Fuente del título en Shop<select value={card.shopFont||""} onChange={e=>change({shopFont:e.target.value})}><option value="">Original · Inter</option>{fonts.map(f=><option key={f}>{f}</option>)}</select></label>
    <label><input type="checkbox" checked={!card.mixedCase} onChange={e=>change({mixedCase:!e.target.checked})}/> Mayúsculas</label>
    <button onClick={quoteAll}>Calcular precios que faltan · toda la tienda · +6 €</button>
    <button onClick={reducePrices}>Rebajar precios de España · margen estimado mínimo 5 €</button>
    {card.views.some(v=>v.kind==="Frame")&&<details><summary>Colores del marco</summary>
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
    <PriceEditor key={p.id} {...{p,card,change,request,busy,lock,notify,mode}}/>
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
     <p>{override?"Foto propia":variantPhoto(p,variant)?"Imagen específica de Gelato":"Sin mockup especifico"}. Elige una imagen para «{view.label}» de {labelOf(variant)}. Los demás modelos no cambiarán.</p>
     {sourcePicker(true)}
     <p>Sube una imagen real de este modelo y diseño (Gelato, Printify u otro proveedor). Si Gelato ofrece una imagen propia de la variante, se elige automáticamente. Los demás modelos no se modifican.</p>
     <a target="_blank" rel="noreferrer" href={"https://dashboard.gelato.com/stores/aa587d2f-1a07-43ad-98cd-bcd5e38bb787/products/edit/"+p.id}>Abrir este producto en Gelato</a>
    </>}
    <details><summary>Variantes visibles · {enabled.length} de {shopVariants(p).length}</summary>
     <p>Para añadir otro tamaño, créalo en Gelato y vuelve a abrir el editor.</p>
     {shopVariants(p).map(v=><label key={v.id}><input type="checkbox" checked={!card.disabled.includes(v.id)} disabled={enabled.length===1&&enabled[0].id===v.id} onChange={e=>change({disabled:e.target.checked?card.disabled.filter(id=>id!==v.id):[...card.disabled,v.id]})}/> {labelOf(v)}</label>)}
    </details>
    <button onClick={()=>{if(confirm("¿Recuperar los valores iniciales de esta ficha?")){change(defaults(p));select(0);choose("")}}}>Restablecer ficha</button>
    <button disabled={!draft[p.id]} onClick={()=>{const next={...draft};delete next[p.id];update(next);select(0);choose("");notify("")}}>Descartar cambios de esta ficha</button>
   </div>}
  </fieldset>
 </main>
}
