// Preserve the current shop and template when refreshing the connection.
export async function loadSupplierSelection(request,provider,shop="",model=""){
 if(provider==="Gelato")return {shops:[],models:[],shop:"",model:""}
 const send=async body=>{const r=await request({action:"supplierList",provider,...body});if(r.error)throw Error(r.error);return r}
 const result=await send({})
 if(provider!=="Printify"){
  const models=result.models||[]
  return {shops:[],models,shop:"",model:models.some(m=>String(m.id)===String(model))?String(model):""}
 }
 const shops=result.shops||[]
 const selected=shops.find(s=>String(s.id)===String(shop))||shops.find(s=>s.name.trim().toLowerCase()==="kyssd")||(shops.length===1?shops[0]:null)
 if(!selected)return {shops,models:[],shop:"",model:""}
 const nextShop=String(selected.id)
 let models
 try{models=(await send({shop:nextShop})).models||[]}catch(e){return {shops,models:[],shop:nextShop,model:"",error:"La tienda está conectada, pero no se pudieron consultar sus productos: "+e.message}}
 const nextModel=models.some(m=>String(m.id)===String(model))?String(model):""
 return {shops,models,shop:nextShop,model:nextModel}
}

export function publishRequirements({provider,shop,model,modelCheck,ready,hasOriginal,sourceLong,title,format,paper,pending}){
 const missing=[]
 if(!hasOriginal)missing.push("Carga el JPG original (desde R2 o tu dispositivo). La copia web no sirve para imprimir.")
 else if(sourceLong<2400)missing.push("La imagen debe tener como mínimo 2400 píxeles en el lado largo.")
 if(!ready)missing.push("Espera a que la vista previa esté preparada.")
 if(!title.trim())missing.push("Escribe el nombre del producto.")
 if(provider==="Printify"){
  if(!shop)missing.push("Elige la tienda de Printify.")
  else if(!model)missing.push("Selecciona un producto base del mismo tipo que tu diseño.")
  else if(modelCheck?.shop!==shop||modelCheck?.model!==model||!modelCheck.ok)missing.push(modelCheck?.message||"Comprueba la compatibilidad del producto base.")
 }else if(provider==="Gelato"){
  if(paper&&format!=="A4")missing.push("Selecciona A4 para publicar una lámina en Gelato; otros tamaños solo admiten exportación.")
  if(pending)missing.push("Hay un producto de Gelato pendiente de terminar.")
 }else if(!model)missing.push("Selecciona un producto base.")
 return missing
}
