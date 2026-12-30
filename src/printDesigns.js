import {linkedProductIds} from './linkedPrints.js'
import {productTypes} from './shopPresentation.js'

export const printDesignTitle=(card,title=card?.title||'')=>card?.printDesign==='full'&&!/\bfull bleed$/i.test(title)?title+' · Full bleed':title
export const isPrintDesign=(p,card)=>productTypes(p,card).some(t=>t==='prints'||t==='framed')
// A design link is separate from manufacturing links: both retail cards retain
// their own product IDs, prices, views and original order routing.
export function designParents(items,cards,exclude=''){
 const manufacturing=linkedProductIds(cards)
 const occupied=new Set(Object.entries(cards||{}).filter(([id,c])=>id!==exclude&&c.fullBleedOf).map(([,c])=>c.fullBleedOf))
 return items.filter(p=>p.id!==exclude&&!manufacturing.has(p.id)&&!occupied.has(p.id)&&cards[p.id]&&!cards[p.id].hidden&&!cards[p.id].fullBleedOf&&cards[p.id].printDesign!=='full'&&isPrintDesign(p,cards[p.id]))
}
export function groupPrintDesigns(entries){
 const roots=new Map(entries.map(e=>[e.p.id,e])),children=new Map()
 for(const e of entries){
  const parent=roots.get(e.card.fullBleedOf)
  if(e.card.printDesign==='full'&&parent&&parent!==e&&!parent.card.fullBleedOf&&parent.card.printDesign!=='full'&&isPrintDesign(parent.p,parent.card)&&isPrintDesign(e.p,e.card))children.set(parent.p.id,e)
 }
 const nested=new Set([...children.values()].map(e=>e.p.id))
 return entries.filter(e=>!nested.has(e.p.id)&&!e.card.hidden).map(e=>{
  const full=children.get(e.p.id)
  return full&&!full.card.hidden?{...e,full,types:[...new Set([...e.types,...full.types])]}:e
 })
}
export function designLinkError(cards){
 const used=new Set(),manufacturing=linkedProductIds(cards)
 for(const [id,c] of Object.entries(cards)){
  if(c.printDesign!==undefined&&!['field','full'].includes(c.printDesign))return 'Estilo de impresión no válido.'
  if(!c.fullBleedOf){if(c.fullBleedOf!==undefined&&c.fullBleedOf!=='')return 'Vínculo de diseño no válido.';continue}
  const parent=c.fullBleedOf
  if(typeof parent!=='string'||!/^[-\w]{1,100}$/.test(parent)||Object.hasOwn(Object.prototype,parent)||id===parent||c.printDesign!=='full'||used.has(parent)||manufacturing.has(id)||manufacturing.has(parent))return 'Revisa la vinculación Field Notes / Full bleed (una versión por ficha).'
  if(cards[parent]&&(cards[parent].fullBleedOf||cards[parent].printDesign==='full'))return 'La ficha principal debe ser Field Notes.'
  used.add(parent)
 }
 return null
}
