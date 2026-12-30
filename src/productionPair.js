import {addPrintLinks,linkedPrints} from './linkedPrints.js'
import {newView} from './catalog.js'

export const isSmallPrint=v=>['Print','Frame'].includes(v?.finish)&&(/\b(?:130x180|180x130)-mm\b|\b5r\b/i.test(v.uid||'')||/\b(?:13\s*[x×]\s*18|18\s*[x×]\s*13)\s*cm|\b(?:5\s*[x×]\s*7|7\s*[x×]\s*5)\s*["″]/i.test(v.title||''))
export const requiresSmallDesign=selections=>selections.some(s=>s?.variants?.some(isSmallPrint))
export function compositionFor(main,small,area){
 const d=isSmallPrint(area)&&small&&small!=='main'?small:main
 if(main.layoutMode==='full')return {...d,layoutMode:'full',showFooter:false}
 if(d.layoutMode==='full')return {...d,layoutMode:main.layoutMode||'default',showFooter:main.showFooter}
 return d
}
export const compositionMetrics=d=>({custom:d.custom,layout:d.layoutMode==='custom'?{side:d.marginSide,top:d.marginTop,bottom:d.marginBottom}:undefined,fullBleed:d.layoutMode==='full'})
export function validSmallDesign(d){
 return d==='main'||!!(d&&typeof d==='object'&&typeof d.vertical==='boolean'&&typeof d.showFooter==='boolean'&&['default','custom','full'].includes(d.layoutMode)&&['300','native'].includes(d.quality)&&['title','place','year','face','caption'].every(k=>typeof d[k]==='string'&&d[k].length<=500)&&['x','y','zoom','light','contrast','sat','typeSize','marginSide','marginTop','marginBottom'].every(k=>Number.isFinite(d[k])&&d[k]>=0&&d[k]<=250)&&d.zoom>=100&&[d.marginSide,d.marginTop,d.marginBottom].every(n=>n<=35))
}
const uuid=/^[a-f0-9-]{36}$/i
export function readPairs(raw){try{return Object.fromEntries(Object.entries(JSON.parse(raw||'{}')).filter(([id,p])=>uuid.test(id)&&uuid.test(p.printId)&&id!==p.printId))}catch{return {}}}
// Keep the frame as the base product so Shop uses its native size/colour matrix.
// The linked print uses its actual supplier variant, never a fictional frame.
export function pairedCards(data,frameId,printId){
 const frame=data.items.find(p=>p.id===frameId),print=data.items.find(p=>p.id===printId)
 const frameCard=data.cards[frameId],printCard=data.cards[printId]
 if(!frame||!print||frame.status!=='active'||print.status!=='active'||!frameCard||!printCard){const e=Error('Esperando que Gelato confirme ambos productos.');e.retryable=true;throw e}
 const eligible={...print,variants:print.variants.filter(v=>v.connectionStatus==='connected'&&v.productUid?.startsWith('flat_'))}
 if(!eligible.variants.length||!frame.variants.some(v=>v.connectionStatus==='connected'&&v.productUid?.startsWith('framed_'))){const e=Error('Esperando las variantes de lámina y marco.');e.retryable=true;throw e}
 const next=addPrintLinks(frameCard,eligible,'Print','Print')
 if(!Object.values(next).some(l=>l.productId===printId))throw Error('No se pudieron vincular las variantes reales de la lámina.')
 if(Object.values(linkedPrints(frameCard)).some(l=>l.productId===printId)&&!frameCard.hidden)return data.cards
 const pv=printCard.views.find(v=>v.kind==='Print')||printCard.views[0]
 const fv=frameCard.views.find(v=>v.kind==='Frame')||frameCard.views[0]
 const photograph=frameCard.views.find(v=>v.kind==='Photograph')||printCard.views.find(v=>v.kind==='Photograph')
 return {...data.cards,[frameId]:{...frameCard,hidden:false,nativeFrame:true,frameMode:'linked',showOriginalPrint:true,printLinks:next,views:[newView('Print',pv.src),newView('Frame',fv.src),...(photograph?[photograph]:[])]},[printId]:{...printCard,hidden:true,sale:false}}
}

