import {ShopPresentationEditor} from './ShopPresentation.jsx'
import {ShopGuide} from './StudioGuide.jsx'
import {useEffect,useState} from "react"
import {frameMatrix,ProductCard,shopVariants,finishes} from "./Shop"
import {suggested,fonts,euros,defaults,fetchShop,imageFor,labelOf,newView,resolveProductView,phoneMockupMode,preferredVariant,orderedPaperSizes,initialPaperVariant} from "./catalog.js"
import "./editor.css"
import PriceEditor from "./PriceEditor.jsx"
import OrderPanel from "./OrderPanel.jsx"
import {orderItems} from "./displayOrder.js"
import {shopImageData,shopImagePayload} from "./shopImage.js"
import {automatePrices,applyCountryQuotes,saveQuotes,readAutoQuotes} from "./autoPricing.js"
import {addPrintLinks,removePrintLinks,linkedPrints,linkedVariants,isLinkedPrint,collectLinkedQuotes,linkedProductIds,hasLinkedFinish,basePrintHidden,purchaseVariants,isGelatoFinish} from "./linkedPrints.js"
import {countries} from "./countries.js"
import {printifyCardId,validPrintifySnapshot} from "./printifyCatalog.js"
import {designParents,isPrintDesign,printDesignTitle,groupPrintDesigns} from './printDesigns.js'

async function photoData(file){
 const img=await createImageBitmap(file)
 const canvas=document.createElement("canvas")
 const k=Math.min(1,1400/Math.max(img.width,img.height))
 canvas.width=Math.round(img.width*k);canvas.height=Math.round(img.height*k)
 const ctx=canvas.getContext("2d")
 ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close()
 const result=shopImageData(canvas);if(result.startsWith("data:image/png;"))return shopImagePayload(result)
 for(const q of [.82,.72,.6]){
  const data=canvas.toDataURL("image/jpeg",q).split(",")[1]
  if(data.length<1300000)return {data,format:"jpg"}
 }
 throw Error("Prueba con una imagen más pequeña.")
}
const draftKey="studio.shop.draft.v2"
export default function StoreEditor({request,close,webCopy,gallery}){
 const [data,set]=useState(null),[draft,update]=useState({}),[id,pick]=useState("")
 const [section,setSection]=useState("details"),[orderDirty,setOrderDirty]=useState(false)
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
 function leave(){if(orderDirty&&!confirm("Tienes un orden sin guardar. Si sales, se perdera ese cambio de orden."))return;if(!dirty||confirm("Volver a Studio dejando el borrador sin publicar?"))close()}
 useEffect(()=>{
  if(dirty||busy||orderDirty)return
  let active=true;const refresh=()=>{if(document.visibilityState!=="visible")return;fetchShop({editor:true,request}).then(latest=>{if(active)set(latest)}).catch(()=>{})}
  window.addEventListener("focus",refresh);const timer=setInterval(refresh,120000);return()=>{active=false;window.removeEventListener("focus",refresh);clearInterval(timer)}
 },[dirty,busy,orderDirty,request])
 const reconnect=<button onClick={()=>{notify("Conectando…");retry(n=>n+1)}}>Reintentar conexión</button>
 const p=data?.items.find(i=>i.id===id)||data?.items[0]
 if(!p)return <main className="storeEdit"><button onClick={leave}>← Studio</button><p>{msg||(data?"No hay productos activos.":"Cargando productos…")}</p>{reconnect}</main>
 const card=draft[p.id]||data.cards[p.id]||defaults(p)
 const editingCards={...data.cards,...draft}
 const designTargets=designParents(data.items,editingCards,p.id)
 const fullVersion=data.items.find(i=>editingCards[i.id]?.fullBleedOf===p.id)
 const views=card.views,view=views[pos]||views[0]
 const nativeFrame=!!(!p.printify&&!p.phone&&frameMatrix(p.variants))
 const canLink=!p.printify&&(nativeFrame||views.some(v=>v.kind==='Print'))
 const allEnabled=shopVariants(p,card).filter(v=>!card.disabled.includes(v.id))
 const enabled=card.views.some(v=>v.kind==="Print")?orderedPaperSizes(allEnabled):allEnabled
 const startVariants=nativeFrame?enabled.filter(v=>isLinkedPrint(v.id)&&card.printLinks?.[v.id]?.finish!=='Frame'):!p.printify&&card.views.some(v=>v.kind==="Print")?purchaseVariants(card,enabled,"Print"):enabled
 const candidate=preferredVariant(p,card,startVariants,choice,true)
 const variant=enabled.find(v=>v.id===choice)||(!p.phone&&!p.printify&&(nativeFrame||views.some(v=>v.kind==='Print'))?initialPaperVariant(startVariants.length?startVariants:enabled,candidate,choice,'ES',card):candidate)||enabled[0]
 const override=view.models[variant?.id]
 function change(patch){notify("");update({...draft,[p.id]:{...card,...patch}})}
 async function refreshGelato(){
  lock(true);notify('Buscando productos nuevos de Gelato…')
  try{const latest=await fetchShop({preview:true,editor:true,request});if(latest.preview)throw Error('No se pudo consultar la lista completa.')
   set(dirty?{...data,items:latest.items,supplierSyncIncomplete:latest.supplierSyncIncomplete}:latest);notify('Productos actualizados. Se conservan tus cambios.')
  }catch(e){notify(e.message)}finally{lock(false)}
 }
 async function importLinkedPrintify(shop,model){
  lock(true);notify('Importando producto de Printify solo para vinculación.')
  try{
   const {product:snapshot}=await request({action:'printifyImport',shop,model})
   const id=printifyCardId(snapshot.shop,snapshot.product)
   if(!validPrintifySnapshot(snapshot,id))throw Error('Printify no confirmó las variantes.')
   const existing=data.items.find(i=>i.id===id)
   if(existing)return existing
   const item={id,title:snapshot.title,photos:snapshot.photos,variants:snapshot.variants,printify:true,index:-1,phone:snapshot.variants.some(v=>/iphone/i.test(v.title)),original:null}
   const hidden={...defaults(item),printify:snapshot,providers:Object.fromEntries(snapshot.variants.map(v=>[v.id,'Printify'])),hidden:true,sale:false}
   const saved=await request({action:'shopSave',cards:{...data.cards,[id]:data.cards[id]||hidden},revision:data.revision})
   set(prev=>({...prev,...saved,items:[...prev.items,item]}))
   notify('Producto importado en privado. Selecciónalo para vincularlo.')
   return item
  }catch(e){notify('No se pudo importar: '+e.message);return null}finally{lock(false)}
 }
 async function connectPrint(source,label,finish){
  if(nativeFrame&&finish!=='Print')return
  lock(true)
  try{
   if(!source.printify&&source.status!=="active"){
    notify('Activando el producto existente en Gelato. No se crea ningún pedido.')
    if(!data.cards[source.id]?.hidden){
     const hiddenCard={...(data.cards[source.id]||defaults(source)),hidden:true}
     const saved=await request({action:"shopSave",cards:{...data.cards,[source.id]:hiddenCard},revision:data.revision})
     set(prev=>({...prev,...saved}))
    }
    const activated=await request({action:'gelatoActivatePrint',productId:source.id,finish})
    source={...source,...activated}
    set(prev=>({...prev,items:prev.items.map(item=>item.id===source.id?source:item)}))
   }
   const eligible={...source,variants:source.variants.filter(v=>source.printify||v.connectionStatus==='connected'&&isGelatoFinish(v.productUid,finish))}
   if(!source.printify&&source.status!=='active'||!eligible.variants.length)throw Error('El proveedor no confirma variantes disponibles del acabado seleccionado.')
   let next={...card,printLinks:addPrintLinks(card,eligible,label,finish)},applied=0,failed=0
   const added=linkedVariants(next).filter(v=>!linkedPrints(card)[v.id]);if(!added.length){notify('Este producto ya está vinculado.');return}
   if(!next.views.some(v=>v.kind===finish)){const reference=(nativeFrame&&next.views.find(v=>v.kind==="Detail"&&/^(photo|png):/.test(v.src)))||next.views.find(v=>v.kind==="Print")||next.views[0];next.views=[...next.views,newView(finish,reference.src)]}
   // One source supplies each finish by default; the owner may keep both.
   if(!hasLinkedFinish(card,finish)){next[finish==='Frame'?'showOriginalFrame':'showOriginalPrint']=false;delete next[finish==='Frame'?'originalFrameVariants':'originalPrintVariants']}
   if(nativeFrame){next.showOriginalPrint=true;delete next.originalPrintVariants}
   const destinations=Object.keys(countries)
   let printifyRates=null
   if(source.printify){
    notify('Consultando tarifas de Printify para los 12 países.')
    printifyRates=(await request({action:'printifyRates',productId:source.id})).rates
   }
   for(const [i,country] of destinations.entries()){
    notify('Consultando '+(i+1)+'/'+destinations.length+' · '+countries[country])
    try{
     const raw=source.printify?printifyRates?.[country]||{}:(await request({action:'quote',productId:source.id,country})).quotes||{}
     const quotes=Object.fromEntries(added.filter(v=>raw[next.printLinks[v.id].variantId]).map(v=>[v.id,raw[next.printLinks[v.id].variantId]]))
     const priced=applyCountryQuotes(next,added,country,quotes,{},false);next=priced.card;applied+=priced.applied;saveQuotes(p.id,country,{...readAutoQuotes(p.id)[country]?.prints,...quotes},undefined)
    }catch{failed++}
   }
   if(!applied)throw Error('No hay tarifas verificadas. No se ha aplicado el cambio; consulta el proveedor y reintenta.')
   if(card.sale===undefined)delete next.sale;else next.sale=card.sale
   update(prev=>({...prev,[p.id]:next}));choose(added[0].id);select(Math.max(0,next.views.findIndex(v=>v.kind===finish)));notify('Vinculado · '+applied+' precios calculados'+(failed?' · '+failed+' países sin consulta confirmada':'')+'. Revisa y pulsa Publicar solo esta ficha.')
  }catch(e){notify('No se pudo vincular: '+e.message)}finally{lock(false)}
 }
 function changeView(patch){change({views:views.map((v,i)=>i===pos?{...v,...patch}:v)})}
 function assign(src,one){
  if(!one)return changeView({src,...(p.phone&&view.kind==="Mockup"?{modelMode:"reference"}:{})})
  const models={...view.models}
  if(src)models[variant.id]=src
  else delete models[variant.id]
  changeView({models})
 }
 async function upload(file,one){
  if(!file)return
  lock(true);notify("Preparando foto…")
  try{
   const payload=await photoData(file)
   const {source}=await request({action:"shopPhoto",...payload})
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
   const {source}=await request({action:"shopPhoto",...shopImagePayload(webCopy)})
   change({views:views.map((v,i)=>i===pos||(["Frame","Print"].includes(view.kind)&&["Frame","Print"].includes(v.kind))?{...v,src:source}:v)})
  }catch(e){notify(e.message)}finally{lock(false)}
 }
 async function saveOrder(order,revision){
  lock(true)
  try{const saved=await request({action:'shopOrder',order,revision});set(prev=>({...prev,...saved,items:orderItems(prev.items,saved.order)}));notify('Orden del Shop publicado. Los borradores de fichas se conservan.')}
  finally{lock(false)}
 }
 const linkedSources=linkedProductIds(data.cards)
 const groupedOrder=new Set(groupPrintDesigns(data.items.filter(i=>!linkedSources.has(i.id)).map(p=>({p,card:data.cards[p.id]||defaults(p),types:[]}))).map(e=>e.p.id))
 const orderProducts=data.items.map(item=>{const c=data.cards[item.id]||defaults(item),first=c.views?.[0];return {...item,title:printDesignTitle(c),image:first?.src?imageFor(item,first.src):item.photos?.[0],visible:groupedOrder.has(item.id)&&(item.printify||item.status===undefined||item.status==='active'&&item.variants.some(v=>v.connectionStatus==='connected'))}})
 const orderScopes=[{value:'',label:'Productos visibles',contains:item=>item.visible}]
 const supplier=p.printify?"Printify":"Gelato",supplierUrl=p.printify?"https://printify.com/app/":"https://dashboard.gelato.com/stores/aa587d2f-1a07-43ad-98cd-bcd5e38bb787/products/edit/"+p.id
 const sources=[...(p.original?[["original","Foto del portfolio"]]:[]),...p.photos.map((_,i)=>["gelato:"+i,supplier+" "+(i+1)])]
 const phoneMode=p.phone&&view.kind==="Mockup"?phoneMockupMode(view,views):null
 const otherModels={...view.models};delete otherModels[variant?.id]
 const fallbackView={...view,models:otherModels,...(phoneMode?{modelMode:phoneMode}:{})}
 const automatic=phoneMode?resolveProductView(p,fallbackView,variant,views):null
 function sourcePicker(one){
  const current=one?override:view.src
  const auto=one?automatic:null
  const choices=one&&p.phone&&view.kind==="Mockup"?[]:sources
  return <div className="sourceList">
   {one&&<button aria-pressed={!override} onClick={()=>assign("",true)}>{auto?.exact?"Usar mockup real de "+supplier:auto?.src?"Usar mockup de referencia":"Automática"}</button>}
   {auto?.src&&<img alt={auto.exact?"Mockup del modelo seleccionado":"Mockup de referencia"+(auto.referenceModel?": "+auto.referenceModel:"")} src={auto.src} referrerPolicy="no-referrer" style={{width:96,height:96,objectFit:"contain"}}/>}
   {choices.map(([src,label])=><button key={src} aria-pressed={src===current} onClick={()=>assign(src,one)}>
    <img alt="" src={imageFor(p,src)} referrerPolicy="no-referrer"/>{label}</button>)}
   <label className="fileButton">{/^(photo|png):/.test(current||"")?"Cambiar foto":"+ Subir foto"}<input hidden type="file" accept="image/*" onChange={e=>{upload(e.target.files[0],one);e.target.value=""}}/></label>
  </div>
 }
 return <main className="storeEdit">
  <header><button disabled={busy} onClick={leave}>← Studio</button><a href="/#shop" target="_blank" rel="noreferrer">Ver Shop ↗</a>
   {data.preview?reconnect:<button className="publishShop" disabled={busy||!dirty} onClick={()=>publish(false)}>Publicar cambios{dirty?" ("+Object.keys(draft).length+")":""}</button>}
   {!data.preview&&<button disabled={busy||!draft[p.id]} onClick={()=>publish(true)}>Publicar solo esta ficha</button>}
   <span role="status">{msg||(dirty?"Borrador sin publicar":"")}</span></header>
  {!data.preview&&<details className="shopOrderPanel"><summary>Ordenar productos del Shop</summary><OrderPanel items={orderProducts} order={data.order} revision={data.revision} scopes={orderScopes} disabled={busy} onSave={saveOrder} onDirty={setOrderDirty} saveLabel="Publicar orden del Shop"/></details>}
  <fieldset disabled={busy} className="editorGrid">
   <div className="editorPreview">
    <label>Producto<select value={p.id} onChange={e=>{pick(e.target.value);select(0);choose("");notify("")}}>
     {data.items.map(i=><option key={i.id} value={i.id}>{draft[i.id]?"• ":""}{i.title}</option>)}
    </select></label>
    <button onClick={refreshGelato}>Actualizar productos de proveedores</button>{data.supplierSyncIncomplete&&<small>No se pudo verificar todo el catálogo. Las fichas guardadas se conservan; reintenta.</small>}
    <div className="site"><div className="fn-grid"><ProductCard catalog={{items:data.items,cards:{...data.cards,...draft}}} key={p.id} p={p} card={card} position={pos} select={i=>{if(!busy){select(i);setSection("views")}}} choice={variant?.id||choice} choose={choose} editor/></div></div>
    <p>{data.preview?"Vista de Gelato":card.hidden?"Oculto en Shop":"Vista previa"}{!data.preview&&" · Pulsa una vista para editarla. La primera será la portada."}</p>
   </div>
   {data.preview?<div className="editorControls"><h1>Productos de Gelato</h1>
    <p role="status">Solo lectura · Las fichas de Studio no están disponibles. Puedes consultar los productos y sus imágenes. Tus borradores locales se conservan.</p>
    <p>Cuando se restablezca el almacenamiento, pulsa «Reintentar conexión» para editar y publicar.</p>
    <h2>Variantes</h2>{p.variants.map(v=><p key={v.id}>{labelOf(v)}</p>)}
   </div>:<div className="editorControls">
    <h1>Editar tienda</h1>
    <div className="editorProductSummary"><strong>{card.title}</strong><span>{card.hidden?"Oculto":card.sale?"A la venta":"Visible sin compra"}{draft[p.id]?" · Borrador":""}</span></div>
    <nav className="editorSections" aria-label="Secciones de edición">{[["details","Ficha"],["prices","Precios y envíos"],["providers","Proveedores"],["views","Fotos y vistas"]].map(([key,label])=><button type="button" key={key} aria-pressed={section===key} onClick={()=>setSection(key)}>{label}</button>)}</nav><ShopGuide section={section}/>
    <section className="editorSection" hidden={section!=="details"}>
    <p>Solo cambia la ficha pública. El diseño de impresión se edita en <a target="_blank" rel="noreferrer" href={supplierUrl}>{supplier} ↗</a>.</p>
    <label>Título<input maxLength={200} value={card.title} onChange={e=>change({title:e.target.value})}/></label>
    {isPrintDesign(p,card)&&!linkedSources.has(p.id)&&<details><summary>Field Notes / Full bleed</summary>{fullVersion?<p>Versión Full bleed vinculada: <button type="button" onClick={()=>{pick(fullVersion.id);select(0);choose('')}}>{printDesignTitle(editingCards[fullVersion.id])} →</button></p>:<><label>Vincular esta versión sin márgenes a<select value={card.fullBleedOf||''} onChange={e=>change(e.target.value?{printDesign:'full',fullBleedOf:e.target.value}:{fullBleedOf:''})}><option value="">Ficha independiente</option>{card.fullBleedOf&&!designTargets.some(i=>i.id===card.fullBleedOf)&&<option value={card.fullBleedOf}>Ficha vinculada no disponible</option>}{designTargets.map(i=><option key={i.id} value={i.id}>{editingCards[i.id].title}</option>)}</select></label><small>Solo vincula un producto que ya se fabrique sin márgenes. Cada diseño mantiene sus archivos, proveedores y precios reales. No cambia la impresión.</small></>}</details>}
    <label>Texto pequeño<input maxLength={200} value={card.description} onChange={e=>change({description:e.target.value})}/></label>
    <ShopPresentationEditor key={p.id} {...{p,card,change,gallery}}/>
    <label><input type="checkbox" checked={!card.hidden} onChange={()=>change({hidden:!card.hidden})}/> Mostrar en Shop</label>
    <label>Fuente del título en Shop<select value={card.shopFont||""} onChange={e=>change({shopFont:e.target.value})}><option value="">Original · Inter</option>{fonts.map(f=><option key={f}>{f}</option>)}</select></label>
    <label><input type="checkbox" checked={!card.mixedCase} onChange={e=>change({mixedCase:!e.target.checked})}/> Mayúsculas</label>
    </section>
    <section className="editorSection" hidden={section!=="prices"}>
    <PriceEditor key={p.id+Object.keys(card.printLinks||{}).join(',')} preferred={variant?.id} publishedCard={data.cards[p.id]} {...{p,card,change,request,busy,lock,notify,mode}}/>
    <details><summary>Precios automáticos · +6 € (toda la tienda)</summary><p>Gelato y Printify: consulta los costes de los 12 países y calcula el precio con un beneficio estimado de 6 €. Solo modifica el borrador.</p><button onClick={()=>quoteAll(false)}>Completar precios de todos los países · +6 €</button>
    <p>Para unificar precios, usa las mismas referencias en cada diseño. El recálculo sustituye también los precios manuales en el borrador cuando hay tarifa. Revisa antes de publicar.</p>
    <button onClick={()=>quoteAll(true)}>Recalcular todos los precios · +6 €</button>
    <button onClick={reducePrices}>Rebajar precios Gelato de España · margen estimado mínimo 6 €</button></details>
    </section>
    <section className="editorSection" hidden={section!=="providers"}>
    <h2>Proveedor y acabados</h2>
    <p>Producto base · <a href={supplierUrl} target="_blank" rel="noreferrer">Editar en {supplier} ↗</a></p>
    {!p.printify&&<details><summary>Comprobar material y modelo · {p.variants.length} variantes</summary>
     <p>Compara las referencias de Gelato para comprobar el material, tamaño y acabado. Si cambias de modelo, revisa las variantes y vuelve a calcular los precios antes de publicar.</p>
     {orderedPaperSizes(p.variants).map(v=><p key={v.id}><strong>{v.title}</strong><br/><small style={{overflowWrap:'anywhere'}}>{v.productUid||'Sin referencia confirmada'}</small></p>)}
    </details>}
    {nativeFrame?<p>Marco de Gelato · {p.variants.length} variantes. Elige una lámina sin marco del mismo diseño para ofrecer las dos opciones en Shop. Los colores y precios del marco se mantienen.</p>:!canLink&&<p>Esta ficha no admite vincular láminas. Edita sus modelos en Fotos y vistas y sus tarifas en Precios y envíos.</p>}
    {!p.printify&&card.frameMode!=="linked"&&card.views.some(v=>v.kind==="Frame")&&<details><summary>Colores del marco</summary>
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
    {canLink&&<LinkedPrintEditor key={p.id} {...{p,card,busy,nativeFrame}} items={data.items} cards={{...data.cards,...draft}} request={request} onImportPrintify={importLinkedPrintify} onLink={connectPrint} onShowOriginal={(finish,v)=>{change({[finish==='Frame'?'showOriginalFrame':'showOriginalPrint']:v,[finish==='Frame'?'originalFrameVariants':'originalPrintVariants']:undefined});choose('')}} onToggleOriginal={(finish,id)=>{const shown=enabled.filter(v=>!isLinkedPrint(v.id)&&(finish==='Frame'||v.id!=='manual-a5')&&!basePrintHidden(card,finish,v.id)).map(v=>v.id);change({[finish==='Frame'?'originalFrameVariants':'originalPrintVariants']:shown.includes(id)?shown.filter(v=>v!==id):[...shown,id]});choose('')}} onToggleLinked={id=>{change({disabled:card.disabled.includes(id)?card.disabled.filter(v=>v!==id):[...card.disabled,id]});choose('')}} onRemove={id=>{if(confirm('¿Desvincular este producto de la ficha? No se borra del proveedor.')){const patch=removePrintLinks(card,id);if(nativeFrame&&!hasLinkedFinish(patch,'Print'))patch.views=card.views.filter(v=>v.kind!=='Print');change(patch);select(0);choose("")}}}/>}
    {Object.keys(card.printLinks||{}).length>0&&<label>Papel y tamaño inicial en Shop<select value={startVariants.some(v=>v.id===card.defaultPrint)?card.defaultPrint:""} onChange={e=>{change({defaultPrint:e.target.value});choose(e.target.value)}}>
     <option value="">Automático · tamaño más pequeño disponible</option>{startVariants.filter(v=>v.id!=="manual-a5").map(v=><option key={v.id} value={v.id}>{labelOf(v)}{!isLinkedPrint(v.id)?" · Papel original":""}</option>)}
    </select></label>}
    </section>
    <section className="editorSection" hidden={section!=="views"}>
    <h2>Vistas de la ficha</h2><p>Elige la foto principal y las demás vistas. Puedes subir PNG transparentes.</p>
    <div className="sourceList">{views.map((v,i)=><button key={i} aria-pressed={pos===i} onClick={()=>select(i)}>{i+1} · {v.label}</button>)}
    <button disabled={views.length>=30} onClick={()=>{change({views:[...views,newView("Mockup","gelato:0","View "+(views.length+1))]});select(views.length)}}>+ Añadir</button></div>
    <div className="sourceList">
     <button disabled={!pos} onClick={()=>move(-1)}>← Antes</button><button disabled={pos===views.length-1} onClick={()=>move(1)}>Después →</button>
     <button disabled={views.length===1} onClick={()=>{change({views:views.filter((_,i)=>i!==pos)});select(Math.max(0,pos-1))}}>Quitar vista</button>
    </div>
    <label>Tipo de vista<select value={view.kind} onChange={e=>{const kind=e.target.value;changeView({kind,label:kind,src:kind==="Mockup"?"gelato:0":p.original?"original":view.src})}}>
     {["Print","Frame","Photograph","Detail","Mockup"].filter(k=>k!=="Frame"||card.frameMode!=="linked"||hasLinkedFinish(card,"Frame")).map(k=><option key={k}>{k}</option>)}
    </select></label>
    <label>Nombre del botón<input maxLength={60} value={view.label} onChange={e=>changeView({label:e.target.value})}/></label>
    {webCopy&&<button onClick={useCopy}>Usar diseño de Studio · {["Frame","Print"].includes(view.kind)?"Print y Frame":view.label}</button>}
    {phoneMode&&<><label>Imagen de esta vista<select value={phoneMode} onChange={e=>{const mode=e.target.value,ref=Object.values(view.models).find(src=>/^(photo|png):/.test(src));changeView({modelMode:mode,...(mode==="reference"&&view.src==="gelato:0"&&ref?{src:ref}:{})})}}><option value="auto">Automática · cambia con el modelo</option><option value="reference">Imagen de referencia · todas las fundas</option></select></label><small>La foto propia de un modelo siempre tiene prioridad. Las vistas de diseño y detalle pueden compartir una imagen.</small></>}
     {(!phoneMode||phoneMode==="reference")&&<><strong>Imagen general de esta vista</strong>{sourcePicker(false)}</>}
    {variant&&p.phone&&<>
     <h2>Foto por modelo</h2>
     <label>Modelo<select value={variant.id} onChange={e=>choose(e.target.value)}>{enabled.map(v=><option key={v.id} value={v.id}>{labelOf(v)}{view.models[v.id]?" ✓":""}</option>)}</select></label>
     <p>{override?"Foto propia":automatic?.exact?"Imagen específica de "+supplier:automatic?.src?"Mockup de referencia"+(automatic.referenceModel?" · "+automatic.referenceModel:""):automatic?"Sin mockup disponible":"Imagen general"}. Elige una imagen para «{view.label}» de {labelOf(variant)}. Si no tienen una foto propia, las demás fundas pueden usar esta vista como referencia.</p>
     {sourcePicker(true)}
     <p>En modo automático se usa el mockup del modelo si existe. En modo referencia se comparte la imagen general o una foto guardada de esta vista.</p>
     <a target="_blank" rel="noreferrer" href={supplierUrl}>Abrir este producto en {supplier}</a>
    </>}
    <details><summary>Variantes visibles · {enabled.length} de {shopVariants(p,card).length}</summary>
     <p>Para añadir otro tamaño, créalo en {supplier} y vuelve a importar el producto si es de Printify.</p>
     {shopVariants(p,card).map(v=><label key={v.id}><input type="checkbox" checked={!card.disabled.includes(v.id)} disabled={enabled.length===1&&enabled[0].id===v.id} onChange={e=>change({disabled:e.target.checked?card.disabled.filter(id=>id!==v.id):[...card.disabled,v.id]})}/> {labelOf(v)}</label>)}
    </details>
    </section>
    <div className="editorFooter">
    <button onClick={()=>{if(confirm("¿Recuperar los valores iniciales de esta ficha?")){change(p.printify?{...defaults(p),printify:card.printify,providers:card.providers,sale:false,views:card.views}:defaults(p));select(0);choose("")}}}>Restablecer ficha</button>
    <button disabled={!draft[p.id]} onClick={()=>{const next={...draft};delete next[p.id];update(next);select(0);choose("");notify("")}}>Descartar cambios de esta ficha</button></div>
   </div>}
  </fieldset>
 </main>
}

function LinkedPrintEditor({nativeFrame,p,card,items,cards,busy,onLink,onRemove,onShowOriginal,onToggleOriginal,onToggleLinked,request,onImportPrintify}){
 const linked=Object.entries(linkedPrints(card)),used=linkedProductIds(Object.fromEntries(Object.entries(cards).filter(([id])=>id!==p.id)))
 const [finish,setFinish]=useState("Print"),[supplier,setSupplier]=useState("Gelato"),[selected,select]=useState(''),[label,setLabel]=useState('')
 const [remoteShops,setRemoteShops]=useState([]),[remoteShop,setRemoteShop]=useState(''),[remoteItems,setRemoteItems]=useState([]),[remoteItem,setRemoteItem]=useState(''),[remoteBusy,setRemoteBusy]=useState(false),[remoteNote,setRemoteNote]=useState('')
 async function loadShops(){
  setRemoteBusy(true);setRemoteNote('Consultando tiendas de Printify.')
  try{const r=await request({action:'supplierList',provider:'Printify'});if(r.error)throw Error(r.error);setRemoteShops(r.shops||[]);setRemoteNote('Elige tu tienda de Printify.')}catch(e){setRemoteNote(e.message)}finally{setRemoteBusy(false)}
 }
 async function loadProducts(shop){
  setRemoteShop(shop);setRemoteItem('');setRemoteItems([]);if(!shop)return
  setRemoteBusy(true);setRemoteNote('Consultando productos.')
  try{const r=await request({action:'supplierList',provider:'Printify',shop});if(r.error)throw Error(r.error);setRemoteItems(r.models||[]);setRemoteNote(r.models?.length?'Elige el producto con el diseño y acabado correctos.':'No se encontraron productos.')}catch(e){setRemoteNote(e.message)}finally{setRemoteBusy(false)}
 }
 async function fetchSource(){
  const item=await onImportPrintify(remoteShop,remoteItem)
  if(item){if(item.phone){setRemoteNote('Este producto es una funda, no una lámina.');return}if(used.has(item.id)||linked.some(([,l])=>l.productId===item.id)){setRemoteNote('Ese producto ya está vinculado.');return}select(item.id);setLabel(item.title);setRemoteNote('Producto listo para vincular.')}
 }
 const candidates=items.filter(i=>i.id!==p.id&&!i.phone&&!used.has(i.id)&&!linked.some(([,l])=>l.productId===i.id)&&(supplier==="Printify"?i.printify:!i.printify&&i.variants.some(v=>isGelatoFinish(v.productUid,finish))))
 const source=candidates.find(i=>i.id===selected),available=source?.variants.filter(v=>source.printify||v.connectionStatus==='connected'&&isGelatoFinish(v.productUid,finish))||[]
 const groups=[...new Set(linked.map(([,l])=>l.productId))]
 const originals=k=>shopVariants(p,card).filter(v=>!isLinkedPrint(v.id)&&!card.disabled.includes(v.id)&&(k==="Frame"||v.id!=="manual-a5"))
 return <section className="priceBox pricingStudio"><h2>Proveedor de las láminas y marcos</h2>
 <p>Vincula un producto real de Gelato o Printify al acabado de esta ficha. Usa el mismo diseño y comprueba el acabado en el proveedor. Los clientes no verán fichas duplicadas.</p>
 {card.frameMode==="linked"&&!hasLinkedFinish(card,"Frame")&&<p>Esta ficha vende solo la lámina. Para ofrecer un marco, vincula un producto con marco real de Gelato o Printify.</p>}
 {["Print","Frame"].filter(k=>card.views.some(v=>v.kind===k)).map(k=><div key={k}><strong>{k==="Print"?"Lámina sin marco":"Lámina con marco"}</strong>
 {hasLinkedFinish(card,k)?(nativeFrame?<p>Solo se ofrecen las láminas vinculadas aquí.</p>:k==="Frame"&&card.frameMode==="linked"?<p>Solo se ofrecen las variantes con marco del proveedor vinculado.</p>:<><label><input type="checkbox" checked={originals(k).every(v=>!basePrintHidden(card,k,v.id))} onChange={e=>onShowOriginal(k,e.target.checked)}/> Mantener todas las opciones originales de Gelato</label><details><summary>Elegir tamaños originales por separado</summary>{originals(k).map(v=><label key={v.id}><input type="checkbox" checked={!basePrintHidden(card,k,v.id)} onChange={()=>onToggleOriginal(k,v.id)}/> {labelOf(v)}</label>)}</details></>):<p>Proveedor original de Gelato.</p>}
 {groups.filter(id=>linked.some(([,l])=>l.productId===id&&(l.finish||"Print")===k)).map(id=><div key={id}><strong>{linked.find(([,l])=>l.productId===id)?.[1]?.provider||"Gelato"} · {items.find(i=>i.id===id)?.title||'Producto vinculado'}</strong><div>{linked.filter(([,l])=>l.productId===id).map(([v,l])=><label key={v}><input type="checkbox" checked={!card.disabled.includes(v)} onChange={()=>onToggleLinked(v)}/> {l.title}</label>)}</div><button disabled={busy} onClick={()=>onRemove(id)}>Desvincular de esta ficha</button></div>)}</div>)}
 <label>Acabado a añadir o sustituir<select value={finish} onChange={e=>{setFinish(e.target.value);select('');setLabel('')}}>{(nativeFrame?["Print"]:["Print","Frame"]).map(k=><option key={k} value={k}>{k==="Print"?"Lámina sin marco":"Lámina con marco"}</option>)}</select></label>
 <label>Nuevo proveedor<select value={supplier} onChange={e=>{setSupplier(e.target.value);select('');setLabel('')}}><option>Gelato</option><option>Printify</option></select></label>
 <label>Producto real del proveedor<select value={source?.id||''} onChange={e=>{select(e.target.value);const item=candidates.find(i=>i.id===e.target.value);setLabel(item?.title||'')}}><option value="">Selecciona un producto</option>{candidates.map(i=><option key={i.id} value={i.id}>{i.title}{!i.printify&&i.status!=='active'?' · Pendiente en Gelato':''}</option>)}</select></label>
 {supplier==="Printify"&&<details><summary>Importar otro producto de Printify sin mostrarlo en Shop</summary>
  <button type="button" disabled={busy||remoteBusy} onClick={loadShops}>Consultar tiendas de Printify</button>
  {remoteShops.length>0&&<label>Tienda de Printify<select disabled={remoteBusy} value={remoteShop} onChange={e=>loadProducts(e.target.value)}><option value="">Selecciona la tienda</option>{remoteShops.map(i=><option key={i.id} value={String(i.id)}>{i.name}</option>)}</select></label>}
  {remoteItems.length>0&&<label>Producto de Printify<select value={remoteItem} onChange={e=>setRemoteItem(e.target.value)}><option value="">Selecciona el producto</option>{remoteItems.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select></label>}
  <button disabled={busy||remoteBusy||!remoteItem} onClick={fetchSource}>Importar para vincular</button><p role="status">{remoteNote}</p>
  </details>}
 <label>Nombre del acabado en la tienda<input maxLength={70} value={label} onChange={e=>setLabel(e.target.value)} placeholder="Matte paper / Wooden frame"/></label>
 {source&&<p>{source.printify||source.status==='active'?available.length+' variantes del producto.':'Se puede activar el producto existente en Gelato sin pedidos ni cobros.'}</p>}
 <button disabled={busy||!source||(!source.printify&&source.status==='active'&&!available.length)||!label.trim()} onClick={()=>onLink(source,label,finish)}>{source&&!source.printify&&source.status!=='active'?'Activar, vincular y calcular precios · +6 €':'Vincular y calcular precios · +6 €'}</button>
 <small>Las opciones originales del acabado se ocultan al vincular una alternativa, pero conservan sus precios. Puedes recuperarlas con la casilla anterior. Solo se calculan precios con tarifas verificadas.</small></section>
}
