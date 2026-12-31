import {destinationName} from './destinationNames.js'
export const shopTypes={prints:'Prints',framed:'Framed prints',totes:'Tote bags',cases:'Phone cases',clothing:'Clothing',mugs:'Mugs',other:'Other'}
const normal=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const contains=(text,part)=>!!part&&(' '+normal(text)+' ').includes(' '+normal(part)+' ')
const uidType=uid=>uid.startsWith('flat_')?'prints':uid.startsWith('framed_')?'framed':uid.includes('tote-bag')?'totes':uid.startsWith('phonecase_')?'cases':/\b(?:mug|mugs)\b/.test(normal(uid))?'mugs':/(?:t-shirt|shirt|hoodie|sweatshirt|apparel)/.test(uid)?'clothing':''

// Match only actual Gelato product references, not marketing titles. Sources:
// gelato.com/custom/posters/{classic-semi-glossy-paper-poster,premium-matte-paper-poster}
// gelato.com/custom/bestsellers/museum-quality-matte-paper-{poster,wooden-framed-poster}
// support.gelato.com/en/articles/8996271-start-selling-tote-bags
// support.gelato.com/en/articles/8996233-start-selling-phone-cases
export function gelatoProductSpec(value){
 const uid=String(value||'').toLowerCase(),type=uidType(uid),spec={type}
 if(type==='prints'||type==='framed'){
  if(/_250-gsm-\d+lb-uncoated-offwhite-archival_/.test(uid))Object.assign(spec,{material:'Museum-quality archival matte paper · 250 g/m²',feature:'Uncoated, natural white · acid-free',environment:'FSC-certified paper or equivalent, according to Gelato.'})
  else if(/_200-gsm-\d+lb-uncoated_/.test(uid))Object.assign(spec,{material:'Premium matte paper · 200 g/m²',feature:'Smooth, non-reflective finish',environment:'FSC-certified paper or equivalent, according to Gelato.'})
  else if(/_170-gsm-\d+lb-coated-silk_/.test(uid))Object.assign(spec,{material:'Semi-glossy paper · 170 g/m²',feature:'Silky surface with a subtle sheen',environment:'FSC-certified paper or equivalent, according to Gelato.'})
  else {const gsm=uid.match(/_(\d{2,3})-gsm-/);if(gsm)spec.material=`Paper · ${gsm[1]} g/m²`}
  if(type==='framed'&&uid.includes('_wood_'))spec.frame='Wooden frame'+(uid.includes('_plexiglass_')?' · clear plexiglass':'')
 }else if(type==='totes'&&uid.includes('_bqa_clc_'))Object.assign(spec,{material:'100% cotton · 100–170 g/m²',feature:'10 litre capacity · reinforced handles'})
 else if(type==='cases'&&uid.includes('_tough_'))Object.assign(spec,{material:'Polycarbonate shell · TPU inner liner',feature:'Double-layer protection · wraparound print'})
 else if(type==='cases'&&uid.includes('_slim_'))Object.assign(spec,{material:'Polycarbonate',feature:'Slim profile · wraparound print'})
 return spec
}
const fromText=value=>{const t=normal(value);if(/\b(?:iphone|samsung|phone case|tough case|mobile case|funda)\b/.test(t))return 'cases';if(/\b(?:tote|tote bag|canvas bag|bolsa)\b/.test(t))return 'totes';if(/\b(?:mug|mugs|taza)\b/.test(t))return 'mugs';if(/\b(?:t shirt|shirt|hoodie|sweatshirt|camiseta|sudadera)\b/.test(t))return 'clothing';if(/\b(?:framed|frame|marco)\b/.test(t)&&!t.includes('without frame')&&!t.includes('sin marco'))return 'framed';if(/\b(?:poster|print|lamina|paper)\b/.test(t))return 'prints';return ''}

export function productTypes(p,card){
 if(card?.shopType&&Object.hasOwn(shopTypes,card.shopType))return card.shopType==='framed'?['prints','framed']:[card.shopType]
 const views=card?.views||[],types=new Set()
 for(const v of p?.variants||[]){const type=v.spec?.type||gelatoProductSpec(v.productUid).type;if(type)types.add(type)}
 if(views.some(v=>v.kind==='Print')||Object.values(card?.printLinks||{}).some(l=>(l.finish||'Print')==='Print'))types.add('prints')
 if(views.some(v=>v.kind==='Frame')||Object.values(card?.printLinks||{}).some(l=>l.finish==='Frame'))types.add('framed')
 if(p?.phone)types.add('cases')
 if(!types.size){const type=fromText([p?.title,card?.title,card?.description,...(p?.variants||[]).slice(0,20).map(v=>v.title)].join(' '));types.add(type||'other')}
 // Prints is a broad category including framed-only products.
 if(types.has('framed'))types.add('prints')
 return [...types]
}

export function productCollection(p,card,{projects=[],destinations=[]}={}){
 if(card?.shopCollection?.trim())return destinationName(card.shopCollection.trim())
 const destinationsFor=location=>destinations.filter(d=>[d.name,...(d.folders||[])].some(n=>normal(destinationName(n))===normal(destinationName(location))||['costa brava','roses'].includes(normal(n))&&['costa brava','roses'].includes(normal(location))))
 const exact=projects.filter(q=>normal(q.title)===normal(card?.title))
 const candidates=exact.length?exact:projects.filter(q=>normal(q.title).length>=4&&contains(p?.title,q.title)).sort((a,b)=>normal(b.title).length-normal(a.title).length)
 const best=candidates.filter(q=>normal(q.title).length===normal(candidates[0]?.title).length)
 const matches=[...new Set(best.flatMap(q=>destinationsFor(q.location).map(d=>destinationName(d.name))))];if(matches.length===1)return matches[0]
 const text=[card?.description,card?.title,p?.title].join(' ')
 const byPlace=destinations.filter(d=>[d.name,...(destinationName(d.name)==='Spain'?['Catalunya','Spain']:[]),...(d.folders||[]),...((d.folders||[]).some(n=>['roses','costa brava'].includes(normal(n)))?['Roses','Costa Brava']:[])].some(n=>contains(text,n)))
 if(byPlace.length===1)return destinationName(byPlace[0].name)
 // Product names often append an item type to the photograph title (and
 // occasionally use its singular instead of plural). Only use this fallback
 // when the stripped title itself matches, and the destination is unique.
 const name=normal(card?.title).replace(/\s+(?:tote(?: bag)?|phone case|case|framed print|print|frame|mug|t shirt|poster)$/,'')
 const stem=s=>s.replace(/([a-z]{4,})s\b/g,'$1')
 if(name.length>=4){const found=[...new Set(projects.filter(q=>stem(normal(q.title))===stem(name)).flatMap(q=>destinationsFor(q.location).map(d=>destinationName(d.name))))];if(found.length===1)return found[0]}
 return ''
}
export function matchesShopFilters(entry,collection='',type=''){
 return (!collection||normal(destinationName(entry.collection))===normal(destinationName(collection)))&&(!type||entry.types.includes(type))
}

// The actual selected supplier variant is the reference for product claims.
// Legacy frame surcharges have their own UID; a linked product's material
// must never be copied from the original base card.
export function productInfo({catalog,p,card,variant,finish='default',frame}){
 const link=card.printLinks?.[variant?.id],source=link?catalog?.items?.find(i=>i.id===link.productId):p
 const sourceCard=link?catalog?.cards?.[link.productId]:card
 const actual=link?source?.variants?.find(v=>v.id===link.variantId):variant
 const provider=link?(link.provider||'Gelato'):(source?.printify?'Printify':card.providers?.[variant?.id]||'Gelato')
 let automatic={}
 if(provider==='Gelato'){
  if(frame&&!link)automatic=gelatoProductSpec(card.frameRefs?.[variant?.id+'-'+frame])
  else automatic=actual?.spec||gelatoProductSpec(actual?.productUid)
 }
 const overrides={...sourceCard?.shopInfo?.default,...sourceCard?.shopInfo?.[finish],...card.shopInfo?.[finish]}
 const fields={};for(const key of ['material','feature','environment'])fields[key]=overrides[key]?.trim()||automatic[key]||''
 return {...fields,frame:automatic.frame||'',production:['Gelato','Printify','Printful'].includes(provider)?'Printed to order, avoiding surplus pre-printed stock.':''}
}

const field=(v,max)=>typeof v==='string'&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v)
export function validShopPresentation(c){
 return (c.shopCollection===undefined||field(c.shopCollection,60))&&(c.shopType===undefined||c.shopType===''||Object.hasOwn(shopTypes,c.shopType))&&(c.shopInfo===undefined||!!(c.shopInfo&&typeof c.shopInfo==='object'&&!Array.isArray(c.shopInfo)&&Object.entries(c.shopInfo).every(([key,v])=>['default','print','frame'].includes(key)&&v&&typeof v==='object'&&!Array.isArray(v)&&Object.entries(v).every(([name,text])=>['material','feature','environment'].includes(name)&&field(text,220)))))
}
