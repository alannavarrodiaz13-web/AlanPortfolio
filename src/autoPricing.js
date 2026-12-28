import {countries,countryPrice} from "./countries.js"
import {targetPrice,recommendedPrice,pricePatch,estimates} from "./priceMath.js"
import {defaults,shopVariants} from "./catalog.js"
import {isLinkedPrint,collectLinkedQuotes,linkedProductIds,basePrintHidden} from './linkedPrints.js'

export const automaticMargin=600
const frameColours=["Black","White","Natural wood","Dark wood"]
const validRate=q=>q&&Number.isSafeInteger(q.base)&&q.base>0&&Number.isSafeInteger(q.shipping)&&q.shipping>=0
const quoteKey=id=>"studio.rates:"+id
export function readAutoQuotes(id){try{return JSON.parse(sessionStorage.getItem(quoteKey(id))||"{}").rates||{}}catch{return {}}}
export function saveQuotes(id,country,quotes,rates){try{const old=readAutoQuotes(id);sessionStorage.setItem(quoteKey(id),JSON.stringify({time:new Date().toISOString(),rates:{...old,[country]:{prints:quotes??old[country]?.prints??{},frames:rates??old[country]?.frames??{}}}}))}catch{}}

// Recalculate only verified Gelato rates. Keep existing prices when a quote is
// unavailable or the frame reference differs. Never modify external suppliers.
export function applyCountryQuotes(card,variants,country,quotes={},rates={},overwrite=false,{margin=automaticMargin,fees=estimates}={}){
 let next={...card},applied=0,unverified=0,kept=0
 const hasFrame=card.views.some(v=>v.kind==="Frame")
 const peers=variants.filter(v=>!card.disabled.includes(v.id)&&(!card.providers?.[v.id]||card.providers[v.id]==="Gelato")).flatMap(v=>[quotes[v.id],...(!isLinkedPrint(v.id)&&hasFrame?frameColours.filter(f=>!card.hiddenFrames?.includes(f)).map(f=>{const key=v.id+"-"+f,q=rates[key];return !card.frameRefs?.[key]||card.frameRefs[key]===q?.uid?q:null}):[])])
 for(const v of variants){
  if(card.disabled.includes(v.id))continue
  if(card.providers?.[v.id]&&card.providers[v.id]!=="Gelato"){kept++;continue}
  const choices=[...(v.id==="manual-a5"||!isLinkedPrint(v.id)&&basePrintHidden(card,"Print",v.id)?[]:[""]),...(hasFrame&&!isLinkedPrint(v.id)&&!basePrintHidden(card,"Frame",v.id)?frameColours.filter(f=>!card.hiddenFrames?.includes(f)):[])]
  for(const frame of choices){
   const old=countryPrice(next,country,v.id,frame)
   if(old&&!overwrite){kept++;continue}
   const key=frame?v.id+"-"+frame:v.id,q=frame?rates[key]:quotes[key]
   if(!validRate(q)||frame&&(!q.uid||typeof q.uid!=="string"||next.frameRefs?.[key]&&next.frameRefs[key]!==q.uid)){unverified++;continue}
   const amount=recommendedPrice(q,country,margin,fees,peers)
   if(!amount){unverified++;continue}
   next={...next,...pricePatch(next,country,v.id,frame,amount)}
   if(frame){next.frameRefs={...next.frameRefs,[key]:q.uid};if(v.id==="manual-a5")next.providers={...next.providers,[v.id]:"Gelato"}}
   applied++
  }
 }
 if(applied&&next.sale===undefined)next.sale=true
 return {card:next,applied,unverified,kept}
}
// Refresh all countries for ONE Gelato product, including all enabled finishes.
// Read-only consult mode and calculate mode share the same verified rates.
// Existing prices and sale state survive failures, missing rates and disabled variants.
export async function consultGelatoProduct({p,card,variants=shopVariants(p,card),request,apply=false,margin=automaticMargin,fees=estimates,onProgress=()=>{},onRates=()=>{}}){
 const visible=variants.filter(v=>!card.disabled.includes(v.id)&&(!card.providers?.[v.id]||card.providers[v.id]==='Gelato'))
 const needPrint=visible.some(v=>v.id!=='manual-a5'),needFrame=visible.length>0&&card.frameMode!=='linked'&&card.views.some(v=>v.kind==='Frame')&&frameColours.some(f=>!card.hiddenFrames?.includes(f))
 let next={...card},applied=0,unverified=0,failed=0,step=0;const rates={...readAutoQuotes(p.id)}
 const destinations=Object.keys(countries),printifyCache=new Map()
 for(const country of destinations){
  onProgress({step:++step,total:destinations.length,country})
  const consult=async(action,field)=>{try{return (await request({action,productId:p.id,country}))[field]||{}}catch{failed++;return {}}}
  const [printsResult,frames]=await Promise.all([needPrint?collectLinkedQuotes(request,p.id,card,country,printifyCache):Promise.resolve({quotes:{},failed:0}),needFrame?consult('frameRates','rates'):Promise.resolve({})]);const prints=printsResult.quotes;failed+=printsResult.failed
  rates[country]={prints,frames};saveQuotes(p.id,country,prints,frames);onRates({...rates})
  const result=applyCountryQuotes(next,visible,country,prints,frames,true,{margin,fees})
  unverified+=result.unverified
  if(apply){next=result.card;applied+=result.applied}
 }
 // Unlike initial creation, repricing never turns on a sale automatically.
 if(card.sale===undefined)delete next.sale;else next.sale=card.sale
 return {card:next,rates,applied,unverified,failed}
}
// One supplier request yields country/variant rates. Costs stay in the private
// editor's session cache and only sale prices are written to the public catalog.
export async function consultPrintify(id,request){
 const result=await request({action:"printifyRates",productId:id})
 const rates=Object.fromEntries(Object.keys(countries).map(c=>[c,{prints:result.rates?.[c]||{},frames:{}}]))
 try{sessionStorage.setItem(quoteKey(id),JSON.stringify({time:new Date().toISOString(),rates}))}catch{}
 return rates
}
export function applyPrintifyQuotes(card,variants,rates,{overwrite=false,margin=automaticMargin,fees=estimates,destinations=Object.keys(countries)}={}){
 let next={...card},applied=0,unverified=0,kept=0
 for(const country of destinations)for(const v of variants){
  if(card.disabled.includes(v.id))continue
  if(countryPrice(next,country,v.id)&&!overwrite){kept++;continue}
  const q=rates[country]?.prints?.[v.id]
  if(!validRate(q)||q.provider!=="Printify"){unverified++;continue}
  const price=targetPrice(q.base,q.shipping,margin,fees)
  if(!price){unverified++;continue}
  next={...next,...pricePatch(next,country,v.id,"",price)};applied++
 }
 return {card:next,applied,unverified,kept}
}
export async function automatePrices({items,cards,request,overwrite=false,onProgress=()=>{},onProduct=()=>{},destinations=Object.keys(countries)}){
 const next={...cards};let applied=0,unverified=0,kept=0,failed=0,step=0
 const linkedSources=linkedProductIds(cards)
 const eligible=items.filter(p=>{const c=cards[p.id]||defaults(p);return !linkedSources.has(p.id)&&!c.hidden&&c.views.length>0})
 const total=eligible.length*destinations.length
 for(const p of eligible){
  let card=next[p.id]||defaults(p),changed=false
  const variants=shopVariants(p,card),hasFrame=card.views.some(v=>v.kind==="Frame")
  if(p.printify){
   onProgress({step:++step,total,title:card.title,country:"Printify",applied,unverified})
   let rates={};try{rates=await consultPrintify(p.id,request)}catch{failed++}
   const result=applyPrintifyQuotes(card,variants,rates,{overwrite,destinations});applied+=result.applied;unverified+=result.unverified;kept+=result.kept;step+=destinations.length-1
   if(result.applied){next[p.id]=result.card;onProduct(p.id,result.card)}
   continue
  }
  const printifyCache=new Map()
  for(const country of destinations){
   onProgress({step:++step,total,title:card.title,country,applied,unverified})
   const forGelato=variants.filter(v=>!card.disabled.includes(v.id)&&(!card.providers?.[v.id]||card.providers[v.id]==="Gelato"))
   const needPrint=forGelato.some(v=>v.id!=="manual-a5"&&(overwrite||!countryPrice(card,country,v.id)))
   const needFrame=hasFrame&&card.frameMode!=="linked"&&forGelato.some(v=>!isLinkedPrint(v.id)&&frameColours.some(f=>!card.hiddenFrames?.includes(f)&&(overwrite||!countryPrice(card,country,v.id,f))))
   if(!needPrint&&!needFrame)continue
   const consult=async action=>{try{return await request({action,productId:p.id,country})}catch{failed++;return {}}}
   const [q,f]=await Promise.all([needPrint?collectLinkedQuotes(request,p.id,card,country,printifyCache):Promise.resolve({failed:0}),needFrame?consult("frameRates"):Promise.resolve({})]);failed+=q.failed
   const quotes=q.quotes||{},rates=f.rates||{}
   if(needPrint||needFrame)saveQuotes(p.id,country,needPrint?quotes:undefined,needFrame?rates:undefined)
   const result=applyCountryQuotes(card,variants,country,quotes,rates,overwrite)
   card=result.card;applied+=result.applied;unverified+=result.unverified;kept+=result.kept;changed||=result.applied>0
  }
  if(changed){next[p.id]=card;onProduct(p.id,card)}
 }
 return {cards:next,applied,unverified,kept,failed}
}
