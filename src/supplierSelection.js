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

export function printPositionLabel(id){
 const names={front:"Delante",back:"Detrás",left:"Izquierda",right:"Derecha",wrap:"Envolvente",front_side:"Delante",back_side:"Detrás"}
 return Object.hasOwn(names,id)?names[id]:id.replace(/[_-]/g," ")
}
export function validPrintPositions(model,positions){
 return !!(Array.isArray(positions)&&positions.length&&new Set(positions).size===positions.length&&Array.isArray(model?.positions)&&positions.every(id=>model.positions.some(p=>p.id===id))&&Array.isArray(model?.groups)&&model.groups.length&&model.groups.every(g=>g.some(id=>positions.includes(id))))
}
export function publishRequirements({provider,shop,model,modelCheck,printPositions=[],gelatoSelection,ready,hasOriginal,sourceLong,productName,format,paper,pending}){
 const missing=[]
 if(!hasOriginal)missing.push("Carga el JPG original (desde R2 o tu dispositivo). La copia web no sirve para imprimir.")
 else if(sourceLong<2400)missing.push("La imagen debe tener como mínimo 2400 píxeles en el lado largo.")
 if(!ready)missing.push("Espera a que la vista previa esté preparada.")
 if(!productName?.trim())missing.push("Escribe el nombre del producto para la tienda. No se imprimirá en el diseño.")
 else if(productName.trim().length>100)missing.push("El nombre del producto debe tener como máximo 100 caracteres.")
 if(provider==="Printify"){
  if(!shop)missing.push("Elige la tienda de Printify.")
  else if(!model)missing.push("Selecciona un producto base del mismo tipo que tu diseño.")
  else if(modelCheck?.shop!==shop||modelCheck?.model!==model||!modelCheck.ok)missing.push(modelCheck?.message||"Comprueba la compatibilidad del producto base.")
  else if(!validPrintPositions(modelCheck,printPositions))missing.push("Elige al menos una zona de impresión que esté disponible para cada variante.")
 }else if(provider==="Gelato"){
  if(!gelatoSelection?.valid)missing.push("Consulta una plantilla de Gelato y selecciona sus variantes compatibles.")
  else if(paper!==(gelatoSelection.finish!=="Other"))missing.push("Elige un diseño de lámina para papel o marco; para otros productos selecciona su área de impresión.")
 }else if(!model)missing.push("Selecciona un producto base.")
 return missing
}
