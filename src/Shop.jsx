import {euros,ids,names,products,defaults,labelOf,imageFor,variantPhoto,fetchShop} from "./catalog.js"
import Gallery from "./Gallery";
import {useEffect,useRef,useState} from "react";
import Arrow from "./Arrow";
import "./shop.css";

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

export function Options({country,productId,variantId,config,model,amount,title}){
  const [status,setStatus]=useState("");
  const modal=useRef(null),mount=useRef(null),checkout=useRef(null),generation=useRef(0);
  function dispose(){
    generation.current++;
    checkout.current?.destroy();
    checkout.current=null;
  }
  useEffect(()=>()=>dispose(),[]);
  async function buy(){
    const id=++generation.current;
    modal.current.showModal();
    setStatus(config.mode==="test"?"Test checkout. No real payment or order.":"Opening secure checkout…");
    try{
      const Stripe=await loadStripe();
      if(id!==generation.current)return;
      const instance=await Stripe(config.pub).initEmbeddedCheckout({
        fetchClientSecret:async()=>{
          const res=await fetch("/api/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId,variantId,amount,country})});
          if(!res.ok)throw new Error();
          return (await res.json()).secret;
        },
        onComplete:()=>{
          if(id!==generation.current)return;
          dispose();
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
      {amount?<button onClick={buy}>{config.mode==="test"?"Test":"Buy"} · €{(amount/100).toFixed(2)}</button>:
        <span className="soon">Coming soon</span>}
    {amount&&<small>{country==="GB"?"United Kingdom":"Spain"} · Shipping included</small>}
    <dialog className="print-checkout" ref={modal} aria-label="Secure checkout" onClose={dispose}>
      <button onClick={()=>modal.current.close()} aria-label="Close checkout">×</button>
      <p>{title} · {model}</p>
      <p role="status">{status}</p>
      <div ref={mount}/>
    </dialog>
  </>
}

export function shopVariants(p){
 if(p.index<0||p.index>2||!Number.isInteger(p.index)||p.variants.some(v=>/\bA5\b/i.test(v.title)))return p.variants
 return [...p.variants,{id:"manual-a5",title:"A5 · 14.8 × 21 cm · Framed"}]
}

export function ProductCard({p,card,config,choice,choose,position,select,editor=false}){
 const options=shopVariants(p).filter(v=>!card.disabled.includes(v.id))
 const variant=options.find(v=>v.id===choice)||options[0]
 const view=card.views[position]||card.views[0]
 const model=labelOf(variant)
 const [target,setTarget]=useState("ES")
 const uk=card.uk?.[variant?.id]
 const country=uk?target:"ES"
 const ready=variant?.id!=="manual-a5"||!!card.providers?.["manual-a5"]
 const price=ready&&(country==="GB"?uk:card.prices?.[variant?.id])
 const active=card.sale&&price&&["test","live"].includes(config?.mode)&&!editor
 const custom=view.models[variant?.id]
 const auto=view.src==="gelato:0"&&variantPhoto(p,variant)
 const resolve=v=>imageFor(p,v.models[variant?.id]||v.src)
 const photoOnly=view.kind==="Photograph"
 return <article>
  <Gallery index={p.index} title={card.title} views={card.views} position={position} select={select} Sheet={Sheet} resolve={v=>custom?resolve(v):auto||resolve(v)}/>
  <div className="fn-info"><h2 style={{fontFamily:card.shopFont||undefined,textTransform:card.mixedCase?"none":undefined}}>{card.title}</h2></div>
  {card.description&&<small>{card.description}</small>}
  {(!photoOnly||p.phone)&&<div className="print-options">
    {(options.length>1||p.phone)&&<select aria-label={"Options for "+card.title} value={variant?.id||""} onChange={e=>choose(e.target.value)}>
     {options.map(v=><option key={v.id} value={v.id}>{labelOf(v).replace(/^21x29.7 cm \/ 8x12".*/,"A4 · 21 × 29.7 cm").replace(/ - (Horizontal|Vertical)$/,"")}</option>)}
    </select>}
    {!photoOnly&&uk&&ready&&<select aria-label="Ship to" value={country} onChange={e=>setTarget(e.target.value)}><option value="ES">Spain</option><option value="GB">United Kingdom</option></select>}
    {!photoOnly&&(active?<Options key={variant.id+country} country={country} productId={p.id} variantId={variant.id} amount={price} model={model} title={card.title} config={config}/>:<span className="soon">{price?euros(price)+(country==="GB"?" · UK shipping included · ":" · Spain shipping included · "):""}Coming soon</span>)}
  </div>}
  {p.phone&&variant&&!custom&&!auto&&view.kind==="Mockup"&&<small>Reference image · Camera cutout may vary for {model}</small>}
 </article>
}
function Item({p,card,config}){
 const [choice,choose]=useState(""),[pos,set]=useState(0)
 return <ProductCard p={p} card={card} config={config} choice={choice} choose={id=>{choose(id);set(0)}} position={pos} select={set}/>
}
export default function Shop({onBack}){
 const [data,set]=useState(null),[config,configure]=useState(null)
 useEffect(()=>{
  if(location.protocol==="file:"){
   set({items:products(names.map((title,i)=>({title,id:ids[i],photos:[],variants:[]}))),cards:{}})
   return
  }
  fetchShop().then(set).catch(()=>set(false))
  fetch("/api/checkout").then(r=>r.json()).then(configure).catch(()=>{})
 },[])
 return <main className="simple-page shop-front">
  <div className="fn-heading"><h1>Shop</h1></div>
  {!data&&<p role="status">{data===null?"Loading…":"Shop unavailable. Please try again later."}</p>}
  <section className="fn-grid">{data&&data.items.map(p=>{
    const card=data.cards[p.id]||defaults(p)
    return !card.hidden&&<Item key={p.id} p={p} card={card} config={config}/>
  })}</section>
  <button className="back" aria-label="Portfolio" onClick={onBack}><Arrow direction="left"/></button>
 </main>
}
