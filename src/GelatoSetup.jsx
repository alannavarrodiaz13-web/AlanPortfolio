import {useEffect,useRef,useState} from 'react'
import {gelatoTemplateIds,selectedTemplateVariants,validTemplateId,areaKey} from './gelatoTemplates.js'
import {readGelatoTemplates,saveGelatoTemplates} from './designPresets.js'
import {targetPrice} from './priceMath.js'
import {printMetrics} from './printResolution.js'
const builtIns=Object.entries(gelatoTemplateIds).map(([kind,id])=>({id,name:({landscape:'Plantilla antigua · lámina horizontal',portrait:'Plantilla antigua · lámina vertical',Tote:'Plantilla antigua · tote',Case:'Plantilla antigua · funda'})[kind]}))
const eur=n=>Number.isFinite(n)?(n/100).toFixed(2)+' €':'—'
export default function GelatoSetup({request,disabled,defaultKind,selection,onChange,onArea,sourcePixels,format,vertical,zoom,quality,metricsOptions}){
 const [saved,setSaved]=useState(readGelatoTemplates),[chosen,setChosen]=useState(''),[input,setInput]=useState(''),[plan,setPlan]=useState(null),[ids,setIds]=useState([]),[rates,setRates]=useState({}),[working,setWorking]=useState(false),[note,setNote]=useState('')
 const seq=useRef(0)
 const options=[...builtIns,...saved.filter(s=>!builtIns.some(b=>b.id===s.id)),...(plan&&!builtIns.some(b=>b.id===plan.id)&&!saved.some(b=>b.id===plan.id)?[{id:plan.id,name:plan.name}]:[])]
 const current=chosen||gelatoTemplateIds[defaultKind]||''
 // Read-only lookup. Invalidate previous selection immediately so an old template
 // cannot be published while a new one is being fetched.
 async function consult(id){
  const n=++seq.current;onChange(null);onArea(null);setPlan(null);setIds([]);setRates({});setNote('')
  if(!validTemplateId(id)){setWorking(false);setNote('Introduce el ID de una plantilla de Gelato.');return}
  setWorking(true);setNote('Consultando la plantilla real en Gelato.')
  try{
   const next=await request({action:'gelatoTemplateInfo',templateId:id});if(seq.current!==n)return
   const first=next.variants.find(v=>v.compatible)
   const all=first?next.variants.filter(v=>v.compatible&&v.finish===first.finish&&v.area===first.area).map(v=>v.id):[]
   setPlan(next);setIds(all);if(first)onArea(first)
   if(!options.some(o=>o.id===id)){const list=[...saved,{id,name:next.name}];if(saveGelatoTemplates(list))setSaved(list)}
   setNote(next.variants.length+' variantes en esta plantilla. Selecciona las que quieras vender. Si aparece solo una medida, esta es la única que contiene la plantilla.')
  }catch(e){if(seq.current===n)setNote(e.message||'No se pudo consultar la plantilla.')}
  finally{if(seq.current===n)setWorking(false)}
 }
 useEffect(()=>{if(current)consult(current);else{onChange(null);onArea(null);setPlan(null)}return()=>{seq.current++}},[current])
 let selected=[],error=''
 if(plan)try{selected=selectedTemplateVariants(plan,ids)}catch(e){error=e.message}
 useEffect(()=>{onChange(plan&&selected.length&&!working?{valid:true,id:plan.id,variants:selected,finish:selected[0].finish,quotes:rates}:null)},[plan,ids,working,rates])
 async function cost(){
  if(!selected.length)return
  const n=seq.current;setWorking(true);setNote('Consultando costes de fabricación y envío a España.')
  try{const r=await request({action:'gelatoTemplateRates',templateId:plan.id,ids});if(n===seq.current){setRates(r.quotes||{});setNote('Tarifas verificadas para España. Sin tarifa = no se calculará un precio.')}}
  catch(e){if(n===seq.current)setNote(e.message)}finally{if(n===seq.current)setWorking(false)}
 }
 useEffect(()=>{if(!plan||!selected.length)return;const timer=setTimeout(cost,400);return()=>clearTimeout(timer)},[plan,ids])
 const group=plan?.variants.find(v=>ids.includes(v.id))
 function toggle(v){setRates({});setIds(prev=>prev.includes(v.id)?prev.filter(id=>id!==v.id):[...prev,v.id])}
 return <div className="studioPublishChecklist gelatoSetup">
  <h3>1 · Modelo de fabricación de Gelato</h3>
  <label>Plantilla de producto<select disabled={disabled||working} value={options.some(o=>o.id===current)?current:''} onChange={e=>{setChosen(e.target.value);if(!e.target.value)onChange(null)}}><option value="">Elige una plantilla</option>{options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
  <details><summary>Añadir plantilla de Gelato (papel, marco, taza, camiseta...)</summary>
   <p>En Gelato, en Templates, crea una plantilla con el material que quieres vender (por ejemplo, papel mate económico), activa TODOS los tamaños y colores deseados, selecciona mockups y deja una zona de imagen por variante. Copia su ID, pégalo aquí y quedará guardada en este navegador. Crea otra plantilla para el marco. Se hace una sola vez.</p>
   <a href="https://dashboard.gelato.com/" target="_blank" rel="noreferrer">Abrir Gelato → Templates</a>
   <label>ID de plantilla<input value={input} onChange={e=>setInput(e.target.value)} placeholder="ID de Gelato" disabled={disabled||working}/></label>
   <button type="button" disabled={disabled||working||!validTemplateId(input.trim())} onClick={()=>{const id=input.trim();if(id===current)consult(id);else setChosen(id)}}>Consultar y guardar plantilla</button>
  </details>
  {current&&<button type="button" disabled={disabled||working} onClick={()=>consult(current)}>Actualizar plantilla</button>}
  <p role="status">{note}</p>
  {plan&&<><h3>2 · Variantes y precios</h3><p><strong>{plan.name}</strong> · {ids.length} seleccionadas · {new Set(selected.map(areaKey)).size} archivos de impresión.</p>
  {plan.variants.length===1&&<p role="alert">Esta plantilla contiene una sola variante. Para crear varios tamaños, prepara una plantilla que los incluya en Gelato. No se inventan tamaños.</p>}
  <div className="gelatoVariants">{plan.variants.map(v=>{const q=rates[v.id],m=sourcePixels&&v.compatible?printMetrics(format,vertical,...sourcePixels,zoom,quality,{...metricsOptions,area:v,paper:v.finish!=='Other'}):null;return <div key={v.id} className="gelatoVariant"><label className="printPositionChoice"><input type="checkbox" checked={ids.includes(v.id)} disabled={disabled||working||!v.compatible||!!group&&(v.finish!==group.finish||v.area!==group.area)} onChange={()=>toggle(v)}/><span><strong>{v.title}</strong><small>{v.finish==='Print'?'Sin marco':v.finish==='Frame'?'Con marco':'Otro producto'}{v.compatible?' · '+v.width+' × '+v.height+' mm':' · Zona incompatible'}</small>{m&&<small>{Math.floor(m.effectiveDpi)} ppp reales</small>}</span></label>{v.compatible&&<button type="button" disabled={disabled||working} onClick={()=>onArea(v)}>Ver encuadre</button>}{q&&<small>Fabricación {eur(q.base)} · envío {eur(q.shipping)} · venta orientativa <strong>{eur(targetPrice(q.base,q.shipping,600))}</strong></small>}<details><summary>Referencia real del proveedor</summary><small style={{overflowWrap:'anywhere'}}>{v.uid}</small></details></div>})}</div>
  {error&&<p role="alert">{error}</p>}
  <button type="button" disabled={disabled||working||!selected.length} onClick={cost}>Consultar costes y precio estimado en España</button><small>La venta incluye envío, margen objetivo de 6 €, IVA estimado del 21 % y comisión estimada de Stripe. El importe de fabricación no es el precio final. El resto de países se calcula al crear el producto.</small>
  </>}
 </div>
}
