import {get,put} from '@vercel/blob'
import {randomUUID} from 'node:crypto'
const path='showcase/catalog.json'
const id=/^[\w-]{1,100}$/
export async function catalog(){
 const result=await get(path,{access:'private',useCache:false})
 return result?await new Response(result.stream).json():{revision:'',cards:{}}
}
export async function publicShop(req,res){
 try{
  const image=req.query?.image
  if(image!==undefined){
   if(typeof image!=='string'||!/^[a-f0-9-]{36}$/.test(image))return res.status(404).end()
   const file=await get('showcase/photos/'+image+'.jpg',{access:'private'})
   if(!file)return res.status(404).end()
   res.setHeader('Content-Type','image/jpeg')
   res.setHeader('X-Content-Type-Options','nosniff')
   res.setHeader('Cache-Control','public,max-age=31536000,immutable')
   return res.end(Buffer.from(await new Response(file.stream).arrayBuffer()))
  }
  return res.json(await catalog())
 }catch{return res.status(503).json({error:'No se pudo leer la tienda.'})}
}
const validId=s=>typeof s==='string'&&id.test(s)&&!Object.hasOwn(Object.prototype,s)
const short=s=>typeof s==='string'&&s.length<=200
const source=s=>typeof s==='string'&&/^(original|gelato:\d{1,4}|photo:[a-f0-9-]{36})$/.test(s)
function valid(c){
 return c&&short(c.title)&&short(c.description)&&typeof c.hidden==='boolean'&&
 Array.isArray(c.disabled)&&c.disabled.every(validId)&&Array.isArray(c.views)&&c.views.length>0&&c.views.length<=30&&
 c.views.every(v=>v&&short(v.label)&&v.label.trim()&&['Print','Frame','Photograph','Detail','Mockup'].includes(v.kind)&&source(v.src)&&
 typeof v.models==='object'&&v.models&&!Array.isArray(v.models)&&Object.entries(v.models).every(([k,s])=>validId(k)&&source(s)))
}
export async function editShop(body,res){
 try{
  if(body.action==='shopPhoto'){
   if(typeof body.data!=='string'||body.data.length>3500000)throw Error()
   const bytes=Buffer.from(body.data,'base64')
   if(bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)throw Error()
   const key=randomUUID()
   await put('showcase/photos/'+key+'.jpg',bytes,{access:'private',contentType:'image/jpeg',addRandomSuffix:false})
   return res.json({source:'photo:'+key})
  }
  const {cards,revision}=body
  if(!cards||Array.isArray(cards)||typeof cards!=='object'||!Object.entries(cards).every(([k,c])=>validId(k)&&valid(c)))
   return res.status(400).json({error:'Revisa los nombres de las vistas y los campos de la ficha.'})
  const current=await get(path,{access:'private',useCache:false})
  if((current?(await new Response(current.stream).json()).revision:'')!==revision)
   return res.status(409).json({error:'Hay cambios más recientes. Recarga la tienda antes de publicar.'})
  const next={revision:randomUUID(),cards}
  await put(path,JSON.stringify(next),{access:'private',contentType:'application/json',addRandomSuffix:false,allowOverwrite:!!current,...(current?{ifMatch:current.blob.etag}:{})})
  return res.json(next)
 }catch{return res.status(503).json({error:'No se ha podido guardar. Conserva la pestaña y vuelve a intentarlo.'})}
}
