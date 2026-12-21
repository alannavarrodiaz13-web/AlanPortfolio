import {useRef,useState} from "react"
import {designs} from "./designs"

function Phone({src,model}){
 const pro=model.includes("Pro"),single=/Air|17e|16e|SE|^iPhone (?:[1-8](?!\d)|[34]G|XR|$)/.test(model)&&!model.includes("Plus")
 const wide=/1[78] Pro|Air/.test(model)
 return <div className="caseShell" style={{backgroundImage:"url("+src+")"}}>
  <div className="cameraBlock" style={{width:wide?"91%":single?"28%":"53%",height:single?"14%":"26%"}}>
   <i/>{!single&&<i/>}{pro&&<i/>}
  </div>
 </div>
}

export default function Gallery({index,Sheet,photos=[],product,onView,model}){
 const [view,set]=useState(null),dialog=useRef(),start=useRef()
 const [title,,file]=designs[index]||[product]
 const path="/photos/"+file+".jpg",src=window.portfolioPhotos?.[path]??path
 const labels=product?photos.map((_,i)=>"View "+(i+1)):index<3?["Print",...(index===0&&photos[0]?["Mockup"]:[]),"Frame","Photograph"]:index===3?[...photos.map((_,i)=>"Tote "+(i+1)),"Photograph","Detail"]:["Case","Angle","Detail","Photograph"]
 const label=labels.includes(view)?view:labels[0],position=labels.indexOf(label)
 const select=i=>{set(labels[i]);onView?.(labels[i])}
 const move=step=>select((position+step+labels.length)%labels.length)
 const mock=product||index===3?photos[position]:label==="Mockup"?photos[0]:null
 const art=<div className={"productScene item"+index+" scene"+label} onTouchStart={e=>start.current=e.touches[0].clientX} onTouchEnd={e=>{const dx=e.changedTouches[0].clientX-start.current;if(Math.abs(dx)>35)move(dx<0?1:-1)}}>
 {mock?<img loading="lazy" referrerPolicy="no-referrer" alt={title} src={mock}/>:label==="Print"||label==="Frame"?<Sheet index={index}/>:index===4&&label!=="Photograph"?<Phone src={src} model={model}/>:<img src={src} alt={title}/>}
 </div>
 const controls=labels.length>1&&<nav className="productViews" aria-label={title+" views"}>{labels.map((l,i)=><button key={l} aria-pressed={l===label} onClick={()=>select(i)}>{l}</button>)}</nav>
 return <><button className="expandPiece" aria-label={"Enlarge "+title} onClick={()=>dialog.current.showModal()}>{art}</button>{controls}
 <dialog ref={dialog} className="pieceZoom" aria-label={title} onKeyDown={e=>{if(["ArrowLeft","ArrowRight"].includes(e.key))move(e.key==="ArrowLeft"?-1:1)}} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
 {art}{controls}<button className="pieceClose" aria-label="Close preview" onClick={()=>dialog.current.close()}>&times;</button></dialog></>
}
