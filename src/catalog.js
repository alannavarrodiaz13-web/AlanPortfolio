import {designs} from "./designs.js"
import {orderItems} from "./displayOrder.js"
import {deliveryPrices} from "./countries.js"
import {printifyItems} from "./printifyCatalog.js"
import {linkedVariants,isLinkedPrint} from "./linkedPrints.js"
export const names=["Field Notes 01 - Elephants - A4","Field Notes 02 - Giraffe & Birds - A4","Field Notes 03 - Focus on the freedom - A4","Butterfly I · Tote","Just here · iPhone 16 Pro Max"]
export const ids=["aa4faed6-d020-4f09-a968-ed0605e7d6df","201c3719-7a04-41d5-95fc-11751fb6b8be","81703245-7ec0-48d4-b6c5-66c831ef5003","a9c2b4d0-4290-4481-a37d-9fd8db5c3454","c4c59289-0991-432a-b0a5-a9e1db3bbc52"]
// Newest iPhone generation first; standard, Mini, Plus, Pro, Pro Max
// together within a generation, independently of supplier variant order.
function phoneRank(title){
 const match=String(title||'').toLowerCase().match(/\biphone\s*(?:(\d{1,2})(e|s|c)?\b|(xs\s*max|xs|xr|x|se|air)\b)\s*(pro\s*max|pro|plus|mini|air|max)?/)
 if(!match)return [-1,0]
 const [,number,letter,legacy,format]=match
 const old=legacy?.replace(/\s/g,'')
 const generation=number?Number(number):({air:17,xsmax:10.5,xs:10.5,xr:10.5,x:10,se:9}[old]??-1)
 const tier=({mini:1,plus:2,air:3,pro:4,promax:5,max:5}[format?.replace(/\s/g,'')]??(old==='xsmax'?5:old==='xs'?4:old==='air'?3:letter==='e'?1:0))
 return [generation,tier]
}
export function orderedVariants(variants){
 if(!variants.some(v=>/iphone/i.test(v.title)))return variants
 return [...variants].sort((a,b)=>{const [ag,at]=phoneRank(a.title),[bg,bt]=phoneRank(b.title);return bg-ag||at-bt||a.title.localeCompare(b.title,'en',{numeric:true})})
}
export function products(list){
 return list.map(p=>{
  const index=p.printify?-1:ids.includes(p.id)?ids.indexOf(p.id):names.indexOf(p.title)
  const phone=p.variants.some(v=>/iphone/i.test(v.title))
  const original=designs[index]?.[2]||(p.id==="1fce759e-cd87-4f8d-9d49-f9a1952bcb3b"?"artyy":null)
  return {...p,index,phone,variants:phone?orderedVariants(p.variants):p.variants,original:original?"/photos/"+original+".jpg":null}
 }).sort((a,b)=>(a.index<0?99:a.index)-(b.index<0?99:b.index))
}
export const newView=(kind,src,label=kind)=>({kind,src,label,models:{}})
export function defaults(p){
 const i=p.index,print=i>=0&&i<3
 const views=print?["Print","Frame","Photograph"].map(k=>newView(k,"original")):
 p.photos.slice(0,p.phone?1:6).map((_,n)=>newView("Mockup","gelato:"+n,p.phone?"Mockup":"View "+(n+1)))
 if(!views.length)views.push(newView("Mockup","gelato:0"))
 if(!print&&p.original)views.push(newView("Photograph","original"),newView("Detail","original"))
 return {title:designs[i]?.[0]||p.title,description:print?designs[i][1]:i===3?"Tote bag · Garraf":i===4?"Phone case · Roses":p.phone?"Phone case":/tote/i.test(p.title)?"Tote bag":p.variants.length===1?p.variants[0].title:"",hidden:!p.photos.length&&!print,disabled:[],views}
}
export const labelOf=v=>v?.title.replace(/^Apple - /i,"")||""
export function shopVariants(p,card){
 if(p.phone||p.variants.some(v=>/iphone/i.test(v.title)))return orderedVariants(p.variants)
 if(p.printify)return p.variants
 const print=Number.isInteger(p.index)&&p.index>=0&&p.index<3||card?.views?.some(v=>v.kind==="Frame"&&card.views.some(w=>w.kind==="Print"))
 const variants=[...p.variants,...linkedVariants(card)]
 if(!print||card?.frameMode==="linked"||p.variants.some(v=>/\bA5\b/i.test(v.title)))return variants
 return [...variants,{id:"manual-a5",title:"A5 · 14.8 × 21 cm · Framed"}]
}
// Recognise equivalent paper sizes even when suppliers use different titles.
export function paperSize(v){
 const name=String(v?.title||'').split(' · ')[0]
 const standard=name.match(/\bA[0-9]\b/i)
 if(standard)return standard[0].toUpperCase()
 const dims=name.match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*cm/i)
 if(!dims)return ''
 const [w,h]=dims.slice(1).map(n=>Number(n.replace(',','.'))).sort((a,b)=>a-b)
 const area=[[14.8,21,'A5'],[21,29.7,'A4'],[29.7,42,'A3'],[42,59.4,'A2']]
 return area.find(([a,b])=>Math.abs(a-w)<.15&&Math.abs(b-h)<.15)?.[2]||w+'x'+h
}
function paperArea(v){
 const size=paperSize(v),a=size.match(/^A([0-9])$/)
 if(a)return 1000000/2**Number(a[1])
 const d=size.match(/^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/)
 return d?Number(d[1])*Number(d[2])*100:Infinity
}
export function orderedPaperSizes(options){
 return [...options].sort((a,b)=>paperArea(a)-paperArea(b))
}
export function preferredVariant(p,card,options,choice,editor=false){
 const chosen=options.find(v=>v.id===choice)
 if(chosen)return chosen
 // Preserve explicit shopper choice. For linked prints, use a configured
 // start variant or the lowest verified Spain price for the original size.
 if(options.some(v=>isLinkedPrint(v.id))){
  const configured=options.find(v=>v.id===card.defaultPrint&&v.id!=='manual-a5')
  if(configured)return configured
  const original=options.find(v=>!isLinkedPrint(v.id)&&v.id!=='manual-a5')||p.variants?.[0]
  const size=paperSize(original)
  const sameSize=options.filter(v=>v.id!=='manual-a5'&&(!original||v.id===original.id||size&&paperSize(v)===size))
  const matching=sameSize.length?sameSize:options.filter(v=>v.id!=='manual-a5')
  const priced=matching.map(v=>({v,prices:deliveryPrices(card,v.id)})).filter(x=>x.prices.length)
  const es=x=>x.prices.find(d=>d.country==='ES')?.amount
  const sameMarket=priced.filter(x=>es(x)!==undefined)
  if(sameMarket.length)return sameMarket.sort((a,b)=>es(a)-es(b))[0].v
  // If Spain is unpriced, don't prefer a different destination over the original
  // unless the original has no verified delivery price.
  if(priced.length)return priced.find(x=>x.v.id===original?.id)?.v||priced[0].v
  return options.find(v=>v.id===original?.id)||options[0]
 }
 if(p.phone&&card.sale){
  const priced=options.filter(v=>deliveryPrices(card,v.id).length)
  const title=p.title.toLowerCase()
  // Prefer the model featured by the actual Gelato product if it is purchasable.
  const featured=priced.find(v=>title.endsWith(labelOf(v).toLowerCase()))
  return featured||priced[0]||options[0]
 }
 return options[0]
}
export function imageFor(p,src){
 if(typeof src!=="string")return null
 if(src==="original")return globalThis.portfolioPhotos?.[p.original]??p.original
 if(src.startsWith("photo:"))return "/api/studio?image="+src.slice(6)
 if(src.startsWith("png:"))return "/api/studio?image="+src.slice(4)+"&format=png"
 return p.photos[Number(src.split(":")[1])]
}
export function variantPhoto(p,v){
 if(!v?.photo)return null
 const same=x=>x?.split("?")[0]===v.photo.split("?")[0]
 return p.variants.some(other=>other.id!==v.id&&same(other.photo))?null:v.photo
}
// Models are supplier mockups for the exact framed variant, not the general
// product image or the unframed artwork. Resolve linked suppliers by ID too.
export function frameModelPhoto(data,p,card,variant){
 if(!variant)return null
 const link=card?.printLinks?.[variant.id]
 if(link){
  if(link.finish!=='Frame')return null
  const source=data?.items?.find(i=>i.id===link.productId)
  return source?variantPhoto(source,source.variants.find(v=>v.id===link.variantId)):null
 }
 const model=p.variants.find(v=>v.id===variant.id)
 return model?variantPhoto(p,model):null
}
// Resolve the selected supplier variant against its own public views.
export function linkedPreview(data,card,variant,kind){
 const link=card?.printLinks?.[variant?.id]
 if(!link||!data||!['Print','Frame','Photograph'].includes(kind))return null
 const finish=link.finish||'Print'
 if(kind!=='Photograph'&&kind!==finish)return null
 const source=data.cards?.[link.productId]
 const item=data.items?.find(i=>i.id===link.productId)
 const views=source?.views||[]
 const local=v=>/^(photo|png):/.test(v?.src)
 const target=(kind==='Photograph'&&views.find(v=>v.kind==='Photograph'))||
  views.find(v=>v.kind===finish&&local(v))||views.find(v=>v.kind==='Detail'&&local(v))||
  views.find(v=>v.kind===finish)||views.find(v=>v.kind==='Mockup')
 const ref=target?.models?.[link.variantId]||target?.src
 const model=item?.variants?.find(v=>v.id===link.variantId)
 const src=ref&&/^(photo|png):/.test(ref)?imageFor({},ref):
  item&&(model?.photo||(ref&&imageFor(item,ref))||item.photos?.[0])
 return src?{src,photograph:target?.kind==='Photograph',title:source?.title||item?.title}:null
}
// A phone's Model view is model-specific. Other views (design, lifestyle,
// detail, etc.) are separate photographs, not repetitions of the model.
export function phoneMockupMode(view,views){
 if(view?.modelMode==='auto'||view?.modelMode==='reference')return view.modelMode
 if(!views)return 'auto'
 const mockups=views.filter(v=>v.kind==='Mockup')
 const model=mockups.find(v=>/^(model|case|mockup)$/i.test(v.label?.trim()))||mockups[0]
 return model===view?'auto':'reference'
}
function referenceOverride(p,view,featured){
 const variants=featured?[featured,...p.variants.filter(v=>v.id!==featured.id)]:p.variants
 for(const v of variants){
  const source=view.models?.[v.id],src=source&&imageFor(p,source)
  if(src)return {src,exact:false,...(v.title?{referenceModel:labelOf(v)}:{})}
 }
 return null
}
export function resolveProductView(p,view,variant,views){
 const custom=view.models?.[variant?.id],own=custom&&imageFor(p,custom)
 if(own)return {src:own,exact:true}
 if(p.phone&&view.kind==="Mockup"){
  const mode=phoneMockupMode(view,views)
  const featured=p.title&&p.variants.find(v=>v.title&&p.title.toLowerCase().endsWith(labelOf(v).toLowerCase()))
  const general=view.src&&view.src!=="original"?imageFor(p,view.src):null
  const saved=referenceOverride(p,view,featured)
  // Explicitly selected general pictures are intentional, not supplier defaults.
  if(mode==='reference'){
   if(general&&(view.modelMode==='reference'||view.src!=='gelato:0'))return {src:general,exact:false}
   if(saved)return saved
   return {src:general||p.photos[0]||null,exact:false}
  }
  const exact=variantPhoto(p,variant);if(exact)return {src:exact,exact:true}
  if(saved)return saved
  if(!p.printify&&featured?.photo&&(view.src==="gelato:0"||!general)){
   return {src:featured.photo,exact:false,referenceModel:labelOf(featured)}
  }
  const reference=general||p.photos[0]||featured?.photo||null
  const model=featured&&reference&&(reference===featured.photo||reference===p.photos[0])?labelOf(featured):null
  return {src:reference,exact:false,...(model?{referenceModel:model}:{})}
 }
 return {src:imageFor(p,view.src),exact:true}
}
// Only previously public products can appear without their visibility settings.
const previewIds=new Set([...ids.slice(0,4),"418c3ec7-b309-4126-910c-c6fe1081f8e9","7bd0a03c-7853-4d3d-b90c-01e9c4c24ae0","1fce759e-cd87-4f8d-9d49-f9a1952bcb3b"])
export async function fetchShop({preview=false,editor=false,request}={}){
 async function read(url){
  const r=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(15000)})
  if(!r.ok)throw Error("Servicio no disponible")
  return r.json()
 }
 const [store,settings,privateStore]=await Promise.all([
  read("/api/gelato/products").catch(()=>null),read("/api/studio").catch(()=>null),editor&&request?request({action:"gelatoEditorProducts"}).catch(()=>null):null
 ])
 const deleted=new Set(privateStore?.deletedPrintify||[])
 const imported=printifyItems(settings?.cards).filter(p=>!deleted.has(p.id))
 if(!Array.isArray(store?.products)&&!Array.isArray(privateStore?.products)&&!imported.length)throw Error("No se pudo consultar Gelato. Vuelve a intentarlo.")
 const gelatoItems=Array.isArray(privateStore?.products)?privateStore.products:store?.products||[]
 const items=products([...gelatoItems,...imported])
 if(settings?.cards&&typeof settings.revision==="string")return {items:orderItems(items,settings.order),...settings,gelatoUnavailable:!Array.isArray(store?.products),supplierSyncIncomplete:editor&&(!Array.isArray(privateStore?.products)||!!privateStore?.unconfirmedPrintify?.length)}
 if(!preview)throw Error("Las fichas guardadas no están disponibles.")
 const visible=editor?items:items.filter(p=>previewIds.has(p.id))
 const cards=Object.fromEntries(visible.map(p=>{
  const card=defaults(p)
  if(p.index<0)card.title=p.title.replace(/^Field Notes \d+ - /,"").split(/ - | · /)[0]
  return [p.id,{...card,preview:true,sale:false}]
 }))
 return {items:visible,cards,preview:true}
}

export function suggested(base,shipping,margin=600){
 return Math.ceil((base+shipping+margin+25)/(1/1.21-.015))
}
export const fonts=["Arial","Georgia","Verdana","Times New Roman","Courier New","Trebuchet MS"]
export const euros=cents=>(cents/100).toFixed(2)+" €"

export function initialPaperVariant(options,preferred,choice,country,card,frameFor=()=>undefined,{preferredColour=()=>false,allowConfigured=true}={}){
 const chosen=options.find(v=>v.id===choice)
 if(chosen)return chosen
 const configured=allowConfigured&&options.find(v=>v.id===card.defaultPrint&&v.id!=='manual-a5')
 const deliveries=v=>deliveryPrices(card,v.id,frameFor(v))
 const market=country||(options.some(v=>deliveries(v).some(d=>d.country==='ES'))?'ES':'')
 const price=v=>market?deliveries(v).find(d=>d.country===market)?.amount:Math.min(...deliveries(v).map(d=>d.amount))
 const available=options.filter(v=>Number.isFinite(price(v)))
 const compare=(a,b)=>paperArea(a)-paperArea(b)||Number(preferredColour(b))-Number(preferredColour(a))||price(a)-price(b)
 if(card.sale&&available.length){
  if(configured&&available.includes(configured))return configured
  return available.sort(compare)[0]
 }
 return configured||preferred||orderedPaperSizes(options)[0]
}
