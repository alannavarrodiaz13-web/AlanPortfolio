import {useEffect,useRef,useState} from 'react'
import {selectedTemplateVariants,validTemplateId,areaKey} from './gelatoTemplates.js'
import {recommendedPrice} from './priceMath.js'
import {printMetrics} from './printResolution.js'
import {variantSlot,restoreModel,defaultTemplateVariants,makeModel,templateIdFromInput} from './gelatoModels.js'
const eur=n=>Number.isFinite(n)?(n/100).toFixed(2)+' €':'-'
export default function GelatoSetup({request,active,disabled,defaultKind,selection,onChange,onArea,sourcePixels,format,vertical,zoom,quality,metricsOptions,scope,metricsForArea}){
 const [chosen,setChosen]=useState(null),[input,setInput]=useState(''),[plan,setPlan]=useState(null),[loadedRevision,setLoadedRevision]=useState(''),[ids,setIds]=useState([]),[rates,setRates]=useState({}),[working,setWorking]=useState(false),[note,setNote]=useState('')
 const seq=useRef(0),libraryBusy=useRef(false),syncTime=useRef(0)
 const [library,setLibrary]=useState(null),[syncing,setSyncing]=useState(false),[libraryError,setLibraryError]=useState(''),[modelNote,message]=useState('')
 const [saving,setSaving]=useState(false),[comparison,setComparison]=useState([])
 const options=library?.templates||[],models=library?.models||{}
 const verticalPaper=defaultKind==='portrait'||vertical
 const paperSlot=verticalPaper?'PrintVertical':'Print',frameSlot=verticalPaper?'FrameVertical':'Frame'
 const allButtons=[[paperSlot,'Lámina'],[frameSlot,'Marco'],['Tote','Tote'],['Case','Funda']]
 const buttons=scope?allButtons.filter(([slot])=>slot===(scope==='Frame'?frameSlot:paperSlot)):allButtons
 const eligibleOptions=scope?options.filter(t=>t.slots.includes(scope==='Frame'?frameSlot:paperSlot)&&t.compatible>0):options
 const initial=scope?(scope==='Frame'?frameSlot:paperSlot):defaultKind==='landscape'||defaultKind==='portrait'?paperSlot:defaultKind
 const activeButton=buttons.find(([slot])=>slot===(chosen??initial))
 const category=scope?(scope==='Frame'?frameSlot:paperSlot):activeButton?.[0]
 const candidates=category?options.filter(t=>t.slots.includes(category)&&t.compatible>0):[]
 const preferred=candidates.find(t=>t.id===models[category]?.id)
 const current=scope&&chosen===''?'':eligibleOptions.some(t=>t.id===chosen)?chosen:category?(preferred?.id||(candidates.length===1?candidates[0].id:'')):(eligibleOptions.some(t=>t.id===chosen)?chosen:'')
 const revision=options.find(t=>t.id===current)?.revision||''
 const [filter,setFilter]=useState('')
 const matches=v=>!filter||v.title.toLowerCase().includes(filter.trim().toLowerCase())
 function optionName(t){return t.name+(options.filter(o=>o.name===t.name).length>1?' · '+t.id.slice(0,8):'')+(t.compatible?'':' · revisar diseño')}
 async function syncLibrary(){
  if(libraryBusy.current)return
  libraryBusy.current=true;setSyncing(true);setLibraryError('')
  try{
   const next=await request({action:'gelatoTemplateLibrary'})
   if(!Array.isArray(next.templates))throw Error('Gelato no devolvió la biblioteca.')
   setLibrary(next);syncTime.current=Date.now();return next
  }catch(e){setLibraryError(e.message||'No se pudo consultar la biblioteca.')}
  finally{libraryBusy.current=false;setSyncing(false)}
 }
 const autoSync=useRef(null)
 autoSync.current=()=>{if(active&&!disabled&&!working&&!saving&&Date.now()-syncTime.current>2000)syncLibrary()}
 useEffect(()=>{
  if(!active)return
  autoSync.current()
  const resume=()=>{if(document.visibilityState==='visible')autoSync.current()}
  window.addEventListener('focus',resume);document.addEventListener('visibilitychange',resume)
  const timer=setInterval(resume,120000)
  return()=>{clearInterval(timer);window.removeEventListener('focus',resume);document.removeEventListener('visibilitychange',resume)}
 },[active,disabled])
 // A changed or removed template invalidates the previously loaded variants.
 async function consult(id,desiredSlot=category){
  setFilter('');const n=++seq.current;onChange(null);onArea(null);setPlan(null);setLoadedRevision('');setIds([]);setRates({});setNote('')
  if(!validTemplateId(id)){setWorking(false);return}
  setWorking(true);setNote('Consultando la plantilla real en Gelato.')
  try{
   const next=await request({action:'gelatoTemplateInfo',templateId:id});if(seq.current!==n)return
   if(next.variants.some(v=>['Print','Frame'].includes(v.finish))){
    const size=v=>v.compatible?v.width*v.height:Infinity
    next.variants=[...next.variants].sort((a,b)=>size(a)-size(b)||a.title.localeCompare(b.title,'es'))
   }
   const defaults=defaultTemplateVariants(next,desiredSlot||paperSlot)
   const slot=variantSlot(defaults[0])
   const restored=restoreModel(models[slot],next)
   if(restored&&!restored.length)message('Gelato ha cambiado las variantes del modelo guardado. Revisa la selección actual.')
   const selected=restored?.length?restored:defaults
   setPlan(next);setLoadedRevision(revision);setIds(selected.map(v=>v.id))
   if(selected.length)onArea(selected.find(v=>Math.abs(Math.min(v.width,v.height)-218)<1)||selected[0])
   setNote(next.variants.length+' variantes en Gelato. '+(selected.length?'Selecciona las que quieras vender.':'Añade una capa de imagen compatible en Gelato para poder imprimir.'))
  }catch(e){if(seq.current===n)setNote(e.message||'No se pudo consultar la plantilla.')}
  finally{if(seq.current===n)setWorking(false)}
 }
 useEffect(()=>{if(current)consult(current);else{onChange(null);onArea(null);setPlan(null);setLoadedRevision('');setIds([]);setRates({});setNote('');setWorking(false)}return()=>{seq.current++}},[current,revision,category])
 let selected=[],error=''
 if(plan)try{selected=selectedTemplateVariants(plan,ids)}catch(e){error=e.message}
 useEffect(()=>{onChange(plan?.id===current&&loadedRevision===revision&&selected.length&&(!scope||selected.every(v=>variantSlot(v)===category))&&!working&&!syncing&&!saving&&!libraryError?{valid:true,id:plan.id,variants:selected,finish:selected[0].finish,quotes:rates}:null)},[plan,ids,working,rates,current,loadedRevision,revision,syncing,saving,libraryError])
 async function cost(){
  if(!selected.length)return
  const n=++seq.current;setRates({});setWorking(true);setNote('Consultando costes de fabricación y envío a España.')
  try{const r=await request({action:'gelatoTemplateRates',templateId:plan.id,ids});if(n===seq.current){setRates(r.quotes||{});setNote(Object.keys(r.quotes||{}).length+' de '+ids.length+' variantes con tarifa para España. Solo se calculan precios con costes verificados.')}}
  catch(e){if(n===seq.current)setNote(e.message)}finally{if(n===seq.current)setWorking(false)}
 }
 useEffect(()=>{if(!plan||!selected.length)return;const n=seq.current;const timer=setTimeout(()=>{if(seq.current===n)cost()},400);return()=>clearTimeout(timer)},[plan,ids])
 const group=plan?.variants.find(v=>ids.includes(v.id))
 const slot=variantSlot(group||plan?.variants.find(v=>v.compatible))
 const preset=models[slot]
 async function saveModel(reset){
  setSaving(true)
  try{
   if(!reset)makeModel(slot,plan,ids)
   const {model}=await request({action:'saveGelatoModel',slot,templateId:reset?null:plan.id,ids})
   setLibrary(prev=>({...prev,models:{...prev.models,[slot]:model}}))
   setChosen(plan.id)
   message(reset?'Modelo habitual eliminado. Puedes elegir cualquier plantilla actual.':'Modelo guardado para futuros diseños en todos tus dispositivos. Los productos publicados no cambian.')
  }catch(e){message(e.message)}finally{setSaving(false)}
 }
 async function importTemplate(value=input){
  const id=templateIdFromInput(value)
  if(!id){message('Pega el ID de la plantilla o su enlace de edición de Gelato.');return}
  setSaving(true);message('')
  try{
   const {template}=await request({action:'gelatoRegisterTemplate',templateId:id})
   // A registered template is checked again with the rest of the library.
   const next=await syncLibrary()
   if(!next?.templates.some(t=>t.id===template.id))throw Error('Gelato no confirmó la plantilla en la biblioteca. Actualiza la lista.')
   setChosen(template.id);setInput('');message('Plantilla añadida y disponible en todos tus dispositivos.')
  }catch(e){message(e.message)}finally{setSaving(false)}
 }
 async function pasteTemplate(){
  try{const value=await navigator.clipboard.readText();if(!templateIdFromInput(value))throw Error();await importTemplate(value)}
  catch{message('Pega el ID o el enlace en el campo de abajo.')}
 }
 const quoted=selected.filter(v=>rates[v.id])
 const cheapest=quoted.slice().sort((a,b)=>(rates[a.id].base+rates[a.id].shipping)-(rates[b.id].base+rates[b.id].shipping))[0]
 const days=q=>q?.delivery? q.delivery.min+'–'+q.delivery.max+' días estimados':'Plazo sin confirmar'
 function toggle(v){if(!ids.includes(v.id))onArea(v);else onArea(selected.find(other=>other.id!==v.id)||null);setRates({});setIds(prev=>prev.includes(v.id)?prev.filter(id=>id!==v.id):[...prev,v.id])}
 return <div className="studioPublishChecklist gelatoSetup">
  <h3>{scope==='Print'?'Lámina sin marco · Gelato':scope==='Frame'?'Lámina con marco · Gelato':'1 · Modelo de fabricación de Gelato'}</h3>
  <div className="fnGuide">
   <strong>Plantillas de Gelato</strong>
   <p role="status">{syncing?'Actualizando tu biblioteca…':libraryError?libraryError:library?options.length+' plantillas verificadas'+(library.failed?' · '+library.failed+' sin confirmar':'')+(library.mode==='live'?' · lista sincronizada':' · IDs registrados y verificados'):'Abre esta sección para consultar Gelato.'}</p>
   <button type="button" disabled={disabled||saving||working||syncing} onClick={syncLibrary}>Actualizar plantillas</button>
   {' '}<a href="https://dashboard.gelato.com/templates/list" target="_blank" rel="noopener noreferrer">Abrir en Gelato ↗</a>
   {library?.mode==='registered'&&<small>Gelato permite verificar plantillas por ID, pero no devuelve una lista completa. Las eliminadas desaparecen al actualizar. Para una nueva, copia su ID en Gelato y añádelo una vez aquí.</small>}
   {library?.mode==='live'&&<small>Las altas, cambios y bajas de Gelato se consultan al abrir esta sección, al volver a Studio y automáticamente cada dos minutos.</small>}
  </div>
  <div hidden={!!scope} role="group" aria-label="Tipo de producto de Gelato" style={{display:'flex',gap:8,flexWrap:'wrap'}}>{buttons.map(([key,label])=>{
   const available=options.filter(t=>t.slots.includes(key)&&t.compatible>0)
   const selected=key===category||!!current&&options.find(t=>t.id===current)?.slots.includes(key)
   return <button type="button" key={key} disabled={disabled||saving||syncing||!available.length} aria-pressed={selected} title={available.length?'':'No hay una plantilla compatible de este tipo en Gelato'} style={selected?{background:"#293b32",color:"#fff",borderColor:"#293b32"}:undefined} onClick={()=>setChosen(selected?'':key)}>{label}</button>
  })}</div>
  {scope&&library&&!eligibleOptions.length&&<p>No hay una plantilla de este acabado y orientación. Créala en Gelato y añade su ID.</p>}
  {category&&candidates.length>1&&!current&&<small>Hay varias plantillas de este tipo. Elige la que prefieras.</small>}
  <label>Plantilla de producto<select disabled={disabled||saving||syncing||!library||!!libraryError} value={current} onChange={e=>setChosen(e.target.value)}><option value="">Sin plantilla · elige una opción</option>{eligibleOptions.map(o=><option key={o.id} value={o.id}>{optionName(o)}</option>)}</select></label>
  <details open={library?.mode==='registered'&&!options.length||undefined}><summary>Añadir plantilla por ID o enlace</summary>
   <p>Crea la plantilla en Gelato, activa sus variantes y guarda una capa de imagen. En el menú de la plantilla pulsa Copiar ID de plantilla. Pégalo aquí.</p>
   <button type="button" disabled={disabled||working||saving||syncing} onClick={pasteTemplate}>Pegar desde el portapapeles</button>
   <label>ID o enlace de plantilla<input value={input} onChange={e=>setInput(e.target.value)} placeholder="ID o enlace de edición de Gelato" disabled={disabled||working||saving||syncing}/></label>
   <button type="button" disabled={disabled||working||saving||syncing||!templateIdFromInput(input)} onClick={()=>importTemplate()}>Añadir plantilla</button>
  </details>
  {modelNote&&<p role="status">{modelNote}</p>}
  {current&&<button type="button" disabled={disabled||working||syncing||saving} onClick={()=>consult(current)}>Actualizar plantilla seleccionada</button>}
  <p role="status">{note}</p>
  {!working&&!plan&&current&&note&&<div className="fnGuide">
   <strong>Revisa la plantilla</strong><p>Comprueba en Gelato que la plantilla exista, tenga variantes y una capa de imagen por variante. Guarda los cambios y pulsa Actualizar plantillas.</p>
   <small>Tu diseño sigue aquí. No se ha creado ningún producto.</small>
  </div>}
  {plan&&<><h3>2 · Variantes y precios</h3><p><strong>{plan.name}</strong> · {ids.length} seleccionadas · {new Set(selected.map(areaKey)).size} archivos de impresión.</p>
  {slot&&<details className="fnGuide"><summary>Modelo habitual · {buttons.find(b=>b[0]===slot)?.[1]} {slot.endsWith('Vertical')?'vertical':''}</summary>
   <p>{preset?preset.name+' · '+preset.variants.length+' variantes guardadas':'Selecciona y guarda las variantes que quieras reutilizar.'}</p>
   <p>Elige otra plantilla o marca las variantes que quieras repetir. Guarda solo si quieres que se usen en los próximos diseños. Puedes cambiar cada producto antes de publicarlo.</p>
   <button type="button" disabled={saving||disabled||working||!selected.length} onClick={()=>saveModel(false)}>Guardar este modelo y sus variantes</button>
   {preset&&<button type="button" disabled={saving||disabled||working} onClick={()=>saveModel(true)}>Quitar modelo habitual</button>}
  </details>}
  {cheapest&&<div className="fnGuide"><strong>España · {quoted.length} de {selected.length} tarifas verificadas</strong>
   <p>Menor coste de la selección · {cheapest.title} · {eur(rates[cheapest.id].base+rates[cheapest.id].shipping)} con envío · {days(rates[cheapest.id])}</p>
   <button type="button" onClick={()=>setComparison(quoted.map(v=>({title:v.title,name:plan.name,q:rates[v.id]})))}>Recordar estas tarifas para comparar</button>
  </div>}
  {comparison.length>0&&<details open><summary>Comparar con {comparison[0].name} · España</summary>
   <small>Fabricación y envío estándar de una unidad. Compara la misma medida y acabado antes de elegir.</small>
   {comparison.map((row,i)=><p key={i}>{row.title} · {eur(row.q.base+row.q.shipping)} · {days(row.q)}</p>)}
   <button type="button" onClick={()=>setComparison([])}>Cerrar comparación</button></details>}
  {plan.variants.length===1&&<p role="alert">Esta plantilla contiene una sola variante. Para crear varios tamaños, prepara una plantilla que los incluya en Gelato. No se inventan tamaños.</p>}
  {plan.variants.length>4&&<><label>Filtrar variantes sin cambiar la selección<input type="search" value={filter} placeholder="Ej. Black, 30x45, Horizontal" onChange={e=>setFilter(e.target.value)}/></label>
  <small>{plan.variants.filter(matches).length} visibles · {ids.length} seleccionadas en total</small>
  <button type="button" disabled={disabled||working||!ids.length} onClick={()=>{setRates({});setIds([]);onArea(null)}}>Quitar toda la selección</button></>}
  <div className="gelatoVariants" style={{maxHeight:'55vh',overflowY:'auto'}}>{plan.variants.filter(matches).map(v=>{const q=rates[v.id],m=sourcePixels&&v.compatible?(metricsForArea?metricsForArea(v):printMetrics(format,vertical,...sourcePixels,zoom,quality,{...metricsOptions,area:v,paper:v.finish!=='Other'})):null;return <div key={v.id} className="gelatoVariant"><label className="printPositionChoice"><input type="checkbox" checked={ids.includes(v.id)} disabled={disabled||working||!v.compatible||!!scope&&variantSlot(v)!==category||!!group&&(v.finish!==group.finish||v.area!==group.area||v.finish!=='Other'&&variantSlot(v)!==variantSlot(group))} onChange={()=>toggle(v)}/><span><strong>{v.title}</strong><small>{v.finish==='Print'?'Sin marco':v.finish==='Frame'?'Con marco':'Otro producto'}{v.compatible?' · '+Number(v.width.toFixed(1))+' × '+Number(v.height.toFixed(1))+' mm':' · Zona incompatible'}</small>{m&&<small>{Math.floor(m.effectiveDpi)} ppp reales</small>}</span></label>{v.compatible&&<button type="button" disabled={disabled||working} onClick={()=>onArea(v)}>Ver encuadre</button>}{q&&<small>Fabricación {eur(q.base)} · envío {eur(q.shipping)} · {days(q)} · venta orientativa <strong>{eur(recommendedPrice(q,"ES",600,undefined,selected.map(v=>rates[v.id])))}</strong></small>}{!working&&ids.includes(v.id)&&!q&&<small>Sin tarifa confirmada en España</small>}<details><summary>Referencia real del proveedor</summary><small style={{overflowWrap:'anywhere'}}>{v.uid}</small></details></div>})}</div>
  {error&&ids.length>0&&<p role="alert">{error}</p>}
  <button type="button" disabled={disabled||working||!selected.length} onClick={cost}>Consultar costes y precio estimado en España</button><small>La venta incluye envío, margen objetivo de 6 €, IVA estimado del 21 % y comisión estimada de Stripe. El importe de fabricación no es el precio final. En España se aplica el precio común de los modelos habituales de 170 g, tote y funda cuando hay tarifa confirmada. Si sube el coste, se ajusta para conservar el margen. El resto de países se calcula al crear el producto.</small>
  </>}
 </div>
}
