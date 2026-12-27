const providers={
 Printify:["https://api.printify.com/v1","PRINTIFY_API_TOKEN"],
 Printful:["https://api.printful.com","PRINTFUL_API_TOKEN"]
}
// Printify creation is intentionally restricted to a reusable single-image design.
export function printifyTemplate(p){
 const variants=(p.variants||[]).filter(v=>v.is_enabled).map(({id,price,is_enabled})=>({id,price,is_enabled}))
 if(!variants.length)throw Error("El producto base no tiene variantes activadas.")
 const enabled=new Set(variants.map(v=>v.id))
 const areas=(p.print_areas||[]).filter(a=>a.variant_ids.some(id=>enabled.has(id)))
 if(!areas.length||areas.some(a=>a.placeholders.length!==1||a.placeholders[0].images.length!==1))throw Error("Elige un modelo con una sola imagen por variante. Este modelo tiene varias posiciones o imágenes, o no tiene diseño de impresión.")
 if(variants.some(v=>!areas.some(a=>a.variant_ids.includes(v.id))))throw Error("Hay variantes activadas sin área de impresión. Elige otro producto base.")
 return {variants,areas}
}
export async function supplier({provider,shop,model,title},fileUrl){
 if(!Object.hasOwn(providers,provider))throw Error()
 const [origin,variable]=providers[provider],token=process.env[variable]
 if(!token)return {error:"Falta "+variable+" en Vercel."}
 const printify=provider==="Printify"
 async function call(path,body){
  const headers={Authorization:"Bearer "+token,"Content-Type":"application/json","User-Agent":"AlanPortfolio/1.0"}
  if(!printify&&process.env.PRINTFUL_STORE_ID)headers["X-PF-Store-Id"]=process.env.PRINTFUL_STORE_ID
  const r=await fetch(origin+path,{method:body?"POST":"GET",redirect:"error",headers,body:JSON.stringify(body),signal:AbortSignal.timeout(20000)})
  if(!r.ok)throw Error()
  const data=await r.json()
  return printify?data:data.result
 }
 if(printify&&!shop&&!fileUrl)return {shops:(await call("/shops.json")).map(s=>({id:s.id,name:s.title}))}
 if(printify&&!/^\d+$/.test(shop))throw Error()
 const path=printify?"/shops/"+shop+"/products":"/store/products"
 if(!fileUrl&&(!printify||!model)){
  const items=printify?(await call(path+".json?limit=50")).data:await call(path+"?limit=100")
  return {models:items.map(p=>({id:String(p.id),name:p.title||p.name}))}
 }
 if(typeof model!=="string"||!/^\w{1,80}$/.test(model))throw Error()
 if(printify){
  const p=await call(path+"/"+model+".json")
  let template
  try{template=printifyTemplate(p)}catch(e){return {error:e.message}}
  const {variants,areas}=template
  if(!fileUrl)return {model:{id:String(p.id),name:p.title,variants:variants.length,ok:true}}
  const image=await call("/uploads/images.json",{file_name:"photograph.png",url:fileUrl})
  const print_areas=areas.map(a=>{
   const {position,images}=a.placeholders[0],{x,y,scale,angle}=images[0]
   return {variant_ids:a.variant_ids.filter(id=>variants.some(v=>v.id===id)),placeholders:[{position,images:[{id:image.id,x,y,scale,angle}]}]}
  })
  const created=await call(path+".json",{title,description:title+" / Alan Navarro",blueprint_id:p.blueprint_id,print_provider_id:p.print_provider_id,variants,print_areas,visible:false})
  return {id:created.id}
 }
 const p=await call(path+"/"+model)
 const variants=p.sync_variants.filter(v=>v.variant_id&&!v.is_ignored)
 if(!variants.length||variants.some(v=>v.files.filter(f=>f.type!=="preview").length!==1))return {error:"Usa una plantilla sincronizada con una posición de impresión."}
 const sync_variants=variants.map(v=>({variant_id:v.variant_id,retail_price:v.retail_price,files:[{type:v.files.find(f=>f.type!=="preview").type,url:fileUrl}]}))
 const result=await call(path,{sync_product:{name:title},sync_variants})
 return {id:result.id}
}
