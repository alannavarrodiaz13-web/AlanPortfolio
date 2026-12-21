import {useState,useRef,useEffect} from "react"
export const designs=[
 ["Elephants","Serengeti","elephants/1","A4"],
 ["Giraffe & Birds","Serengeti","giraffe/birds","A4"],
 ["Focus on the freedom","Garraf","artyy","A4"],
 ["Butterfly I","Garraf","btrfly","Tote"],
 ["Just here","Roses","boatyy","Case"]
]
const sizes={A5:[210,148],A4:[297,210],A3:[420,297],A2:[594,420],Tote:[240,260],Case:[100,205.33]}
export default function Studio(){
 const [id,pick]=useState(0),[title,name]=useState("Elephants"),[place,loc]=useState("Serengeti"),[format,size]=useState("A4"),[vertical,rotate]=useState(false),[src,photo]=useState("/photos/elephants/1.jpg"),[x,X]=useState(50),[y,Y]=useState(50),[zoom,Z]=useState(100),[year,date]=useState("2026"),[msg,info]=useState(""),[ready,set]=useState(false)
 const canvas=useRef()
 const paper=format.startsWith("A")
 function choose(i){
  const [t,p,f,s]=designs[i];pick(i);name(t);loc(p);photo("/photos/"+f+".jpg");size(s);rotate(i===2);X(50);Y(50);Z(100)
 }
 useEffect(()=>()=>{if(src.startsWith("blob:"))URL.revokeObjectURL(src)},[src])
 useEffect(()=>{
  let active=true;const im=new Image();set(false);info("Preparando…")
  im.onerror=()=>{if(active)info("Prueba con un JPEG o PNG.")}
  im.onload=()=>{
   if(!active)return
   const c=canvas.current,g=c.getContext("2d"),bag=format==="Tote",phone=format==="Case"
   let [w,h]=sizes[format];if(paper&&vertical)[w,h]=[h,w]
   const bleed=paper?4:0,k=phone?15:300/25.4
   c.width=Math.round((w+2*bleed)*k);c.height=Math.round((h+2*bleed)*k)
   g.scale(k,k);g.translate(bleed,bleed)
   if(paper){g.fillStyle="#fffdf7";g.fillRect(-bleed,-bleed,w+2*bleed+1,h+2*bleed+1)}
   const a=paper?w*(vertical?.081:.076):0,b=paper?h*(vertical?.04:.066):0,W=w-2*a,H=h*(phone?1:bag?.90:vertical?.889:.80)
   const scale=Math.max(W/im.width,H/im.height)*zoom/100
   g.save();g.beginPath();g.rect(a,b,W,H);g.clip();g.drawImage(im,a+(W-im.width*scale)*x/100,b+(H-im.height*scale)*y/100,im.width*scale,im.height*scale);g.restore()
   g.fillStyle="#282d26"
   if(phone){g.fillStyle="#fffdf7ed";g.fillRect(10,h-38,80,22);g.fillStyle="#282d26";g.textAlign="center";g.font="5px Georgia";g.fillText(title,50,h-28,72);g.font="2px Arial";g.fillText(place.toUpperCase()+" / "+year+"   ·   A L A N   N A V A R R O",50,h-21,72)}
   else{
    const base=bag?h*.965:h*(vertical?.96:.947)
    g.font=W*.027+"px Georgia";g.fillText(title,a,base,W*.51)
    g.textAlign="right";g.font=W*.013+"px Arial";g.fillText(place.toUpperCase()+" / "+year+"   ·   A L A N   N A V A R R O",w-a,base,W*.46)
   }
   const dpi=Math.floor(25.4/scale)
   info(c.width+" × "+c.height+" px · Foto ≈ "+dpi+" ppp"+(dpi<200?" · Mejor usa el original de mayor resolución.":""));set(true)
  };im.src=src;return()=>{active=false}
 },[src,title,place,year,format,vertical,x,y,zoom,paper])
 function save(){const a=document.createElement("a");a.download=title+"-"+format+".png";a.href=canvas.current.toDataURL();a.click()}
 return <main className="fnStudio"><style>{`
 .fnStudio{min-height:100svh;background:#f8f7f2;color:#25382e;padding:5vw;display:grid;grid-template-columns:1fr minmax(290px,32%);gap:4vw;font:14px Arial}
 .fnStudio section{display:grid;align-content:center;gap:12px;min-width:0}
 .fnStudio canvas{max-width:92%;max-height:72vh;box-shadow:0 12px 36px #30261029}
 .fnStudio label{display:grid;gap:5px;font:12px Arial}
 .fnStudio input,.fnStudio select,.fnStudio button{width:100%;min-width:0;border:1px solid #d5d7cf;background:white;border-radius:12px;padding:9px;color:inherit;font:15px Arial;accent-color:#324b3a}
 .fnStudio button{background:#263c30;color:white;padding:15px;cursor:pointer}
 .fnStudio h1{font:42px Georgia;margin:0}
 @media(max-width:740px){.fnStudio{grid-template-columns:100%}.fnStudio canvas{max-height:38vh}}
 `}</style>
 <section style={{background:"#e6e3da",justifyItems:"center",padding:"25px 0"}}><canvas ref={canvas}/><small style={{maxWidth:"90%"}}>{msg}</small></section>
 <section><small>ALAN NAVARRO / ESTUDIO</small><h1>Field <i>Notes</i></h1>
 <label>Plantilla<select value={id} onChange={e=>choose(+e.target.value)}>{designs.map(([t,,,f],i)=><option key={i} value={i}>{t} · {f}</option>)}</select></label>
 <label>Cambiar foto sin subirla a internet<input type="file" accept="image/*" onChange={e=>{if(e.target.files[0])photo(URL.createObjectURL(e.target.files[0]));e.target.value=""}}/></label>
 <label>Formato<select value={format} onChange={e=>size(e.target.value)}>{Object.keys(sizes).map(f=><option key={f}>{f}</option>)}</select></label>
 {paper&&<select aria-label="Orientación" value={+vertical} onChange={e=>rotate(!!+e.target.value)}><option value="0">Horizontal</option><option value="1">Vertical</option></select>}
 {[[title,name,"Título"],[place,loc,"Lugar"],[year,date,"Año"]].map(([v,s,t])=><label key={t}>{t}<input value={v} onChange={e=>s(e.target.value)}/></label>)}
 {[[x,X,"Horizontal"],[y,Y,"Vertical"],[zoom,Z,"Zoom"]].map(([v,s,t],i)=><label key={t}>{t}<input type="range" min={i===2?100:0} max={i===2?250:100} value={v} onChange={e=>s(+e.target.value)}/></label>)}
 <small>{paper?"Incluye 4 mm de sangrado por lado.":format==="Case"?"Comprueba el hueco de la cámara en Gelato.":"Fondo transparente para algodón natural."}</small>
 <button disabled={!ready} onClick={save}>Descargar PNG</button></section></main>
}
