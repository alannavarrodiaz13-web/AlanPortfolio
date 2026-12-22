import {useRef} from "react"
export default function Gallery({finish,title,views,position,select,index,Sheet,resolve}){
 const dialog=useRef(),start=useRef()
 const view=views[position]||views[0],src=resolve(view)
 const move=step=>select((position+step+views.length)%views.length)
 const paper=["Print","Frame"].includes(view.kind)
 const art=<div style={{"--finish":finish}} className={"productScene item"+index+" scene"+view.kind} onTouchStart={e=>start.current=e.touches[0].clientX} onTouchEnd={e=>{const dx=e.changedTouches[0].clientX-start.current;if(Math.abs(dx)>35)move(dx<0?1:-1)}}>
 {paper&&view.src==="original"&&index>=0&&index<3?<Sheet index={index}/>:src?<img className={paper?"fn-paper customSheet":""} alt={title+" · "+view.label} src={src} referrerPolicy="no-referrer"/>:<small>Preview unavailable</small>}
 </div>
 const controls=views.length>1&&<nav className="productViews" aria-label={title+" views"}>{views.map((v,i)=><button type="button" key={i} aria-pressed={i===position} onClick={()=>select(i)}>{v.label}</button>)}</nav>
 return <><button type="button" className="expandPiece" aria-label={"Enlarge "+title} onClick={()=>dialog.current.showModal()}>{art}</button>{controls}
 <dialog ref={dialog} className="pieceZoom" aria-label={title} onKeyDown={e=>{if(["ArrowLeft","ArrowRight"].includes(e.key))move(e.key==="ArrowLeft"?-1:1)}} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
 {art}{controls}<button type="button" className="pieceClose" aria-label="Close preview" onClick={()=>dialog.current.close()}>&times;</button></dialog></>
}
