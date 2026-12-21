import {listStoreProducts,getGelatoApiKey} from "../lib/gelato.js"
import {store} from "../lib/field.js"
export default async function handler(req,res){
 if(req.method!=="GET")return res.status(405).end()
 try{
  const list=await listStoreProducts(store)
  const products=await Promise.all(list.filter(p=>p.status==="active"&&p.variants.some(v=>v.connectionStatus==="connected")).map(async p=>{
   let photos=[]
   try{
    const r=await fetch("https://ecommerce.gelatoapis.com/v1/stores/"+store+"/products/"+encodeURIComponent(p.id),{headers:{"X-API-KEY":getGelatoApiKey()},signal:AbortSignal.timeout(4500)})
    if(r.ok)photos=(await r.json()).productImages.sort((a,b)=>Number(b.isPrimary)-Number(a.isPrimary)).map(i=>i.fileUrl).filter(x=>x?.startsWith("https://"))
   }catch{}
   if(!photos.length&&p.previewUrl?.startsWith("https://"))photos=[p.previewUrl]
   return {id:p.id,title:p.title,image:photos[0],photos,variants:p.variants.filter(v=>v.connectionStatus==="connected").map(v=>({id:v.id,title:v.title||p.title}))}
  }))
  res.setHeader("Cache-Control","public, max-age=30, s-maxage=90")
  res.json({products:products.filter(p=>p.image)})
 }catch{res.status(502).json({error:"Store temporarily unavailable"})}
}
