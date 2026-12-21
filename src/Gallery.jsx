import {useRef,useState} from "react"
import {designs} from "./designs"

export default function Gallery({index,Sheet,photos=[],product}){
 const [view,set]=useState(0),dialog=useRef(),start=useRef()
 const [title,,file]=designs[index]||[product]
 const src="/photos/"+file+".jpg"
 const labels=[...photos.map((_,i)=>"View "+(i+1)),...(product?[]:index<3?["Print","Photograph"]:["Photograph","Detail"])]
 const move=()=>set(i=>(i+1)%labels.length)
 const art=<div className={"productScene item"+index} onTouchStart={e=>start.current=e.touches[0].clientX} onTouchEnd={e=>{if(Math.abs(e.changedTouches[0].clientX-start.current)>35)move()}}>
 {photos[view]?<img loading="lazy" referrerPolicy="no-referrer" alt={title} src={photos[view]} style={{width:"100%",height:"100%",objectFit:"contain"}}/>:index<3&&view===photos.length?<Sheet index={index}/>:<img src={window.portfolioPhotos?.[src]??src} alt={title} style={{width:"100%",height:"100%",objectFit:index>=3&&view?"cover":"contain",transform:index>=3&&view?"scale(1.55)":"none",transition:"transform .4s"}}/>}
 </div>
 const controls=labels.length>1&&<nav className="productViews" aria-label={title+" views"}>{labels.map((label,i)=><button key={i} aria-pressed={i===view} onClick={()=>set(i)}>{label}</button>)}</nav>
 return <><button className="expandPiece" aria-label={"Enlarge "+title} onClick={()=>dialog.current.showModal()}>{art}</button>{controls}
 <dialog ref={dialog} className="pieceZoom" aria-label={title} onKeyDown={e=>{if(["ArrowLeft","ArrowRight"].includes(e.key))move()}} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
 {art}{controls}<button className="pieceClose" aria-label="Close preview" onClick={()=>dialog.current.close()}>×</button></dialog></>
}
