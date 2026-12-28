import {automatePrices} from './autoPricing.js'
import {countries,deliveryPrices} from './countries.js'
import {shopVariants} from './catalog.js'
import {linkedProductIds} from './linkedPrints.js'

export function readPendingGelato(raw){
 try{const values=raw?.startsWith('[')?JSON.parse(raw):raw?[raw]:[];return Array.isArray(values)?[...new Set(values.filter(id=>typeof id==='string'&&/^[a-f0-9-]{36}$/i.test(id)))]:[]}catch{return []}
}

// Recheck actual connected product variants; template identifiers are never
// used as store variant identifiers. Save the verified domestic prices first.
export async function publishPendingGelato({data,id,request,onProgress=()=>{},onSpain=()=>{}}){
 const product=data.items.find(p=>p.id===id&&!p.printify)
 if(!product||product.status&&product.status!=='active')throw Error('Gelato todavía no muestra el producto activo.')
 const card=data.cards[id]
 if(!card||card.hidden||!card.views?.length||linkedProductIds(data.cards).has(id))throw Error('La ficha no está visible o está vinculada a otra. Revisa Editar tienda.')
 const variants=product.variants.filter(v=>!v.connectionStatus||v.connectionStatus==='connected')
 if(!variants.length)throw Error('Gelato aún no ha conectado las variantes para fabricar.')
 const item={...product,variants}
 let cards=data.cards,revision=data.revision,applied=0,unverified=0,failed=0
 for(const destinations of [['ES'],Object.keys(countries).filter(c=>c!=='ES')]){
  const result=await automatePrices({items:[item],cards,request,destinations,onProgress})
  if(result.applied){const saved=await request({action:'shopSave',cards:result.cards,revision});cards=saved.cards;revision=saved.revision}
  applied+=result.applied;unverified+=result.unverified;failed+=result.failed
  if(destinations[0]==='ES')onSpain({applied:result.applied,unverified:result.unverified,failed:result.failed,sale:cards[id].sale===true})
 }
 const current=cards[id],enabled=shopVariants(item,current).filter(v=>!current.disabled.includes(v.id))
 const priced=enabled.some(v=>deliveryPrices(current,v.id,'').length||['Black','White','Natural wood','Dark wood'].some(f=>deliveryPrices(current,v.id,f).length))
 return {applied,unverified,failed,complete:!!priced&&(!failed||current.sale===false),sale:current.sale===true,title:current.title,priced}
}

// Each pending ID has its own retry budget and result. A failed or slow old
// product must not prevent the next one from being checked.
export async function checkPendingGelato({ids,attempts,request,price,onOutcome,canContinue=()=>true,maxAttempts=24}){
 for(const id of [...ids].reverse()){
  if(!canContinue())break
  const count=attempts.get(id)||0
  if(count>=maxAttempts)continue
  attempts.set(id,count+1)
  let state
  try{({state}=await request({action:'status',id}))}catch(e){if(count+1===maxAttempts)onOutcome(id,{state:'waiting',message:e.message});continue}
  if(!canContinue())break
  if(state==='active'){
   attempts.set(id,maxAttempts)
   try{onOutcome(id,{state:'priced',result:await price(id)})}catch(e){if(e.retryable){attempts.set(id,count+1);onOutcome(id,{state:'waiting',message:e.message})}else onOutcome(id,{state:'error',message:e.message})}
  }else if(/error|fail/i.test(state||'')){attempts.set(id,maxAttempts);onOutcome(id,{state:'error',message:'Gelato indica un error de publicación. Revisa el producto en Gelato.'})}
  else if(count+1===maxAttempts)onOutcome(id,{state:'waiting',message:'Gelato aún está procesando el producto.'})
 }
}
