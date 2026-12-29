import {useRef,useState} from "react"
// Older products only saved the small public print. Locate the rectangular
// image on its white sheet, excluding the caption below it.
function showPhoto(event){
 const img=event.currentTarget
 if(img.src.startsWith('data:')||!img.naturalWidth||img.naturalWidth>1600||img.naturalHeight>1600)return
 try{
  const c=document.createElement('canvas'),w=c.width=img.naturalWidth,h=c.height=img.naturalHeight
  const ctx=c.getContext('2d')
  ctx.drawImage(img,0,0)
  const data=ctx.getImageData(0,0,w,h).data,cols=new Uint16Array(w),rows=new Uint16Array(h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const k=(y*w+x)*4
   if(data[k+3]>200&&Math.min(data[k],data[k+1],data[k+2])<228){cols[x]++;rows[y]++}
  }
  const limits=(a,t)=>{
   let best=[0,0],start=0
   for(let i=0;i<a.length;i++)if(a[i]<t)start=i+1
   else if(i+1-start>best[1]-best[0])best=[start,i+1]
   return best
  }
  const [x,r]=limits(cols,h*.12),[y,b]=limits(rows,w*.12)
  if(r-x<w*.5||b-y<h*.45||x<2||y<2||r>w-2||b>h-2)return
  c.width=r-x;c.height=b-y;ctx.drawImage(img,-x,-y)
  img.src=c.toDataURL('image/jpeg',.95)
  return true
 }catch{ /* Keep the public preview when the browser cannot read its pixels. */ }
}
// An unloaded image has no intrinsic aspect ratio. Keep its outline and
// shadow hidden until the actual pixels are decoded at their final size.
export async function decodedPreview(img){
 const src=img.src
 if(!img.complete||!img.naturalWidth)return false
 try{await img.decode?.()}catch{ /* Older Safari can reject decode on a loaded image. */ }
 return img.src===src&&img.complete&&img.naturalWidth>0
}
function GalleryImage({src,paper,trimPaper,alt}){
 const [ready,setReady]=useState(false),[failed,setFailed]=useState(false)
 async function loaded(event){
  const img=event.currentTarget
  if(trimPaper&&showPhoto(event))return // Wait for the cropped photograph's own load.
  if(await decodedPreview(img)&&img.isConnected)setReady(true)
 }
 if(failed)return <small>Preview unavailable</small>
 return <img onLoad={loaded} onError={()=>setFailed(true)} className={(paper?"fn-paper customSheet ":"")+"galleryImage"} data-ready={ready?"true":"false"} decoding="async" alt={alt} src={src} referrerPolicy="no-referrer"/>
}
export default function Gallery({finish,title,views,position,select,index,Sheet,resolve}){
 const dialog=useRef(),start=useRef()
 const view=views[position]||views[0],src=resolve(view)
 const move=step=>select((position+step+views.length)%views.length)
 const paper=["Print","Frame"].includes(view.kind)
 const art=<div style={{"--finish":finish}} className={"productScene item"+index+" scene"+view.kind} onTouchStart={e=>start.current=e.touches[0].clientX} onTouchEnd={e=>{const dx=e.changedTouches[0].clientX-start.current;if(Math.abs(dx)>35)move(dx<0?1:-1)}}>
 {paper&&view.src==="original"&&index>=0&&index<3?<Sheet index={index}/>:src?<GalleryImage key={src+view.kind} {...{src,paper,trimPaper:view.trimPaper,alt:title+" · "+view.label}}/>:<small>Preview unavailable</small>}
 </div>
 const controls=views.length>1&&<nav className="productViews" aria-label={title+" views"}>{views.map((v,i)=><button type="button" key={i} aria-pressed={i===position} onClick={()=>select(i)}>{v.label}</button>)}</nav>
 return <><button type="button" className="expandPiece" aria-label={"Enlarge "+title} onClick={()=>dialog.current.showModal()}>{art}</button>{controls}
 <dialog ref={dialog} className="pieceZoom" aria-label={title} onKeyDown={e=>{if(["ArrowLeft","ArrowRight"].includes(e.key))move(e.key==="ArrowLeft"?-1:1)}} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
 {art}{controls}<button type="button" className="pieceClose" aria-label="Close preview" onClick={()=>dialog.current.close()}>&times;</button></dialog></>
}
