import {createHash} from 'node:crypto'
import {getGelatoTemplate,listGelatoTemplateIds} from '../lib/gelato.js'
import {record,jsonRecord,object} from './r2.js'
import {validTemplateId,templatePlan} from '../../src/gelatoTemplates.js'
import {modelSlots,templateSlots} from '../../src/gelatoModels.js'

// IDs verified in the owner's Gelato dashboard on 28 December 2026.
// Only IDs are stored here. All names, variants and existence are checked live.
export const currentTemplateIds=[
 '0ba02438-4f7d-4835-91b1-c58490625461',
 '21f19924-a20f-4aa5-9091-e454a4808ddc',
 '928da3fe-4591-4a87-b419-1cb7084844df',
 '2b2f9312-b9e7-463f-a65a-a2573d5b92a6'
]
const registry='studio/gelato-templates.json'
const uniqueIds=ids=>[...new Set((Array.isArray(ids)?ids:[]).filter(validTemplateId).map(id=>id.toLowerCase()))]
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
export function summarizeTemplate(raw,id){
 if(!raw||raw.id!==id)throw Error('Gelato devolvió otra plantilla.')
 const name=String(raw.templateName||raw.title||'Plantilla de Gelato').slice(0,160)
 try{
  const plan=templatePlan(raw,id)
  return {id,name,slots:templateSlots(plan.variants),count:plan.variants.length,compatible:plan.variants.filter(v=>v.compatible).length,
   revision:digest([...plan.variants].sort((a,b)=>a.id.localeCompare(b.id)))}
 }catch(e){return {id,name,slots:[],count:Array.isArray(raw.variants)?raw.variants.length:0,compatible:0,revision:digest([raw.updatedAt,name]),error:e.message}}
}
// Use the live list when supported. Otherwise verify every registered ID individually.
// Never interpret a timeout or permissions error as proof that a template was deleted.
export async function inspectTemplateLibrary({discover,lookup,registered=[],models={}}){
 let discovery
 try{discovery=await discover()}catch{discovery={ids:null,status:'error'}}
 const live=Array.isArray(discovery?.ids),ids=live?uniqueIds(discovery.ids):uniqueIds([...currentTemplateIds,...registered])
 const templates=[],missing=[],failed=[]
 let cursor=0
 async function worker(){
  while(cursor<ids.length){
   const id=ids[cursor++]
   try{templates.push(summarizeTemplate(await lookup(id),id))}
   catch(e){(e.status===404||e.status===410?missing:failed).push(id)}
  }
 }
 await Promise.all(Array.from({length:Math.min(6,ids.length)},worker))
 // Keep the provider's order, even when individual requests complete out of order.
 const byId=new Map(templates.map(t=>[t.id,t]))
 const valid=ids.flatMap(id=>byId.has(id)?[byId.get(id)]:[])
 const preferences=Object.fromEntries(modelSlots.map(slot=>[slot,valid.some(t=>t.id===models[slot]?.id&&t.slots.includes(slot)&&t.compatible)?models[slot]:null]))
 return {templates:valid,models:preferences,mode:live?'live':'registered',discoveryStatus:discovery?.status??'error',missing:missing.length,failed:failed.length}
}
export async function gelatoTemplateLibrary(){
 const [saved,pairs]=await Promise.all([record(registry),Promise.all(modelSlots.map(async slot=>[slot,await record('studio/gelato-models/'+slot+'.json')]))])
 return inspectTemplateLibrary({discover:listGelatoTemplateIds,lookup:getGelatoTemplate,registered:uniqueIds(saved?.ids),models:Object.fromEntries(pairs)})
}
export async function registerGelatoTemplate(id){
 if(!validTemplateId(id))throw Error('Pega un ID de plantilla válido.')
 id=id.toLowerCase()
 const raw=await getGelatoTemplate(id)
 const summary=summarizeTemplate(raw,id)
 // Store only verified IDs, in the owner's private R2. Conditional writes preserve concurrent imports.
 for(let retry=0;retry<3;retry++){
  const {data,tag}=await jsonRecord(registry,true)
  const ids=uniqueIds(data?.ids)
  if(ids.includes(id)||currentTemplateIds.includes(id))return summary
  if(ids.length>=100)throw Error('Hay demasiadas plantillas registradas. Revisa la biblioteca.')
  try{
   await object('PUT',registry,JSON.stringify({ids:[...ids,id]}),{'content-type':'application/json',...(tag?{'if-match':tag}:{'if-none-match':'*'})})
   return summary
  }catch(e){if(!['R2 409','R2 412'].includes(e.message))throw e}
 }
 throw Error('La biblioteca cambió. Vuelve a intentarlo.')
}
