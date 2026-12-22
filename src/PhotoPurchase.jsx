import {useEffect,useState} from "react"
import {fetchShop,labelOf} from "./catalog"
import {Options} from "./Shop"
const support="mailto:alannavarrodiaz13@gmail.com"
async function api(data){
 const r=await fetch("/api/photograph",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)})
 if(!r.ok)throw Error()
 return r.json()
}
export function Download({session}){
 const [msg,status]=useState("")
 async function download(){
  status("Checking payment…")
  try{
   const {url}=await api({session})
   const response=await fetch(url,{referrerPolicy:"no-referrer"})
   if(!response.ok)throw Error()
   const file=URL.createObjectURL(await response.blob())
   const a=document.createElement("a");a.href=file;a.download="Alan-Navarro.jpg";a.click()
   setTimeout(()=>URL.revokeObjectURL(file),60000)
   status("Download started.")
  }catch{status("Unable to verify this download. If you paid, please contact Alan with your receipt. Do not pay again.")}
 }
 return <main style={{padding:"15vh 8vw",fontFamily:"Arial",lineHeight:1.55}}>
 <h1>Your photograph</h1><p>Personal use · High-resolution JPEG</p>
 <p>Keep this page private. You can return to this link for seven days.</p>
 <button style={pill} onClick={download} disabled={msg==="Checking payment…"}>Download photograph</button>
 <p role="status">{msg}</p><a href={support}>Contact Alan</a> · <a href="/">Portfolio</a></main>
}
const pill={border:"1px solid currentColor",background:"transparent",color:"inherit",borderRadius:32,padding:"11px 20px",cursor:"pointer",font:"13px Arial"}
export default function PhotoPurchase({photo}){
 const [open,show]=useState(false),[digital,set]=useState(null),[print,load]=useState(null),[size,choose]=useState(""),[msg,status]=useState("")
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
 const ask=type=>support+"?subject="+encodeURIComponent(type+" · "+photo.title+" · "+photo.location+" #"+photo.id)
 return <div style={{font:"14px Arial",margin:"24px 0",textAlign:"center"}}>
 <button style={pill} aria-expanded={open} onClick={()=>show(!open)}>Buy photograph {open?"−":"+"}</button>
 {open&&<div style={{maxWidth:420,margin:"20px auto",display:"grid",gap:14,lineHeight:1.6}}>
 <strong>Digital photograph</strong>
 <small>High-resolution JPEG · Personal use only · No resale or commercial use. Download from the confirmation page within seven days.</small>
 {digital===null?"Loading…":digital.active?<button style={pill} disabled={msg==="Opening Stripe…"} onClick={async()=>{
  status("Opening Stripe…")
  try{const {url}=await api({id:photo.id});location.assign(url)}catch{status("Checkout unavailable. Please try again.")}
 }}>Download · €9.95</button>:<a href={ask("Digital photograph")}>Request digital photograph · €9.95</a>}
 {msg&&<span role="status">{msg}</span>}
 <strong style={{borderTop:"1px solid #8885",paddingTop:16}}>Fine art print</strong>
 {print===null?"Loading…":v&&<div className="print-options">
 <select aria-label="Print size" value={v.id} onChange={e=>choose(e.target.value)}>{print.items.map(x=><option key={x.id} value={x.id}>{labelOf(x)}</option>)}</select>
 <Options key={v.id} country="ES" config={print.config} productId={print.product.id} variantId={v.id} amount={print.card.prices[v.id]} title={photo.title} model={labelOf(v)}/></div>}
 <a href={ask("Print quote · size, frame and destination")}>Request a print or framed quote</a>
 </div>}</div>
}