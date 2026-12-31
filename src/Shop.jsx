import {ProductDetails,ShopFilters} from "./ShopPresentation.jsx"
import {productCollection,productTypes,productInfo,matchesShopFilters,shopTypes} from "./shopPresentation.js"
import {linkedPreview,initialPaperVariant,euros,ids,names,products,defaults,labelOf,fetchShop,preferredVariant,resolveProductView,shopVariants,orderedPaperSizes,frameModelPhoto,paperSize,phoneMockupMode} from "./catalog.js"
import {isLinkedPrint,linkedProductIds,purchaseVariants,hasLinkedFinish} from './linkedPrints.js'
import Gallery from "./Gallery";
import {countries,deliveryPrices,referenceDelivery} from "./countries.js";
import {useEffect,useRef,useState} from "react";
import Arrow from "./Arrow";
import "./shop.css";
import Cart,{BagIcon} from './Cart.jsx';
import {readCart,writeCart,addLine,lineKey,maxLines,maxQuantity} from './cart.js';
import {groupPrintDesigns} from './printDesigns.js'

import {designs} from "./designs";
const prints=designs.slice(0,3);

function Sheet({index}){
  const [name,place,path]=prints[index];
  const portrait=index===2,src="/photos/"+path+".jpg";
  return <svg className="fn-paper" role="img" aria-label={name+" — "+place} viewBox={portrait?"0 0 2100 2970":"0 0 2970 2100"} fill="#282d26">
    <rect width="100%" height="100%" fill="#fffdf7"/>
    <image href={window.portfolioPhotos?.[src]??src} x={portrait?170:225} y={portrait?120:138} width={portrait?1760:2520} height={portrait?2640:1680} preserveAspectRatio="xMidYMid slice"/>
    <text x={portrait?170:225} y={portrait?2850:1990} fontFamily="Georgia,serif" fontSize={portrait?52:64}>{name}</text>
    <text x={portrait?1930:2745} y={portrait?2850:1984} textAnchor="end" fontFamily="Arial" fontSize="27">{place.toUpperCase()} / 2026 · A L A N   N A V A R R O</text>
  </svg>
}

let stripeReady;
function loadStripe(){
  if(!stripeReady)stripeReady=new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="https://js.stripe.com/v3/";
    script.onload=()=>resolve(window.Stripe);
    script.onerror=()=>{stripeReady=null;reject(new Error("Stripe unavailable"))};
    document.head.append(script);
  });
  return stripeReady;
}

export function Options({digitalId,accepted,frame,country,productId,variantId,config,model,amount,title,shippingLabel}){
  const [status,setStatus]=useState("");
  const modal=useRef(null),mount=useRef(null),checkout=useRef(null),generation=useRef(0);
  function dispose(){
    generation.current++;
    checkout.current?.destroy();
    checkout.current=null;
  }
  useEffect(()=>()=>dispose(),[]);
  async function hosted(){
    const id=++generation.current
    if(!modal.current.open)modal.current.showModal()
    checkout.current?.destroy();checkout.current=null
    setStatus("Opening Stripe…")
    try{
      const payload=digitalId?{id:digitalId,amount,accepted}:{productId,variantId,amount,country,frame}
      const res=await fetch(digitalId?"/api/photograph":"/api/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...payload,hosted:true})})
      const {url}=await res.json()
      if(!res.ok||new URL(url).origin!=="https://checkout.stripe.com")throw Error()
      if(generation.current===id)location.assign(url)
    }catch{if(generation.current===id)setStatus("Checkout unavailable. Close and try again.")}
  }
  async function buy(){
    if(/iPhone|iPad|iPod|Macintosh/i.test(navigator.userAgent)||window.ApplePaySession)return hosted()
    const id=++generation.current;
    let session;
    modal.current.showModal();
    setStatus(config.mode==="test"?"Test checkout. No real payment or order.":"Opening secure checkout…");
    try{
      const Stripe=await loadStripe();
      if(id!==generation.current)return;
      const instance=await Stripe(config.pub).initEmbeddedCheckout({
        fetchClientSecret:async()=>{
          const res=await fetch(digitalId?"/api/photograph":"/api/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(digitalId?{id:digitalId,amount,accepted}:{productId,variantId,amount,country,frame})});
          if(!res.ok)throw new Error();
          const data=await res.json();session=data.session;return data.secret;
        },
        onComplete:()=>{
          if(id!==generation.current)return;
          dispose();
          if(digitalId&&session){location.hash="download="+session;location.reload();return}
          setStatus(config.mode==="test"?"Test complete. No order placed.":"Thank you. Check your email for payment confirmation.");
        }
      });
      if(id!==generation.current){instance.destroy();return}
      checkout.current=instance;
      instance.mount(mount.current);
      setStatus("");
    }catch{if(id===generation.current)setStatus("Checkout unavailable. Close and try again.")}
  }
  return <>
      {amount?<button disabled={!!digitalId&&!accepted} onClick={buy}>{config.mode==="test"?"Test":"Buy"} · €{(amount/100).toFixed(2)}</button>:
        <span className="soon">Coming soon</span>}
    {amount&&!digitalId&&<small>{shippingLabel??countries[country]+" · Shipping included"}</small>}
    <dialog className="print-checkout" ref={modal} aria-label="Secure checkout" onClose={dispose}>
      <button onClick={()=>modal.current.close()} aria-label="Close checkout">×</button>
      <p>{title} · {model}</p>
      <p role="status">{status}</p>
      <div ref={mount}/>
      {status!=="Opening Stripe…"&&!status.startsWith("Thank you")&&!status.startsWith("Test complete")&&<button type="button" className="fullPagePay" onClick={hosted}>Open full-page checkout · Apple Pay where available</button>}
    </dialog>
  </>
}

export const finishes={"Black":"#21201f","White":"#faf9f4","Natural wood":"#c89e70","Dark wood":"#503727"}
export {shopVariants}

// A standalone Gelato frame already encodes its finish in the variant ID.
// Never send a second, legacy frame surcharge or substitute an unlisted pair.
export function frameMatrix(options){
 if(!options.length)return null
 const groups=new Map(),byId=new Map()
 for(const v of orderedPaperSizes(options)){
  const match=v.title?.match(/^(.+?)\s*-\s*(Horizontal|Vertical)\s*-\s*(.+)$/i)
  if(!match)return null
  const key=match[3].trim().toLowerCase()
  const color=/^(marco negro|black frame|black)$/.test(key)?'Black':
   /^(marco blanco|white frame|white)$/.test(key)?'White':
   /^(marco de madera oscura|dark wood(en)? frame|dark wood)$/.test(key)?'Dark wood':
   /^(marco de madera|natural wood(en)? frame|wood(en)? frame|natural wood)$/.test(key)?'Natural wood':null
  if(!color)return null
  const label=match[1].replace(/\s+/g,' ').replace(/^21x29\.7 cm.*/i,'A4 · 21 × 29.7 cm').replace(/^13x18 cm.*/i,'13 × 18 cm · 5 × 7″').replace(/(\d)\s*x\s*(\d)/g,'$1 × $2')
  const id=label+'-'+match[2]
  if(!groups.has(id))groups.set(id,{label,orientation:match[2],colors:new Map()})
  const group=groups.get(id)
  if(group.colors.has(color))return null
  group.colors.set(color,v)
  byId.set(v.id,{group,color})
 }
 const list=[...groups.values()]
 if(new Set(list.map(g=>g.orientation)).size>1)for(const g of list)g.label+=' · '+g.orientation
 return {list,byId}
}
export function ProductCard({catalog,p,card,config,choice,choose,position,select,editor=false,bagCountry,onAdd,designControls,displayTitle}){
 const allOptions=shopVariants(p,card).filter(v=>!card.disabled.includes(v.id))
 const [picked,setFinish]=useState("")
 const [lastFormat,setLastFormat]=useState(card.views[0]?.kind==="Print"?"Print":"Frame")
 const colours=Object.keys(finishes).filter(name=>!card.hiddenFrames?.includes(name))
 const finish=colours.includes(picked)?picked:colours.includes(card.defaultFrame)?card.defaultFrame:colours[0]
 const nativeFrames=!p.printify&&!p.phone&&frameMatrix(p.variants)
 const nativeOptions=nativeFrames?allOptions.filter(v=>nativeFrames.byId.has(v.id)):[]
 const linkedPaper=nativeFrames?allOptions.filter(v=>isLinkedPrint(v.id)&&card.printLinks?.[v.id]?.finish!=='Frame'):[]
 const isPrintCard=!nativeFrames&&!p.printify&&card.views.some(v=>v.kind==="Print"||v.kind==="Frame")
 const printIndex=card.views.findIndex(v=>v.kind==="Print")
 const frameIndex=card.views.findIndex(v=>v.kind==="Frame")
 const models=nativeFrames?nativeOptions:isPrintCard&&frameIndex>=0?purchaseVariants(card,allOptions,'Frame').filter(v=>isLinkedPrint(v.id)):[]
 const hasModel=!editor&&models.some(v=>frameModelPhoto(catalog,p,card,v))
 const views=hasModel?[...card.views,{kind:'Model',label:'Model',src:'variant-model',models:{}}]:card.views
 const activePosition=views[position]?position:0
 const view=views[activePosition],modelActive=view.kind==='Model'
 const framed=isPrintCard&&frameIndex>=0&&(printIndex<0||view.kind==="Frame"||modelActive||view.kind!=="Print"&&lastFormat==="Frame")
 const paperSelected=view.kind==='Print'||((view.kind==='Photograph'||view.kind==='Detail')&&lastFormat==='Print'&&linkedPaper.length>0)
 const options=nativeFrames?(paperSelected?linkedPaper:nativeOptions):isPrintCard?purchaseVariants(card,allOptions,framed?'Frame':'Print'):allOptions
 const [target,setTarget]=useState("")
 const countrySelect=useRef(null)
 const frameFor=v=>framed&&!isLinkedPrint(v.id)?finish:undefined
 const optionsForCountry=options.filter(v=>!framed||isLinkedPrint(v.id)||card.frameRefs?.[v.id+"-"+finish]||card.providers?.[v.id]&&card.providers[v.id]!=="Gelato")
 const destinations=Object.keys(countries).filter(c=>optionsForCountry.some(v=>deliveryPrices(card,v.id,frameFor(v)).some(d=>d.country===c)))
 const country=destinations.includes(target)?target:destinations.includes(bagCountry)?bagCountry:destinations.length===1?destinations[0]:""
 const matrix=nativeFrames&&!paperSelected?frameMatrix(nativeOptions):null
 const priced=v=>deliveryPrices(card,v.id).some(d=>!country||country===d.country)
 const pickSize=(g,color)=>g.colors.get(color)||[...g.colors.values()].find(priced)||g.colors.values().next().value
 const preferred=preferredVariant(p,card,options,choice,editor)
 const variant=(nativeFrames||isPrintCard)&&!editor&&!options.some(v=>v.id===choice)?initialPaperVariant(optionsForCountry,preferred,choice,country,card,frameFor,{preferredColour:v=>matrix?.byId.get(v.id)?.color===finish,allowConfigured:!matrix&&!framed}):preferred
 const frame=framed&&variant&&!isLinkedPrint(variant.id)?finish:undefined
 const model=labelOf(variant)+(frame?" · "+frame+" frame":"")
 const ready=(!framed||isLinkedPrint(variant?.id)||!!frame&&((card.providers?.[variant?.id]&&card.providers[variant.id]!=="Gelato")||card.frameRefs?.[variant?.id+"-"+frame]))&&(variant?.id!=="manual-a5"||!!card.providers?.["manual-a5"])
 const deliveries=ready&&variant?deliveryPrices(card,variant.id,frame):[]
 const unavailable=!!country&&!deliveries.some(d=>d.country===country)
 const pair=matrix?.byId.get(variant?.id)
 const sizes=pair?matrix.list.map(g=>pickSize(g,pair.color)):(isPrintCard||nativeFrames)?orderedPaperSizes(options):options
 const price=deliveries.find(d=>d.country===country)?.amount
 const reference=referenceDelivery(deliveries)
 const from=reference?.amount
 const active=card.sale&&price&&["test","live"].includes(config?.mode)&&!editor
 const artwork=nativeFrames&&(card.views.find(v=>v.kind==='Detail'&&/^(photo|png):/.test(v.src))||card.views.find(v=>v.kind==='Mockup'&&v.label==='Mockup'&&/^(photo|png):/.test(v.src)))
 const galleryViews=views.map(v=>{
  if(artwork&&v.kind==='Mockup'&&(v.src==='gelato:0'||v===artwork)&&!v.models?.[variant?.id])return {...artwork,kind:'Frame',label:'Frame'}
  if(artwork&&v===artwork&&v.label==='Detail'&&!card.views.some(w=>w.kind==='Photograph'))return {...v,kind:'Photograph',label:'Photograph',trimPaper:true}
  return v
 })
 const linkedImage=linkedPreview(catalog,card,variant,view.kind==='Detail'&&artwork?'Photograph':view.kind)
 const linkedView=galleryViews[activePosition]
 if(linkedImage&&!linkedView.models?.[variant?.id]){
  galleryViews[activePosition]={...linkedView,src:'linked',trimPaper:linkedView.kind==='Photograph'&&!linkedImage.photograph}
 }
 const ordered=galleryViews.map((v,i)=>({v,i}))
 if(nativeFrames&&!editor){const rank=v=>({Print:0,Frame:1,Model:2,Photograph:3}[v.kind]??4);ordered.sort((a,b)=>rank(a.v)-rank(b.v))}
 const resolved=resolveProductView(p,view,variant,card.views)
 const resolve=v=>v.kind==='Model'?frameModelPhoto(catalog,p,card,variant):v.src==="linked"?linkedImage.src:resolveProductView(p,v,variant,card.views).src
 const chooseCountry=()=>{countrySelect.current?.focus();try{countrySelect.current?.showPicker?.()}catch{}}
 const detailInfo=productInfo({catalog,p,card,variant,finish:nativeFrames?(paperSelected?"print":"frame"):isPrintCard?(framed?"frame":"print"):"default",frame})
 const selectView=i=>{const next=galleryViews[i];if(next?.kind==="Frame"||next?.kind==="Model"||next?.kind==="Print")setLastFormat(next.kind==='Print'?'Print':'Frame');select(i)}
 return <article>
 <Gallery finish={finishes[pair?.color||finish]} index={p.index} title={card.title} views={ordered.map(x=>x.v)} position={Math.max(0,ordered.findIndex(x=>x.i===activePosition))} select={i=>selectView(ordered[i].i)} Sheet={Sheet} resolve={resolve}/>
  <div className="fn-info"><h2 style={{fontFamily:card.shopFont||undefined,textTransform:card.mixedCase?"none":undefined}}>{displayTitle||linkedImage?.title||card.title}</h2></div>
  {designControls}
  {!linkedImage&&card.description&&<small>{card.description}</small>}
  {(isPrintCard||nativeFrames)&&<div className="printPurchaseChoice" aria-label="Choose print finish">
   <span>Choose your print</span>
   <button aria-pressed={!matrix&&!framed} type="button" disabled={printIndex<0||!(nativeFrames?linkedPaper:purchaseVariants(card,allOptions,"Print")).length} onClick={()=>selectView(printIndex)}>Print only</button>
   <button aria-pressed={!!matrix||framed} type="button" disabled={nativeFrames?!nativeOptions.length:(frameIndex<0||!purchaseVariants(card,allOptions,"Frame").length)} onClick={()=>selectView(nativeFrames?Math.max(0,galleryViews.findIndex(v=>v.kind==="Frame")):frameIndex)}>Print + frame</button>
  </div>}
  {card.preview?editor?null:<a className="frameInquiry" href={"mailto:aalannavarroo13@gmail.com?subject="+encodeURIComponent((p.index>=0&&p.index<3?"Print · ":"Product · ")+card.title+(framed?" · "+frame+" frame":""))}>{p.index>=0&&p.index<3?"Request a print by email":"Enquire by email"}</a>:<div className="print-options">
    {options.some(v=>isLinkedPrint(v.id))&&<span className="paperOptionLabel">{framed?"Frame & size":"Paper & size"}</span>}
    {(options.length>1||p.phone)&&<select aria-label={"Options for "+card.title} value={variant?.id||""} onChange={e=>{choose(e.target.value);if(e.target.value==="manual-a5"){const i=card.views.findIndex(v=>v.kind==="Frame");if(i>=0)selectView(i)}}}>
    {sizes.map(v=><option key={v.id} value={v.id}>{pair?matrix.byId.get(v.id).group.label:labelOf(v).replace(/^21x29.7 cm \/ 8x12".*/,"A4 · 21 × 29.7 cm").replace(/ - (Horizontal|Vertical)$/,"")}{!nativeFrames&&!framed&&hasLinkedFinish(card,"Print")&&!isLinkedPrint(v.id)&&v.id!=="manual-a5"?" · Original paper":""}{country&&!(pair?[...matrix.byId.get(v.id).group.colors.values()].some(priced):deliveryPrices(card,v.id,frameFor(v)).some(d=>d.country===country))?" · Unavailable in "+countries[country]:p.phone&&card.sale&&!editor&&!deliveryPrices(card,v.id).length?" · Unavailable":""}</option>)}
    </select>}
    {pair&&<div className="frameChoices" role="group" aria-label="Frame colour">
     {Object.entries(finishes).map(([name,hex])=>{
      const option=pair.group.colors.get(name)
      if(!option)return null
      const hint=country&&!priced(option)?name+" · Unavailable in "+countries[country]:name
      return <button type="button" key={name} title={hint} aria-label={name} aria-pressed={name===pair.color} style={{background:hex,opacity:country&&!priced(option) ? 0.55 : 1}} onClick={()=>{choose(option.id);if(!modelActive&&artwork&&galleryViews[0]?.kind==="Frame")select(0)}}/>
     })}<span>{pair.color}</span></div>}
    {framed&&frame&&<div className="frameChoices" role="group" aria-label="Frame colour">
    {Object.entries(finishes).filter(([name])=>colours.includes(name)).map(([name,hex])=><button type="button" aria-label={name} title={name} key={name} aria-pressed={finish===name} style={{background:hex}} onClick={()=>setFinish(name)}/>)}<span>{finish}</span></div>}
    {destinations.length>1&&<select ref={countrySelect} aria-label="Ship to" value={country} onChange={e=>setTarget(e.target.value)}><option value="">Delivery country</option>{destinations.map(c=><option key={c} value={c}>{countries[c]}</option>)}</select>}
    {unavailable?<small role="status">This option is unavailable in {countries[country]}. Choose another size or delivery country.</small>:active&&onAdd?<><button type="button" onClick={()=>onAdd({productId:p.id,variantId:variant.id,frame,quantity:1},country)}>Add to bag · €{(price/100).toFixed(2)}</button><small>{countries[country]} · Shipping included</small></>:active?<Options key={variant.id+country+finish+framed} frame={frame} country={country} productId={p.id} variantId={variant.id} amount={price} model={model} title={card.title} config={config} shippingLabel={deliveries.length===1?countries[country]+" only · Shipping included":"Shipping included"}/>:!country&&from&&card.sale&&["test","live"].includes(config?.mode)&&!editor?<><button type="button" onClick={chooseCountry}>Buy from €{(from/100).toFixed(2)}</button><small>{countries[reference.country]} price · Choose delivery country · Shipping included</small></>:<span className="soon">{price?euros(price)+" · "+countries[country]+" shipping included · ":from?"From "+euros(from)+" · "+countries[reference.country]+" shipping included · ":""}{framed&&!from?"Frame preview · Not available for purchase":"Coming soon"}</span>}
  </div>}
  <ProductDetails info={detailInfo}/>
  {p.phone&&variant&&!resolved.exact&&view.kind==="Mockup"&&phoneMockupMode(view,card.views)==="auto"&&<small>{resolved.src?(resolved.referenceModel?"Reference mockup: "+resolved.referenceModel:"Reference mockup shown")+" · Exact preview unavailable for "+model:"Mockup unavailable for "+model}</small>}
  {p.phone&&variant&&!resolved.exact&&view.kind==="Mockup"&&phoneMockupMode(view,card.views)==="reference"&&resolved.referenceModel&&<small>Reference view: {resolved.referenceModel}</small>}
 </article>
}
export function matchingDesignChoice(from,to,choice){
 const v=shopVariants(from.p,from.card).find(v=>v.id===choice)
 if(!v)return ''
 const size=paperSize(v),colour=frameMatrix(from.p.variants)?.byId.get(v.id)?.color
 const target=frameMatrix(to.p.variants),available=shopVariants(to.p,to.card).filter(v=>!to.card.disabled.includes(v.id)&&v.id!=='manual-a5')
 const finish=(item,v)=>item.card.printLinks?.[v.id]?.finish||((item.card.printLinks?.[v.id])?'Print':frameMatrix(item.p.variants)?'Frame':'Print')
 return available.find(w=>size&&paperSize(w)===size&&finish(from,v)===finish(to,w)&&(!colour||target?.byId.get(w.id)?.color===colour))?.id||''
}
export function Item({catalog,p,card,full,config,bagCountry,onAdd}){
 const [design,setDesign]=useState('field')
 const [choice,choose]=useState(''),[pos,set]=useState(0)
 const selected=design==='full'&&full?'full':'field'
 const item=selected==='full'?full:{p,card}
 function switchDesign(next){
  if(next===selected||!full)return
  const other=next==='full'?full:{p,card},kind=item.card.views[pos]?.kind||(pos===item.card.views.length?'Model':'Print')
  const preserving=matchingDesignChoice(item,other,choice)
  const destIndex=kind==='Model'&&other.p.variants.some(v=>v.photo)&&other.card.views.some(v=>v.kind==='Frame')?other.card.views.length:other.card.views.findIndex(v=>v.kind===(kind==='Model'?'Frame':kind))
  choose(preserving);set(Math.max(0,destIndex));setDesign(next)
 }
 const designControls=full&&<div className="printPurchaseChoice designChoice" aria-label="Choose print design"><span>Design</span><button type="button" aria-pressed={selected==='field'} onClick={()=>switchDesign('field')}>Field Notes</button><button type="button" aria-pressed={selected==='full'} onClick={()=>switchDesign('full')}>Full bleed</button></div>
 return <ProductCard key={item.p.id} catalog={catalog} p={item.p} card={item.card} config={config} choice={choice} choose={choose} position={pos} select={set} bagCountry={bagCountry} onAdd={onAdd} designControls={designControls} displayTitle={full?card.title:undefined}/>
}
export default function Shop({onBack,gallery}){
 const [data,set]=useState(null),[config,configure]=useState(null)
 const [collection,setCollection]=useState(""),[type,setType]=useState("")
 const [bag,setBag]=useState(readCart),[bagNotice,setBagNotice]=useState('');const bagDialog=useRef(null)
 useEffect(()=>writeCart(bag),[bag])
 const count=bag.lines.reduce((n,l)=>n+l.quantity,0)
 let lastOrder='';try{lastOrder=localStorage.getItem('portfolio.lastOrder')||''}catch{}
 function add(line,country){
  if(bag.lines.length&&country!==bag.country&&!confirm('Change the delivery country for your entire bag to '+countries[country]+'?'))return
  const existing=bag.lines.find(l=>lineKey(l)===lineKey(line))
  if(existing?.quantity>=maxQuantity||!existing&&bag.lines.length>=maxLines){setBagNotice('Your bag has reached its limit.');bagDialog.current?.showModal();return}
  setBag(b=>({country,lines:addLine(b.lines,line)}));setBagNotice('Added to your bag.');bagDialog.current?.showModal()
 }
 useEffect(()=>{
  if(location.protocol==="file:"){
   set({items:products(names.map((title,i)=>({title,id:ids[i],photos:[],variants:[]}))),cards:{}})
   return
  }
  let active=true,loading=false,loaded=false
  async function refresh(){
   if(loading)return
   loading=true
   try{const latest=await fetchShop({preview:true});if(active&&(!loaded||!latest.preview)){set(latest);loaded=true}}catch{if(active&&!loaded)set(false)}finally{loading=false}
  }
  const onVisible=()=>{if(document.visibilityState==='visible')refresh()}
  refresh()
  window.addEventListener('focus',onVisible)
  document.addEventListener('visibilitychange',onVisible)
  fetch("/api/checkout").then(r=>r.json()).then(configure).catch(()=>{})
  return ()=>{active=false;window.removeEventListener('focus',onVisible);document.removeEventListener('visibilitychange',onVisible)}
 },[])
 const linkedSources=linkedProductIds(data?.cards)
 const entries=groupPrintDesigns((data?.items||[]).filter(p=>!linkedSources.has(p.id)).map(p=>{const card=data.cards[p.id]||defaults(p);return {p,card,collection:productCollection(p,card,gallery),types:productTypes(p,card)}}))
 const collections=[...new Map(entries.filter(e=>e.collection).map(e=>[e.collection.toLowerCase(),e.collection])).values()]
 const types=Object.keys(shopTypes).filter(t=>entries.some(e=>e.types.includes(t)))
 const activeCollection=collections.includes(collection)?collection:'',activeType=types.includes(type)?type:''
 const visible=entries.filter(e=>matchesShopFilters(e,activeCollection,activeType))
 return <main className="simple-page shop-front">
  <div className="fn-heading"><h1>Shop</h1><a className="trackOrderLink" href={/^cs_live_[a-zA-Z0-9]{10,240}$/.test(lastOrder)?"/?view=tracking#cart-received="+lastOrder:"/?view=tracking#track-order"}>Track order</a><button className="shopBagButton" onClick={()=>bagDialog.current?.showModal()}><BagIcon/> Bag ({count})</button></div>
  {!data&&<p role="status">{data===null?"Loading…":"Shop unavailable. Please try again later."}</p>}
  {data?.preview&&<p role="status">Product previews · Checkout is temporarily unavailable.</p>}
  {data?.gelatoUnavailable&&<p role="status">Some products are temporarily unavailable.</p>}
  {entries.length>0&&<ShopFilters {...{collections,types,collection:activeCollection,type:activeType,onCollection:setCollection,onType:setType}}/>}
  {entries.length>0&&!visible.length&&<div className="shopEmpty" role="status">No products in this selection. <button type="button" onClick={()=>{setCollection('');setType('')}}>View all products</button></div>}
  <section className="fn-grid">{visible.map(({p,card,full})=><Item catalog={data} key={p.id} p={p} card={card} full={full} config={config} bagCountry={bag.lines.length?bag.country:undefined} onAdd={add}/>)}</section>
  {count>0&&<button className="shopBagButton floatingBag" onClick={()=>bagDialog.current?.showModal()}><BagIcon/> Bag ({count})</button>}
  <span className="bagNotice" role="status">{bagNotice}</span><Cart bag={bag} setBag={setBag} data={data} config={config} dialog={bagDialog}/>
  <button className="back" aria-label="Portfolio" onClick={onBack}><Arrow direction="left"/></button>
 </main>
}
