import {useEffect,useRef,useState} from "react"

// Hide partially decoded scans; preserve native lazy loading and cached image reuse.
export default function SmoothPhoto({src,alt,className="",...props}){
 const ref=useRef(null),[ready,setReady]=useState(false),[failed,setFailed]=useState(false)
 useEffect(()=>{
  let alive=true
  const image=ref.current
  const show=()=>{if(alive)setReady(true)}
  const finish=()=>{if(typeof image.decode==="function")image.decode().then(show,()=>{if(image.naturalWidth)show()});else show()}
  const fail=()=>{if(alive){setFailed(true);setReady(true)}}
  image.addEventListener("load",finish)
  image.addEventListener("error",fail)
  if(image.complete){if(image.naturalWidth)finish();else if(image.currentSrc)fail()}
  return ()=>{alive=false;image.removeEventListener("load",finish);image.removeEventListener("error",fail)}
 },[src])
 return <img {...props} ref={ref} src={src} alt={alt} decoding="async" className={className+" smooth-photo"+(ready?" is-ready":"")+(failed?" is-failed":"")}/>
}
