const providers={
 Printify:["https://api.printify.com/v1","PRINTIFY_API_TOKEN"],
 Printful:["https://api.printful.com","PRINTFUL_API_TOKEN"]
}
// Copy the existing provider/variant structure, not the template's old artwork.
// A tote can have front/back placeholders, including empty or multilayer areas.
const printablePlaceholder=p=>p&&typeof p.position==="string"&&p.position.trim()&&p.position.length<=80&&!/embroider/i.test(p.position+" "+(p.decoration_method||""))
export function printifyTemplate(p){
 const variants=(p.variants||[]).filter(v=>v.is_enabled).map(({id,price,is_enabled})=>({id,price,is_enabled}))
 if(!variants.length)throw Error("El producto base no tiene variantes activadas.")
 const enabled=new Set(variants.map(v=>v.id))
 const areas=(p.print_areas||[]).filter(a=>Array.isArray(a.variant_ids)&&a.variant_ids.some(id=>enabled.has(id))).map(a=>({...a,variant_ids:a.variant_ids.filter(id=>enabled.has(id)),placeholders:(a.placeholders||[]).filter(printablePlaceholder)})).filter(a=>a.placeholders.length)
 const groups=variants.map(v=>[...new Set(areas.filter(a=>a.variant_ids.includes(v.id)).flatMap(a=>a.placeholders.map(p=>p.position)))])
 if(!areas.length||groups.some(g=>!g.length))throw Error("Hay variantes sin una zona de impresión fotográfica. Elige un producto base con zonas de impresión válidas.")
 if(areas.some(a=>new Set(a.placeholders.map(p=>p.position)).size!==a.placeholders.length))throw Error("El modelo tiene métodos de impresión incompatibles en la misma zona. Elige otro modelo de impresión.")
 const positions=[...new Set(groups.flat())].sort((a,b)=>a==="front"?-1:b==="front"?1:a==="back"?-1:b==="back"?1:a.localeCompare(b)).map(id=>({id,variants:groups.filter(g=>g.includes(id)).length,layered:areas.some(a=>a.placeholders.some(p=>p.position===id&&p.images?.length>1))}))
 const common=positions.find(p=>p.variants===variants.length)
 return {variants,areas,positions,groups:[...new Map(groups.map(g=>[JSON.stringify([...g].sort()),g])).values()],defaultPositions:common?[common.id]:positions.map(p=>p.id)}
}
export function printifyAreas(template,selected,imageId){
 const {positions,groups}=template
 const ids=selected===undefined&&positions.length===1?[positions[0].id]:selected
 if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!positions.some(p=>p.id===id))||groups.some(g=>!g.some(id=>ids.includes(id))))throw Error("Selecciona zonas de impresión válidas que cubran todas las variantes.")
 return template.areas.flatMap(a=>{
  const placeholders=a.placeholders.filter(p=>ids.includes(p.position)).map(p=>{
   const old=p.images?.length===1?p.images[0]:null
   const geometry=old&&[old.x,old.y,old.scale,old.angle].every(Number.isFinite)&&old.scale>0?{x:old.x,y:old.y,scale:old.scale,angle:old.angle}:{x:.5,y:.5,scale:1,angle:0}
   return {position:p.position,...(typeof p.decoration_method==="string"&&p.decoration_method?{decoration_method:p.decoration_method}:{}),images:[{id:imageId,...geometry}]}
  })
  if(!placeholders.length)return []
  const printDetails=["regular","mirror","off"].includes(a.print_details?.print_on_side)?{print_details:{print_on_side:a.print_details.print_on_side}}:{}
  return [{variant_ids:a.variant_ids,placeholders,...printDetails}]
 })
}
export async function supplier({provider,shop,model,title,positions},fileUrl){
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
  const {variants}=template
  if(!fileUrl)return {model:{id:String(p.id),name:p.title,variants:variants.length,positions:template.positions,groups:template.groups,defaultPositions:template.defaultPositions,ok:true}}
  // Validate the selection before any upload to Printify.
  try{printifyAreas(template,positions,"pending")}catch(e){return {error:e.message}}
  const image=await call("/uploads/images.json",{file_name:"photograph.png",url:fileUrl})
  const print_areas=printifyAreas(template,positions,image.id)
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
