import Arrow from './Arrow.jsx'
import {orderTrackingPath} from './trackingLink.js'
import './tracking.css'
import {useState} from 'react'
const labels={processing:'Preparando',shipped:'Enviado',delivered:'Entregado'}
function Shipment({order,line,request,onSaved}){
 const [status,setStatus]=useState(line.status),[url,setUrl]=useState(line.url||''),[busy,setBusy]=useState(false),[note,setNote]=useState('')
 async function save(){setBusy(true);setNote('Guardando');try{const r=await request({action:'saveTracking',id:order.id,line:line.line,tracking:{status,url:status==='processing'?'':url}});onSaved(r.lines);setNote('Seguimiento actualizado.')}catch(e){setNote(e.message)}finally{setBusy(false)}}
 return <div className="orderShipment"><strong>{line.title} · {line.quantity} ud.</strong><label>Estado<select value={status} onChange={e=>setStatus(e.target.value)}>{Object.entries(labels).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>{status!=='processing'&&<label>Enlace de seguimiento<input type="url" maxLength={350} value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://..."/></label>}<button disabled={busy} onClick={save}>Guardar seguimiento</button><small role="status">{note}</small></div>
}
export function OrderTracking({request}){
 const [orders,setOrders]=useState([]),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[note,setNote]=useState('')
 async function load(){setBusy(true);setNote('Consultando pagos...');try{const r=await request({action:'paidOrders'});setOrders(r.orders);setLoaded(true);setNote(r.orders.length?'':'No hay pedidos físicos pagados en las últimas 100 compras.')}catch(e){setNote(e.message)}finally{setBusy(false)}}
 return <details><summary>Pedidos y seguimiento</summary><p>Cuando tramites un pedido en Gelato o Printify, copia el enlace del transportista aquí. El cliente lo verá en su página de confirmación privada. No se crean pedidos ni se realizan cobros.</p><div className="studioActions"><button disabled={busy} onClick={load}>{loaded?'Actualizar pedidos':'Consultar pedidos pagados'}</button><a href="https://dashboard.gelato.com/orders" target="_blank" rel="noreferrer">Gelato</a><a href="https://printify.com/app/orders" target="_blank" rel="noreferrer">Printify</a></div><p role="status">{note}</p>{orders.map(o=><details key={o.id}><summary>{o.ref} · {new Date(o.created*1000).toLocaleDateString('es-ES')} · {o.lines.length} producto(s)</summary>{o.lines.map(l=><Shipment key={l.line} request={request} order={o} line={l} onSaved={lines=>setOrders(prev=>prev.map(x=>x.id===o.id?{...x,lines}:x))}/>)}</details>)}</details>
}
export function TrackOrder(){
 const [receipt,setReceipt]=useState(''),[error,setError]=useState('')
 function open(event){
  event.preventDefault()
  const path=orderTrackingPath(receipt.trim(),location.origin)
  if(path)location.assign(path)
  else setError('Enter the private confirmation link from your order.')
 }
 return <main className="trackingPage">
  <header className="trackingHeader">
   <a className="trackingBrand" href="/">ALAN NAVARRO</a>
   <a className="trackingBack" href="/#shop"><Arrow direction="left"/> Back to shop</a>
  </header>
  <div className="trackingCenter">
   <section className="trackingCard" aria-labelledby="trackingTitle">
    <h1 id="trackingTitle">Track your order</h1>
    <p className="trackingIntro">See your order status and delivery updates using your private confirmation link.</p>
    <form className="trackingForm" onSubmit={open} noValidate>
     <label htmlFor="orderConfirmation">Order confirmation link</label>
     <input id="orderConfirmation" required type="url" autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={Boolean(error)} aria-describedby={error?'trackingError':'trackingHint'} value={receipt} onChange={e=>{setReceipt(e.target.value);setError('')}} placeholder="Paste your confirmation link"/>
     {error?<p id="trackingError" className="trackingError" role="alert">{error}</p>:<p id="trackingHint" className="trackingHint">Use the link you received after placing your order.</p>}
     <button type="submit">Check order <Arrow/></button>
    </form>
    <div className="trackingSupport">
     <p>Lost your link?</p>
     <span><a href="mailto:aalannavarroo13@gmail.com">Contact Alan Navarro</a> with your payment receipt.</span>
    </div>
   </section>
  </div>
 </main>
}
