import {useEffect,useState,useRef} from "react"
import {fetchShop,labelOf} from "./catalog"
import {Options} from "./Shop"
import PhotoLicense from "./PhotoLicense.jsx"
import {verifiedDownload} from "./privateFiles.js"

async function api(data){
 const r=await fetch("/api/photograph",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)})
 if(!r.ok)throw Error()
 return r.json()
}
export function Download({session}){
 const [msg,status]=useState("")
 const started=useRef(false)
 useEffect(()=>{if(!started.current){started.current=true;download()}},[])
 async function download(){
  status("Checking payment…")
  try{
   const blob=await verifiedDownload(await api({session}))
   const file=URL.createObjectURL(blob)
   const a=document.createElement("a");a.href=file;a.download="Alan-Navarro.jpg";a.click()
   setTimeout(()=>URL.revokeObjectURL(file),60000)
   status("Download started.")
  }catch{status("Unable to verify this download. If you paid, please contact Alan with your receipt. Do not pay again.")}
 }
 return <main style={{padding:"15vh 8vw",fontFamily:"inherit",lineHeight:1.55}}>
 <h1>Your photograph</h1><p>Personal use · High-resolution JPEG</p>
 <p>Your download starts automatically after payment. Keep this page private.</p><p><PhotoLicense/></p>
 <button style={pill} onClick={download} disabled={msg==="Checking payment…"}>Download photograph</button>
 <p role="status">{msg}</p><a style={{color:"inherit"}} href="/">Portfolio</a></main>
}
const pill={border:"1px solid currentColor",background:"transparent",color:"inherit",borderRadius:32,padding:"11px 20px",cursor:"pointer",font:"inherit"}
export default function PhotoPurchase({photo}){
 const [open,show]=useState(false),[digital,set]=useState(null),[print,load]=useState(null),[size,choose]=useState(""),[accepted,accept]=useState(false)
 useEffect(()=>{
  if(!open)return
  let alive=true
  fetch("/api/photograph?id="+photo.id).then(r=>r.ok?r.json():Promise.reject()).then(d=>alive&&set(d)).catch(()=>alive&&set({active:false}))
  Promise.all([fetchShop(),fetch("/api/checkout").then(r=>r.json())]).then(([data,config])=>{
   const product=data.items.find(p=>p.index>=0&&p.index<3&&p.original===photo.image)
   const card=data.cards[product?.id]
   const items=card?.sale&&!card.hidden&&["live","test"].includes(config.mode)?product.variants.filter(v=>!card.disabled.includes(v.id)&&card.prices?.[v.id]):[]
   if(alive)load(items.length?{items,card,config,product}:false)
  }).catch(()=>alive&&load(false))
  return ()=>{alive=false}
 },[open,photo])
 const v=print&&(print.items.find(x=>x.id===size)||print.items[0])
 return <div className="photoBuy">
 <button className="photoToggle" aria-expanded={open} onClick={()=>show(!open)}>Buy photograph <span>{open?"−":"+"}</span></button>
 {open&&<div className="photoMenu">
 <section><h2>Digital photograph</h2>
 <p>High-resolution JPEG · Personal use{digital?.active?" · Instant download":""}</p><p><PhotoLicense label="Read the personal-use licence"/></p>
 {digital===null?"Loading…":digital.active?<><label className="license-accept"><input type="checkbox" checked={accepted} onChange={e=>accept(e.target.checked)}/> I agree to the personal-use licence (no commercial use).</label><div className="print-options"><Options accepted={accepted} digitalId={photo.id} config={digital} title={photo.title} model="Digital photograph" amount={digital.price??995}/></div></>:<small>Download unavailable</small>}</section>
 {print===null?<small>Loading prints…</small>:v&&<section><h2>Fine art print</h2>
 <div className="print-options">
 <select aria-label="Print size" value={v.id} onChange={e=>choose(e.target.value)}>{print.items.map(x=><option key={x.id} value={x.id}>{labelOf(x).replace(/^21x29.7.*/,"A4 · 21 × 29.7 cm").replace(/ - (Horizontal|Vertical)$/,"")}</option>)}</select>
 <Options key={v.id} country="ES" config={print.config} productId={print.product.id} variantId={v.id} amount={print.card.prices[v.id]} title={photo.title} model={labelOf(v)}/></div></section>}
 <a className="frameInquiry" href={"mailto:alannavarrodiaz13@gmail.com?subject="+encodeURIComponent("Framed print · "+photo.title+" · "+photo.location+" #"+photo.id)+"&body="+encodeURIComponent("Hi Alan, I’d like a framed print of "+photo.title+".\nSize: \nFrame colour: \nDelivery country: ")}>Request a framed print by email</a>
 </div>}</div>
}
