import {listStoreProducts,getGelatoApiKey} from "../../server/lib/gelato.js"
import {gelatoProductSpec} from '../../src/shopPresentation.js'
import {store} from "../../server/lib/field.js"
export async function gelatoStoreItems(editor=false){
  const list=await listStoreProducts(store)
  const products=await Promise.all(list.filter(p=>!["deleted","removed","archived"].includes(String(p.status).toLowerCase())).filter(p=>editor||p.status==="active"&&p.variants?.some(v=>v.connectionStatus==="connected")).map(async p=>{
   let photos=[],images=[],details=[],status=p.status
   try{
    const r=await fetch("https://ecommerce.gelatoapis.com/v1/stores/"+store+"/products/"+encodeURIComponent(p.id),{headers:{"X-API-KEY":getGelatoApiKey()},signal:AbortSignal.timeout(4500)})
    if([404,410].includes(r.status))return null
    if(r.ok){
     const data=await r.json()
     details=data.variants||[];status=data.status||status
     images=(data.productImages||[]).filter(i=>i.fileUrl?.startsWith("https://")).sort((a,b)=>Number(b.isPrimary)-Number(a.isPrimary))
     photos=[...new Map(images.map(i=>[i.fileUrl.split("?")[0],i.fileUrl])).values()]
    }
   }catch{}
   if(["deleted","removed","archived"].includes(String(status).toLowerCase()))return null
   if(!photos.length&&p.previewUrl?.startsWith("https://"))photos=[p.previewUrl]
   const candidates=(p.variants||[]).length?p.variants:details
   return {id:p.id,title:p.title,image:photos[0],photos,...(editor?{status}:{}),variants:candidates.filter(v=>editor||v.connectionStatus==="connected"||p.variants?.some(x=>x.id===v.id&&x.connectionStatus==="connected")).map(v=>{
    const d=details.find(x=>x.id===v.id),listed=p.variants?.find(x=>x.id===v.id)
    const photo=images.find(i=>i.variantId===v.id||i.variantIds?.includes(v.id)||i.productVariantIds?.includes(v.id))?.fileUrl||d?.previewUrl||v.previewUrl
    const productUid=d?.productUid||v.productUid||listed?.productUid||null
    return {id:v.id,spec:gelatoProductSpec(productUid),title:v.title||listed?.title||p.title,photo:photo?.startsWith("https://")?photo:null,...(editor?{connectionStatus:d?.connectionStatus||v.connectionStatus||listed?.connectionStatus,productUid}:{})}
   })}
  }))
  // Active products without a provider mockup can be shown if the owner
  // adds their own image. Defaults keep these products hidden in Shop.
  return products.filter(p=>p&&(editor||p.variants.length))
}
export default async function handler(req,res){
 if(req.method!=="GET")return res.status(405).end()
 try{
  const products=await gelatoStoreItems()
  res.setHeader("Cache-Control","public, max-age=0, s-maxage=20")
  res.json({products})
 }catch{res.status(502).json({error:"Store temporarily unavailable"})}
}
