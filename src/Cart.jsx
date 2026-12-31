import {useEffect,useRef,useState} from 'react'
import {countries} from './countries.js'
import {linkedPreview,euros,shopVariants,labelOf,resolveProductView} from './catalog.js'
import {isLinkedPrint,linkedFinish} from './linkedPrints.js'
import {cartAmount,cartTotal,availableCountries,lineKey,maxQuantity,writeCart,readCart} from './cart.js'
import {printDesignTitle} from './printDesigns.js'

export function BagIcon(){return <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M4 8h16l1 13H3L4 8Z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/></svg>}
export default function Cart({bag,setBag,data,config,dialog}){
 const [status,setStatus]=useState(''),[busy,setBusy]=useState(false)
 const lines=bag.lines.map(l=>{
  const p=data?.items.find(i=>i.id===l.productId),card=data?.cards[l.productId]
  const variant=p&&card&&shopVariants(p,card).find(v=>v.id===l.variantId)
  const view=card?.views.find(v=>v.kind===(l.frame||isLinkedPrint(l.variantId)&&linkedFinish(card,l.variantId)==='Frame'?'Frame':'Print'))||card?.views[0]
  const preview=linkedPreview(data,card,variant,card?.printLinks?.[variant?.id]?.finish||'Print')
  return {...l,title:printDesignTitle(card,preview?.title||card?.title||'Unavailable product'),model:labelOf(variant),src:preview?.src||(p&&variant&&view?resolveProductView(p,view,variant,card.views).src:null),amount:variant?cartAmount(card,bag.country,l,data?.cards):undefined}
 })
 const total=cartTotal(lines),destinations=availableCountries(data?.cards||{},bag.lines)
 function update(key,quantity){setStatus('');setBag(b=>({...b,lines:quantity===0?b.lines.filter(l=>lineKey(l)!==key):b.lines.map(l=>lineKey(l)===key?{...l,quantity}:l)}))}
 async function pay(){
  setBusy(true);setStatus('Opening secure checkout…')
  try{
   const response=await fetch('/api/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({country:bag.country,items:lines.map(({productId,variantId,frame,quantity,amount})=>({productId,variantId,frame,quantity,amount})),hosted:true})})
   if(response.status===409){setStatus('Prices or availability have changed. Reload the shop and review your bag.');return}
   if(!response.ok)throw Error()
   const {url,session}=await response.json();if(new URL(url).origin!=='https://checkout.stripe.com'||typeof session!=='string')throw Error()
   // Keep the bag when the customer cancels. Clear it only after returning from a verified payment.
   sessionStorage.setItem('portfolio.bag.pending',JSON.stringify({bag,session}));location.assign(url)
  }catch{setStatus('Checkout unavailable. Please try again.')}finally{setBusy(false)}
 }
 return <dialog ref={dialog} className="shoppingBag" aria-label="Shopping bag" onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}><div className="bagInner"><header><h2>Your bag <span>({lines.reduce((n,l)=>n+l.quantity,0)})</span></h2><button className="bagClose" aria-label="Close bag" onClick={()=>dialog.current.close()}>×</button></header>
 {!lines.length?<p>Your bag is empty.</p>:<><label className="bagDestination">Deliver to<select disabled={busy} value={bag.country} onChange={e=>{setStatus('');setBag(b=>({...b,country:e.target.value}))}}>{Object.entries(countries).map(([c,name])=><option key={c} value={c} disabled={!destinations.includes(c)&&c!==bag.country}>{name}{!destinations.includes(c)?' — unavailable':''}</option>)}</select></label>
 <div className="bagItems">{lines.map(l=><div className="bagLine" key={lineKey(l)}>{l.src?<img src={l.src} alt="" referrerPolicy="no-referrer"/>:<div className="bagPlaceholder"/>}<div><strong>{l.title}</strong><small>{l.model}{l.frame?' · '+l.frame+' frame':''}</small><div className="bagQuantity"><button disabled={busy||l.quantity<=1} onClick={()=>update(lineKey(l),l.quantity-1)} aria-label={'Decrease quantity of '+l.title}>−</button><span>{l.quantity}</span><button disabled={busy||l.quantity>=maxQuantity} onClick={()=>update(lineKey(l),l.quantity+1)} aria-label={'Increase quantity of '+l.title}>+</button><button disabled={busy} className="bagRemove" onClick={()=>update(lineKey(l),0)}>Remove</button></div></div><strong>{l.amount===undefined?'Unavailable':euros(l.amount*l.quantity)}</strong></div>)}</div>
 <div className="bagTotal"><span>Total <small>Shipping included</small></span><strong>{total===null?'—':euros(total)}</strong></div><p className="deliveryEstimate">Delivery estimate shown with your shipping address, before payment.</p><button className="bagPay" disabled={busy||total===null||!['live','test'].includes(config?.mode)} onClick={pay}>{config?.mode==='test'?'Test checkout':'Checkout'}{total!==null?' · '+euros(total):''}</button>{total===null&&<p>Some products are unavailable for this destination. Remove them or select another country.</p>}</>}
 <p role="status">{status}</p><button className="bagContinue" onClick={()=>dialog.current.close()}>Continue shopping</button></div></dialog>
}

export function CartReceipt({session}){
 const [status,setStatus]=useState('Checking your payment…'),[details,setDetails]=useState(null)
 useEffect(()=>{
  let active=true
  fetch('/api/checkout?cartSession='+encodeURIComponent(session),{cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject()).then(r=>{
   if(!active)return;if(r.paid!==true)throw Error()
   try{const pending=JSON.parse(sessionStorage.getItem('portfolio.bag.pending'));if(pending?.session===session){if(JSON.stringify(readCart())===JSON.stringify(pending.bag))writeCart({country:pending.bag.country,lines:[]});sessionStorage.removeItem('portfolio.bag.pending')}}catch{}
   setDetails(r);if(!r.test)try{localStorage.setItem('portfolio.lastOrder',session)}catch{}
   setStatus(r.test?'Test complete. No real payment or order.':'Thank you. Check your email for payment confirmation.')
  }).catch(()=>{if(active)setStatus('Unable to verify payment. If you have paid, check your Stripe receipt before trying again.')});return()=>{active=false}
 },[session])
 return <main className="simple-page" style={{padding:'15vh 8vw'}}><h1>Order confirmation</h1><p role="status">{status}</p>{details&&!details.test&&<section className="receiptTracking"><h2>Order {details.reference}</h2><p>Save this private page to check shipping progress later.</p>{(details.tracking||[]).map(l=><div key={l.line}><strong>{l.title} · {l.quantity}</strong><p>{l.status==="delivered"?"Delivered":l.status==="shipped"?"Shipped":"Preparing your order"}</p>{l.url&&<a href={l.url} target="_blank" rel="noreferrer">Track shipment</a>}</div>)}<button onClick={()=>location.reload()}>Refresh tracking</button><button onClick={()=>navigator.clipboard.writeText(location.href).then(()=>setStatus("Private order link copied.")).catch(()=>setStatus("Copy the link from your browser."))}>Copy order link</button></section>}<a href="/#shop">Return to Shop</a></main>
}
