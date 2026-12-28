import {useEffect,useRef,useState} from 'react'
import {gelatoTemplateIds,selectedTemplateVariants,validTemplateId,areaKey} from './gelatoTemplates.js'
import {readGelatoTemplates,saveGelatoTemplates} from './designPresets.js'
import {recommendedPrice} from './priceMath.js'
import {printMetrics} from './printResolution.js'
import {modelSlot,restoreModel,standardSizes,makeModel} from './gelatoModels.js'
const paperId='ca5213e0-dbf1-4093-a10d-ce3d83ca9331'
const frameId='e8960e3b-3de3-4d8c-8695-8522b7f9c6db'
const builtIns=[{id:paperId,name:'Lámina · Semi-Glossy Paper Poster · Horizontal'},{id:frameId,name:'Marco de madera · Semi-Glossy · 4 acabados'},...Object.entries(gelatoTemplateIds).map(([kind,id])=>({id,name:({landscape:'Lámina museo · A4 horizontal',portrait:'Lámina museo · vertical',Tote:'Tote · Classic Tote Bag',Case:'Funda · Tough Case'})[kind]}))]
const eur=n=>Number.isFinite(n)?(n/100).toFixed(2)+' €':'—'
export default function GelatoSetup({request,disabled,defaultKind,selection,onChange,onArea,sourcePixels,format,vertical,zoom,quality,metricsOptions}){
 const [saved,setSaved]=useState(readGelatoTemplates),[chosen,setChosen]=useState(null),[input,setInput]=useState(''),[plan,setPlan]=useState(null),[ids,setIds]=useState([]),[rates,setRates]=useState({}),[working,setWorking]=useState(false),[note,setNote]=useState('')
 const seq=useRef(0)
 const options=[...builtIns,...saved.filter(s=>!builtIns.some(b=>b.id===s.id)),...(plan&&!builtIns.some(b=>b.id===plan.id)&&!saved.some(b=>b.id===plan.id)?[{id:plan.id,name:plan.name}]:[])]
 const [models,setModels]=useState(null),[modelNote,message]=useState('Cargando tus modelos de Gelato…')
 const [saving,setSaving]=useState(false)
 const [resetKey,refresh]=useState(0)
 const [comparison,setComparison]=useState([])
 const verticalPaper=defaultKind==='portrait'||vertical
 const paperSlot=verticalPaper?'PrintVertical':'Print',frameSlot=verticalPaper?'FrameVertical':'Frame'
 const buttons=[[paperSlot,'Lámina',verticalPaper?gelatoTemplateIds.portrait:paperId],[frameSlot,'Marco',frameId],['Tote','Tote',gelatoTemplateIds.Tote],['Case','Funda',gelatoTemplateIds.Case]]
 const initial=defaultKind==='landscape'||defaultKind==='portrait'?paperSlot:defaultKind
 const active=buttons.find(([slot])=>slot===(chosen??initial))
 const current=models===null?'':active?(models[active[0]]?.id||active[2]):chosen||''
 useEffect(()=>{let alive=true
  request({action:'gelatoModels'}).then(r=>{if(alive){setModels(r.models||{});message('')}}).catch(()=>{if(alive){setModels({});message('No se pudieron leer tus preferencias. Se muestran las plantillas iniciales.')}})
  return()=>{alive=false}
 },[])
 const [filter,setFilter]=useState('')
 const matches=v=>!filter||v.title.toLowerCase().includes(filter.trim().toLowerCase())
 const sameDirection=v=>vertical?v.height>=v.width:v.width>=v.height
 // Read-only lookup. Invalidate previous selection immediately so an old template
 // cannot be published while a new one is being fetched.
 async function consult(id){
  setFilter("");const n=++seq.current;onChange(null);onArea(null);setPlan(null);setIds([]);setRates({});setNote('')
  if(!validTemplateId(id)){setWorking(false);setNote('Introduce el ID de una plantilla de Gelato.');return}
  setWorking(true);setNote('Consultando la plantilla real en Gelato.')
  try{
   const next=await request({action:'gelatoTemplateInfo',templateId:id});if(seq.current!==n)return
   if(id===frameId||id===paperId){
    const size=v=>v.compatible?v.width*v.height:Infinity
    next.variants=[...next.variants].sort((a,b)=>size(a)-size(b)||b.width-a.width||a.title.localeCompare(b.title,'es'))
   }
   const first=next.variants.find(v=>v.compatible&&sameDirection(v))||next.variants.find(v=>v.compatible)
   const eligible=first?next.variants.filter(v=>v.compatible&&v.finish===first.finish&&v.area===first.area):[]
   const slot=modelSlot(first,verticalPaper)
   const restored=restoreModel(models?.[slot],next)
   const defaults=restored??(id===frameId||id===paperId?standardSizes(eligible,verticalPaper):eligible)
   if(restored&&!restored.length)message('Gelato ha cambiado el modelo guardado. Revisa las variantes antes de volver a guardarlo.')
   const all=defaults.map(v=>v.id)
   setPlan(next);setIds(all);if(all.length)onArea(defaults.find(v=>Math.abs(Math.min(v.width,v.height)-218)<1)||defaults[0])
   if(!options.some(o=>o.id===id)){const list=[...saved,{id,name:next.name}];if(saveGelatoTemplates(list))setSaved(list)}
   setNote(id===frameId?next.variants.length+" variantes. Elige los marcos que quieras vender. Revisa orientación, medida, color y montaje.":next.variants.length+' variantes en esta plantilla. Selecciona las que quieras vender. Si aparece solo una medida, esta es la única que contiene la plantilla.')
  }catch(e){if(seq.current===n)setNote(e.message||'No se pudo consultar la plantilla.')}
  finally{if(seq.current===n)setWorking(false)}
 }
 useEffect(()=>{if(current)consult(current);else{onChange(null);onArea(null);setPlan(null);setIds([]);setRates({});setNote('');setWorking(false)}return()=>{seq.current++}},[current,verticalPaper,resetKey])
 let selected=[],error=''
 if(plan)try{selected=selectedTemplateVariants(plan,ids)}catch(e){error=e.message}
 useEffect(()=>{onChange(plan&&selected.length&&!working?{valid:true,id:plan.id,variants:selected,finish:selected[0].finish,quotes:rates}:null)},[plan,ids,working,rates])
 async function cost(){
  if(!selected.length)return
  const n=++seq.current;setRates({});setWorking(true);setNote('Consultando costes de fabricación y envío a España.')
  try{const r=await request({action:'gelatoTemplateRates',templateId:plan.id,ids});if(n===seq.current){setRates(r.quotes||{});setNote(Object.keys(r.quotes||{}).length+' de '+ids.length+' variantes con tarifa para España. Solo se calculan precios con costes verificados.')}}
  catch(e){if(n===seq.current)setNote(e.message)}finally{if(n===seq.current)setWorking(false)}
 }
 useEffect(()=>{if(!plan||!selected.length)return;const n=seq.current;const timer=setTimeout(()=>{if(seq.current===n)cost()},400);return()=>clearTimeout(timer)},[plan,ids])
 const group=plan?.variants.find(v=>ids.includes(v.id))
 const slot=modelSlot(group||plan?.variants.find(v=>v.compatible),verticalPaper)
 const preset=models?.[slot]
 async function saveModel(reset){
  setSaving(true)
  try{
   if(!reset)makeModel(slot,plan,ids)
   const {model}=await request({action:'saveGelatoModel',slot,templateId:reset?null:plan.id,ids})
   setModels(prev=>({...prev,[slot]:model}))
   setChosen(slot)
   if(reset)refresh(v=>v+1)
   message(reset?'Modelo inicial restaurado. Pulsa de nuevo la categoría.':'Modelo guardado para futuros diseños en todos tus dispositivos. Los productos publicados no cambian.')
  }catch(e){message(e.message)}finally{setSaving(false)}
 }
 const quoted=selected.filter(v=>rates[v.id])
 const cheapest=quoted.slice().sort((a,b)=>(rates[a.id].base+rates[a.id].shipping)-(rates[b.id].base+rates[b.id].shipping))[0]
 const days=q=>q?.delivery? q.delivery.min+'–'+q.delivery.max+' días estimados':'Plazo sin confirmar'
 function toggle(v){if(!ids.includes(v.id))onArea(v);else onArea(selected.find(other=>other.id!==v.id)||null);setRates({});setIds(prev=>prev.includes(v.id)?prev.filter(id=>id!==v.id):[...prev,v.id])}
 return <div className="studioPublishChecklist gelatoSetup">
  <h3>1 · Modelo de fabricación de Gelato</h3>
  <div role="group" aria-label="Tipo de producto de Gelato" style={{display:'flex',gap:8,flexWrap:'wrap'}}>{buttons.map(([key,label,id])=>{
   const selected=current===(models?.[key]?.id||id)
   return <button type="button" key={key} disabled={disabled||saving||!models} aria-pressed={selected} style={selected?{background:"#293b32",color:"#fff",borderColor:"#293b32"}:undefined} onClick={()=>{setChosen(selected?'':key)}}>{label}</button>
  })}</div>
  <small role="status">{modelNote}</small>
  <small>Pulsa de nuevo el tipo seleccionado para quitar la plantilla y conservar tu diseño.</small>
  <label>Plantilla de producto<select disabled={disabled||saving||!models} value={options.some(o=>o.id===current)?current:''} onChange={e=>{setChosen(e.target.value);if(!e.target.value)onChange(null)}}><option value="">Sin plantilla · elige una opción</option>{options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
  <details><summary>Añadir plantilla de Gelato (papel, marco, taza, camiseta...)</summary>
   <p>En Gelato, en Templates, crea una plantilla con el material que quieres vender (por ejemplo, papel mate económico), activa TODOS los tamaños y colores deseados, selecciona mockups y deja una zona de imagen por variante. Copia su ID, pégalo aquí y quedará guardada en este navegador. Crea otra plantilla para el marco. Se hace una sola vez.</p>
   <a href="https://dashboard.gelato.com/templates/list" target="_blank" rel="noreferrer">Abrir Gelato → Templates</a>
   <label>ID de plantilla<input value={input} onChange={e=>setInput(e.target.value)} placeholder="ID de Gelato" disabled={disabled||working}/></label>
   <button type="button" disabled={disabled||working||!validTemplateId(input.trim())} onClick={()=>{const id=input.trim();if(id===current)consult(id);else setChosen(id)}}>Consultar y guardar plantilla</button>
  </details>
  {current&&<button type="button" disabled={disabled||working} onClick={()=>consult(current)}>Actualizar plantilla</button>}
  <p role="status">{note}</p>
  {!working&&!plan&&current&&note.includes('sin variantes')&&<div className="fnGuide">
   <strong>{current===frameId?'Marco · 4 acabados':options.find(o=>o.id===current)?.name} · Revisa la plantilla</strong>
   <ol><li><a href={current===frameId?'https://dashboard.gelato.com/e-commerce-product-wizard/edit-product-template/7f541e2a-eaa9-42cd-b847-401ddcab822f/e8960e3b-3de3-4d8c-8695-8522b7f9c6db':'https://dashboard.gelato.com/templates/list'} target="_blank" rel="noopener noreferrer">Abrir en Gelato ↗</a></li>
   <li>Comprueba las medidas y que cada variante tenga una capa de imagen para la foto. Guarda los cambios en Gelato.</li>
   <li>Vuelve aquí y pulsa Actualizar plantilla. Si usas otra plantilla, añade su ID arriba.</li></ol>
   <small>Tu diseño sigue aquí. No se ha creado ningún producto.</small>
  </div>}
  {plan&&<><h3>2 · Variantes y precios</h3><p><strong>{plan.name}</strong> · {ids.length} seleccionadas · {new Set(selected.map(areaKey)).size} archivos de impresión.</p>
  {slot&&<details className="fnGuide"><summary>Modelo habitual · {buttons.find(b=>b[0]===slot)?.[1]} {slot.endsWith('Vertical')?'vertical':''}</summary>
   <p>{preset?preset.name+' · '+preset.variants.length+' variantes guardadas':'Usando la configuración inicial de la categoría como referencia.'}</p>
   <p>Elige otra plantilla o marca las variantes que quieras repetir. Guarda solo si quieres que se usen en los próximos diseños. Puedes cambiar cada producto antes de publicarlo.</p>
   <button type="button" disabled={saving||disabled||working||!selected.length} onClick={()=>saveModel(false)}>Guardar este modelo y sus variantes</button>
   {preset&&<button type="button" disabled={saving||disabled||working} onClick={()=>saveModel(true)}>Restablecer modelo inicial</button>}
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
  {plan.id===frameId&&<small>De menor a mayor · cuatro acabados listos para colgar. {vertical?'En vertical solo hay 13 × 18 cm (5 × 7″).':'Preselección horizontal · 13 × 18 cm (5 × 7″), A4, A3 y A2.'} Puedes cambiar la selección.</small>}
  {plan.variants.length>4&&<><label>Filtrar variantes sin cambiar la selección<input type="search" value={filter} placeholder="Ej. Black, 30x45, Horizontal" onChange={e=>setFilter(e.target.value)}/></label>
  <small>{plan.variants.filter(matches).length} visibles · {ids.length} seleccionadas en total</small>
  <button type="button" disabled={disabled||working||!ids.length} onClick={()=>{setRates({});setIds([]);onArea(null)}}>Quitar toda la selección</button></>}
  <div className="gelatoVariants" style={{maxHeight:'55vh',overflowY:'auto'}}>{plan.variants.filter(matches).map(v=>{const q=rates[v.id],m=sourcePixels&&v.compatible?printMetrics(format,vertical,...sourcePixels,zoom,quality,{...metricsOptions,area:v,paper:v.finish!=='Other'}):null;return <div key={v.id} className="gelatoVariant"><label className="printPositionChoice"><input type="checkbox" checked={ids.includes(v.id)} disabled={disabled||working||!v.compatible||!!group&&(v.finish!==group.finish||v.area!==group.area)} onChange={()=>toggle(v)}/><span><strong>{v.title}</strong><small>{v.finish==='Print'?'Sin marco':v.finish==='Frame'?'Con marco':'Otro producto'}{v.compatible?' · '+Number(v.width.toFixed(1))+' × '+Number(v.height.toFixed(1))+' mm':' · Zona incompatible'}</small>{m&&<small>{Math.floor(m.effectiveDpi)} ppp reales</small>}</span></label>{v.compatible&&<button type="button" disabled={disabled||working} onClick={()=>onArea(v)}>Ver encuadre</button>}{q&&<small>Fabricación {eur(q.base)} · envío {eur(q.shipping)} · {days(q)} · venta orientativa <strong>{eur(recommendedPrice(q,"ES",600,undefined,selected.map(v=>rates[v.id])))}</strong></small>}{!working&&ids.includes(v.id)&&!q&&<small>Sin tarifa confirmada en España</small>}<details><summary>Referencia real del proveedor</summary><small style={{overflowWrap:'anywhere'}}>{v.uid}</small></details></div>})}</div>
  {error&&ids.length>0&&<p role="alert">{error}</p>}
  <button type="button" disabled={disabled||working||!selected.length} onClick={cost}>Consultar costes y precio estimado en España</button><small>La venta incluye envío, margen objetivo de 6 €, IVA estimado del 21 % y comisión estimada de Stripe. El importe de fabricación no es el precio final. En España se aplica el precio común de los modelos habituales de 170 g, tote y funda cuando hay tarifa confirmada. Si sube el coste, se ajusta para conservar el margen. El resto de países se calcula al crear el producto.</small>
  </>}
 </div>
}
