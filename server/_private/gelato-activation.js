import {getGelatoApiKey} from '../lib/gelato.js'
import {store} from '../lib/field.js'
import {isGelatoFinish} from '../../src/linkedPrints.js'

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const connectedPrints=(p,finish)=>(p.variants||[]).filter(v=>v.connectionStatus==='connected'&&isGelatoFinish(v.productUid,finish)&&uuid.test(v.id))
export async function activateExistingPrint(productId,fetcher=fetch,apiKey=getGelatoApiKey(),finish='Print'){
 if(!['Print','Frame'].includes(finish))throw Error('Acabado no válido.')
 if(typeof productId!=='string'||!uuid.test(productId))throw Error('Identificador de producto no válido.')
 const url='https://ecommerce.gelatoapis.com/v1/stores/'+store+'/products/'+productId
 const headers={'X-API-KEY':apiKey,'Content-Type':'application/json'}
 const read=async()=>{
  const r=await fetcher(url,{headers,signal:AbortSignal.timeout(7000)})
  if(!r.ok)throw Error('Gelato no confirmó el producto ('+r.status+').')
  const p=await r.json()
  if(p.id!==productId||p.storeId!==store)throw Error('El producto no pertenece a la tienda manual.')
  return p
 }
 let p=await read()
 if(!connectedPrints(p,finish).length)throw Error('Gelato aún no confirma un diseño de lámina conectado. Revisa las variantes en Gelato.')
 if(p.status!=='active'){
  if(!['created','publishing_error','review_failed'].includes(p.status))throw Error('Estado en Gelato: '+String(p.status)+'. Reintenta cuando finalice la publicación.')
  const r=await fetcher(url+':publish',{method:'POST',headers,body:JSON.stringify({isVisibleInTheOnlineStore:false}),signal:AbortSignal.timeout(12000)})
  if(!r.ok)throw Error('Gelato no pudo activar el producto ('+r.status+').')
  p=await read()
 }
 if(p.status!=='active'||!connectedPrints(p,finish).length)throw Error('Gelato no ha confirmado la activación ('+String(p.status)+'). Actualiza y reintenta.')
 return {id:p.id,title:p.title,status:p.status,variants:connectedPrints(p,finish).map(({id,title,productUid,connectionStatus})=>({id,title,productUid,connectionStatus}))}
}
