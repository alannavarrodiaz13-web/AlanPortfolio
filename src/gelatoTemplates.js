export const gelatoTemplateIds={Tote:"73145ae0-3aed-4378-a4cf-4b18ff66d06d",Case:"d76e2124-f80c-4a80-95a8-322e694aea1b",landscape:"4a349e1c-166f-499b-8a1f-41d564d549e7",portrait:"3fab31ab-0030-4a1f-8708-5b14078c1d2a"}
export const validTemplateId=id=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
export function templatePlan(t,id){
 if(!validTemplateId(id))throw Error('ID de plantilla inválido.')
 if(!t||t.id!==id)throw Error('Gelato no confirmó el ID de esta plantilla. '+(validTemplateId(t?.id)?'Referencia devuelta: '+t.id:'Comprueba Copy Template ID en Gelato.'))
 if(!Array.isArray(t.variants)||!t.variants.length)throw Error('Gelato devolvió la plantilla sin variantes. Revisa las zonas de imagen y las variantes en Templates.')
 if(t.variants.length>250)throw Error('Gelato devolvió '+t.variants.length+' variantes. El máximo por plantilla es 250.')
 const variants=t.variants.map(v=>{
  const p=v.imagePlaceholders?.[0]
  const valid=validTemplateId(v.id)&&typeof v.productUid==='string'&&v.productUid.length<=500&&v.imagePlaceholders?.length===1&&typeof p?.name==='string'&&p.name.length>0&&p.name.length<=200&&[p.width,p.height].every(n=>Number.isFinite(n)&&n>=10&&n<=1500)
  return {id:v.id,title:String(v.title||v.id).slice(0,200),uid:v.productUid,finish:String(v.productUid||'').startsWith('flat_')?'Print':String(v.productUid||'').startsWith('framed_')?'Frame':'Other',...(valid?{width:p.width,height:p.height,placeholder:p.name,area:p.printArea||'front'}:{}),compatible:!!valid}
 })
 if(new Set(variants.map(v=>v.id)).size!==variants.length)throw Error('Gelato devolvió variantes duplicadas.')
 return {id,name:String(t.templateName||t.title||id).slice(0,160),variants}
}
export const areaKey=v=>[v.width,v.height].join('x')
export function selectedTemplateVariants(plan,ids){
 if(!Array.isArray(ids)||!ids.length||ids.length>250||new Set(ids).size!==ids.length)throw Error('Selecciona al menos una variante válida.')
 const selected=ids.map(id=>plan.variants.find(v=>v.id===id))
 if(selected.some(v=>!v?.compatible))throw Error('La plantilla ha cambiado o contiene zonas de impresión incompatibles.')
 // Paper and framed products must remain separate supplier products so they can be linked correctly in Shop.
 if(new Set(selected.map(v=>v.finish)).size!==1)throw Error('Selecciona un solo acabado por producto: lámina sin marco, con marco u otro.')
 if(new Set(selected.map(v=>v.area)).size!==1)throw Error('Las variantes deben utilizar la misma zona de impresión.')
 if(new Set(selected.map(areaKey)).size>24)throw Error('Selecciona como máximo 24 áreas de impresión diferentes.')
 return selected
}
export function templateFiles(plan,files){
 if(!Array.isArray(files))throw Error('Faltan archivos de impresión.')
 const variants=selectedTemplateVariants(plan,files.map(f=>f.id))
 const paths=new Map(),areas=new Map()
 for(const v of variants){
  const f=files.find(f=>f.id===v.id)
  if(f.width!==v.width||f.height!==v.height||typeof f.pathname!=='string'||!/^field\/[a-f0-9-]{36}\.png$/.test(f.pathname))throw Error('Las medidas de la plantilla han cambiado. Consulta la plantilla y vuelve a exportar.')
  const area=areaKey(v)
  if(paths.has(f.pathname)&&paths.get(f.pathname)!==area||areas.has(area)&&areas.get(area)!==f.pathname)throw Error('Los archivos no corresponden a sus áreas de impresión.')
  paths.set(f.pathname,area);areas.set(area,f.pathname)
 }
 return variants.map(v=>({...v,pathname:files.find(f=>f.id===v.id).pathname}))
}

export function gelatoCreationPayload(plan,selected,title,urls){
 return {title,description:title+" / Alan Navarro",templateId:plan.id,publishProduct:true,isVisibleInTheOnlineStore:false,variants:selected.map(v=>{
  const fileUrl=urls.get(v.pathname);if(typeof fileUrl!=="string"||!fileUrl.startsWith("https://"))throw Error("Falta un archivo privado de impresión.")
  return {templateVariantId:v.id,imagePlaceholders:[{name:v.placeholder,fileUrl,fitMethod:"meet"}]}
 })}
}
