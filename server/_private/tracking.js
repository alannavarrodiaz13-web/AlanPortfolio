import {createHash} from 'node:crypto'
const validSession=id=>typeof id==='string'&&/^cs_live_[a-zA-Z0-9]{10,240}$/.test(id)
export function isPaidCart(s){return s?.livemode===true&&s.status==='complete'&&s.payment_status==='paid'&&s.mode==='payment'&&s.currency==='eur'&&s.metadata?.kind==='physical-cart'}
export function cleanTracking(value){
 if(!value||!['processing','shipped','delivered'].includes(value.status))return null
 const url=typeof value.url==='string'?value.url.trim():''
 if(url){try{const u=new URL(url);if(url.length>350||u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.'))return null}catch{return null}}
 return {status:value.status,url}
}
export function cartTracking(s){
 if(!isPaidCart(s))return []
 const rows=[],meta=s.metadata
 for(let i=0;i<8;i++){
  if(meta['cart'+i]===undefined)continue
  let row;try{row=JSON.parse(meta['cart'+i])}catch{return []}
  if(!Array.isArray(row)||row.length!==9||!Number.isInteger(row[7])||row[7]<1||row[7]>10)return []
  let tracking=null;try{tracking=cleanTracking(JSON.parse(meta['delivery'+i]||'null'))}catch{}
  rows.push({line:i,title:String(meta['cartTitle'+i]||'Product').slice(0,250),quantity:row[7],...(tracking||{status:'processing',url:''})})
 }
 return rows
}
export const publicOrderRef=id=>'AN-'+createHash('sha256').update(id).digest('hex').slice(0,12).toUpperCase()
async function stripe(path,body){
 const r=await fetch('https://api.stripe.com/v1/checkout/sessions'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+process.env.STRIPE_SECRET_KEY,'Stripe-Version':'2024-06-20'},...(body?{body}:{}),signal:AbortSignal.timeout(10000)})
 if(!r.ok)throw Error('Stripe unavailable')
 return r.json()
}
export async function trackingAdmin({action,id,line,tracking}){
 if(action==='paidOrders'){
  const {data}=await stripe('?status=complete&limit=100')
  return {orders:data.filter(isPaidCart).map(s=>({id:s.id,ref:publicOrderRef(s.id),created:s.created,lines:cartTracking(s)}))}
 }
 if(action!=='saveTracking'||!validSession(id)||!Number.isInteger(line)||line<0||line>=8)throw Error('Invalid order')
 const clean=cleanTracking(tracking)
 if(!clean||clean.status==='processing'&&clean.url)throw Error('Invalid tracking link or status')
 const s=await stripe('/'+id)
 if(s.id!==id||!isPaidCart(s)||!cartTracking(s).some(r=>r.line===line))throw Error('Unknown paid order')
 const saved=await stripe('/'+id,new URLSearchParams({['metadata[delivery'+line+']']:JSON.stringify(clean)}))
 if(saved.id!==id)throw Error('Save not confirmed')
 return {lines:cartTracking(saved)}
}
