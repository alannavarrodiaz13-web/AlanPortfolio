import {useState,lazy,Suspense} from 'react'
const Studio=lazy(()=>import('./Studio'))
export default function Gate(){
 const [session,start]=useState(null),[error,show]=useState("")
 async function unlock(e){
  const file=e.target.files[0];e.target.value=""
  if(!file||file.size!==64)return show("Selecciona tu llave Field Notes.")
  const key=await file.text()
  async function request(body){
   const r=await fetch("/api/studio",{method:"POST",redirect:"error",headers:{"Content-Type":"application/json","Authorization":"Bearer "+key},body:JSON.stringify(body)})
   const result=await r.json().catch(()=>({error:"Error "+r.status+". Reintenta sin cerrar Studio."}))
   if(!r.ok)throw Object.assign(Error(result.error||"No se pudo completar la operación."),{conflict:result.conflict})
   return result
  }
  try{await request({action:"open"});start({request})}catch{show("No se pudo abrir Studio. Comprueba la llave y la conexión.")}
 }
 if(session)return <Suspense fallback="Abriendo…"><Studio request={session.request}/></Suspense>
 return <main style={{minHeight:"100svh",display:"grid",placeItems:"center",background:"#f7f6f1",color:"#25382e",textAlign:"center",font:"14px Arial"}}>
 <section><small>ALAN NAVARRO / ACCESO PRIVADO</small><h1 style={{font:"48px Georgia"}}>Field <i>Notes</i></h1>
 <label style={{display:"inline-block",cursor:"pointer",padding:"16px 26px",background:"#24392f",color:"white",borderRadius:32}}>Abrir con mi llave<input type="file" hidden onChange={unlock}/></label>
 <p role="status">{error}</p><a style={{color:"inherit"}} href="/">Portfolio</a></section></main>
}
