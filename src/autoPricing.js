import {countries,countryPrice} from "./countries.js"
import {targetPrice,pricePatch} from "./priceMath.js"
import {defaults,shopVariants} from "./catalog.js"

export const automaticMargin=600
const frameColours=["Black","White","Natural wood","Dark wood"]
const validRate=q=>q&&Number.isSafeInteger(q.base)&&q.base>0&&Number.isSafeInteger(q.shipping)&&q.shipping>=0
const quoteKey=id=>"studio.rates:"+id
export function readAutoQuotes(id){try{return JSON.parse(sessionStorage.getItem(quoteKey(id))||"{}").rates||{}}catch{return {}}}
function saveQuotes(id,country,quotes,rates){try{const old=readAutoQuotes(id);sessionStorage.setItem(quoteKey(id),JSON.stringify({time:new Date().toISOString(),rates:{...old,[country]:{prints:quotes??old[country]?.prints??{},frames:rates??old[country]?.frames??{}}}}))}catch{}}

// Recalculate only verified Gelato rates. Keep existing prices when a quote is
// unavailable or the frame reference differs. Never modify external suppliers.
export function applyCountryQuotes(card,variants,country,quotes={},rates={},overwrite=false){
 let next={...card},applied=0,unverified=0,kept=0
 const hasFrame=card.views.some(v=>v.kind==="Frame")
 for(const v of variants){
  if(card.disabled.includes(v.id))continue
  if(card.providers?.[v.id]&&card.providers[v.id]!=="Gelato"){kept++;continue}
  const choices=[...(v.id==="manual-a5"?[]:[""]),...(hasFrame?frameColours.filter(f=>!card.hiddenFrames?.includes(f)):[])]
  for(const frame of choices){
   const old=countryPrice(next,country,v.id,frame)
   if(old&&!overwrite){kept++;continue}
   const key=frame?v.id+"-"+frame:v.id,q=frame?rates[key]:quotes[key]
   if(!validRate(q)||frame&&(!q.uid||typeof q.uid!=="string"||next.frameRefs?.[key]&&next.frameRefs[key]!==q.uid)){unverified++;continue}
   const amount=targetPrice(q.base,q.shipping,automaticMargin)
   if(!amount){unverified++;continue}
   next={...next,...pricePatch(next,country,v.id,frame,amount)}
   if(frame){next.frameRefs={...next.frameRefs,[key]:q.uid};if(v.id==="manual-a5")next.providers={...next.providers,[v.id]:"Gelato"}}
   applied++
  }
 }
 if(applied&&next.sale===undefined)next.sale=true
 return {card:next,applied,unverified,kept}
}
export async function automatePrices({items,cards,request,overwrite=false,onProgress=()=>{},onProduct=()=>{}}){
 const next={...cards};let applied=0,unverified=0,kept=0,failed=0,step=0
 const eligible=items.filter(p=>{const c=cards[p.id]||defaults(p);return !p.printify&&!c.hidden&&c.views.length>0})
 const total=eligible.length*Object.keys(countries).length
 for(const p of eligible){
  let card=next[p.id]||defaults(p),changed=false
  const variants=shopVariants(p,card),hasFrame=card.views.some(v=>v.kind==="Frame")
  for(const country of Object.keys(countries)){
   onProgress({step:++step,total,title:card.title,country,applied,unverified})
   const forGelato=variants.filter(v=>!card.disabled.includes(v.id)&&(!card.providers?.[v.id]||card.providers[v.id]==="Gelato"))
   const needPrint=forGelato.some(v=>v.id!=="manual-a5"&&(overwrite||!countryPrice(card,country,v.id)))
   const needFrame=hasFrame&&forGelato.some(v=>frameColours.some(f=>!card.hiddenFrames?.includes(f)&&(overwrite||!countryPrice(card,country,v.id,f))))
   if(!needPrint&&!needFrame)continue
   const consult=async action=>{try{return await request({action,productId:p.id,country})}catch{failed++;return {}}}
   const [q,f]=await Promise.all([needPrint?consult("quote"):Promise.resolve({}),needFrame?consult("frameRates"):Promise.resolve({})])
   const quotes=q.quotes||{},rates=f.rates||{}
   if(needPrint||needFrame)saveQuotes(p.id,country,needPrint?quotes:undefined,needFrame?rates:undefined)
   const result=applyCountryQuotes(card,variants,country,quotes,rates,overwrite)
   card=result.card;applied+=result.applied;unverified+=result.unverified;kept+=result.kept;changed||=result.applied>0
  }
  if(changed){next[p.id]=card;onProduct(p.id,card)}
 }
 return {cards:next,applied,unverified,kept,failed}
}
