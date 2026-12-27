import {useEffect,useState} from "react"
import {projects as baseProjects} from "./data.js"
import {galleryDestinations,mergePhotos} from "./galleryCollections.js"
import {orderItems} from "./displayOrder.js"
const empty={photos:[],prices:{},collections:[],places:[],revision:""}
export const galleryPrice=(data,id)=>data.prices?.[id]??995
export async function fetchGallery(){
 const r=await fetch("/api/photograph?gallery=1",{cache:"no-store",signal:AbortSignal.timeout(25000)})
 if(!r.ok)throw Error("No se pudo consultar la galeria (servidor "+r.status+"). Reintenta sin cerrar Studio.")
 const d=await r.json()
 if(!Array.isArray(d.photos)||typeof d.revision!=="string")throw Error("Galería no disponible")
 return d
}
export function useGallery(){
 const [data,setData]=useState(empty),[error,setError]=useState(""),[loaded,setLoaded]=useState(false)
 async function refresh(){try{const d=await fetchGallery();setData(d);setLoaded(true);setError("");return d}catch(e){setError(e.message);throw e}}
 useEffect(()=>{const reload=()=>refresh().catch(()=>{});reload();window.addEventListener("focus",reload);return ()=>window.removeEventListener("focus",reload)},[])
 return {data,projects:orderItems(mergePhotos(baseProjects,data.photos),data.photoOrder),destinations:galleryDestinations(data),refresh,error,loaded}
}
