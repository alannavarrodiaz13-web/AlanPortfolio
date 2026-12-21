import {useRef,useState} from "react"
import {designs} from "./Studio"

export default function Gallery({index,Sheet}){
 const [view,set]=useState(0),dialog=useRef(),start=useRef()
 const [title,,file]=designs[index]
 const src="/photos/"+file+".jpg"
 const labels=index<3?["Print","Photograph"]:["Photograph","Detail"]
 const art=<div className={"productScene item"+index} onTouchStart={e=>start.current=e.touches[0].clientX} onTouchEnd={e=>{if(Math.abs(e.changedTouches[0].clientX-start.current)>35)set(v=>1-v)}}>
 {index<3&&!view?<Sheet index={index}/>:<img src={window.portfolioPhotos?.[src]??src} alt={title} style={{width:"100%",height:"100%",objectFit:index>=3&&view?"cover":"contain",transform:index>=3&&view?"scale(1.55)":"none",transition:"transform .4s"}}/>}
 </div>
 const controls=<nav className="productViews" aria-label={title+" views"}>{labels.map((label,i)=><button key={i} aria-pressed={i===view} onClick={()=>set(i)}>{label}</button>)}</nav>
 return <><button className="expandPiece" aria-label={"Enlarge "+title} onClick={()=>dialog.current.showModal()}>{art}</button>{controls}
 <dialog ref={dialog} className="pieceZoom" aria-label={title} onKeyDown={e=>{if(["ArrowLeft","ArrowRight"].includes(e.key))set(v=>1-v)}} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
 {art}{controls}<button className="pieceClose" aria-label="Close preview" onClick={()=>dialog.current.close()}>×</button></dialog></>
}
