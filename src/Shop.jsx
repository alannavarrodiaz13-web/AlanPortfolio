import {useEffect,useRef,useState} from "react";
import Arrow from "./Arrow";
import "./shop.css";

import {designs} from "./Studio";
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

function Options({index,config}){
  const [size,setSize]=useState(designs[index][3]);
  const [status,setStatus]=useState("");
  const modal=useRef(null),mount=useRef(null),checkout=useRef(null),generation=useRef(0);
  const title=designs[index][0];
  const amount=config?.prices?.[size];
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
          const res=await fetch("/api/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({index,size,amount})});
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
    <div className="print-options">
      {index<3?<select aria-label={"Size for "+title} value={size} onChange={e=>setSize(e.target.value)}>
        <option value="A5">A5 · 14.8 × 21 cm</option>
        <option value="A4">A4 · 21 × 29.7 cm</option>
        <option value="A3">A3 · 29.7 × 42 cm</option>
        <option value="A2">A2 · 42 × 59.4 cm</option>
      </select>:<span>{index===3?"Natural cotton":"iPhone 16 Pro Max"}</span>}
      {amount?<button onClick={buy}>{config.mode==="test"?"Test":"Buy"} · €{(amount/100).toFixed(2)}</button>:
        <a href={"mailto:alannavarrodiaz13@gmail.com?subject="+encodeURIComponent("Field Notes — "+title+" · "+size)}>Enquire <Arrow direction="upRight"/></a>}
    </div>
    {amount&&<small>Spain only · Shipping included</small>}
    <dialog className="print-checkout" ref={modal} aria-label="Secure checkout" onClose={dispose}>
      <button onClick={()=>modal.current.close()} aria-label="Close checkout">×</button>
      <p>{title} · {size}</p>
      <p role="status">{status}</p>
      <div ref={mount}/>
    </dialog>
  </>
}

function Prints(){
  const [config,configure]=useState(null);
  useEffect(()=>{
    if(location.protocol!=="file:")fetch("/api/checkout").then(r=>r.json()).then(configure).catch(()=>configure(null));
  },[]);
  const dialog=useRef(null);
  const [index,select]=useState(0);
  const step=dir=>select(i=>(i+dir+prints.length)%prints.length);
  return <>
    <div className="fn-heading"><h1>Field <em>Notes</em></h1><span>Photographic prints · Vol. 01</span></div>
    <section className="fn-grid" aria-label="Field Notes prints">
      {prints.map(([name,place],i)=>{
        return <article key={name}>
          <button className="fn-stage" aria-label={"Enlarge "+name} onClick={()=>{select(i);dialog.current.showModal()}}>
            <Sheet index={i}/><span><Arrow direction="upRight"/></span>
          </button>
          <div className="fn-info"><h2>{name}</h2></div>
          <small>{place} · Museum-quality matte paper</small>
          <Options index={i} config={config}/>
        </article>
      })}
    </section>
    <section className="fn-grid" aria-label="Accessories" style={{marginTop:"5vw"}}>
      {designs.slice(3).map(([title,place,file,type],i)=><article key={type}>
        <div className="fn-stage" style={{cursor:"default"}}><div className={i?"fnCase":"fnBag"}>
          <img alt={title} src={"/photos/"+file+".jpg"}/>
          <div>{title}<small>{place.toUpperCase()} / 2026 · A L A N   N A V A R R O</small></div>
        </div></div>
        <div className="fn-info"><h2>{title}</h2></div>
        <small>{i?"Phone case":"Tote bag"} · {place}</small>
        <Options index={3+i} config={config}/>
      </article>)}
    </section>
    <dialog ref={dialog} className="fn-view" aria-label="Print preview" onClick={e=>{if(e.target===dialog.current)dialog.current.close()}} onKeyDown={e=>{if(e.key==="ArrowLeft")step(-1);if(e.key==="ArrowRight")step(1)}}>
      <button aria-label="Close preview" onClick={()=>dialog.current.close()}>×</button>
      <Sheet index={index}/>
      <div><button aria-label="Previous print" onClick={()=>step(-1)}><Arrow direction="left"/></button>
      <span aria-live="polite">{prints[index][0]}</span>
      <button aria-label="Next print" onClick={()=>step(1)}><Arrow/></button></div>
    </dialog>
  </>
}

function Product({product}){
  const [choice,choose]=useState(0);
  const variant=product.variants[choice];
  const subject=encodeURIComponent(product.title+" / "+variant.title);
  return <article className="shop-piece">
    <img src={product.image} alt={product.title} loading="lazy" referrerPolicy="no-referrer"/>
    <h2>{product.title}</h2>
    {product.variants.length>1 ?
      <select aria-label={"Options for "+product.title} value={choice} onChange={e=>choose(Number(e.target.value))}>
        {product.variants.map((v,i)=><option value={i} key={v.id}>{v.title}</option>)}
      </select> : variant.title!==product.title && <p>{variant.title}</p>}
    <a href={variant.link||"mailto:alannavarrodiaz13@gmail.com?subject="+subject} rel="noreferrer">
      {variant.link?"View in store":"Enquire about this piece"} <Arrow direction="upRight"/>
    </a>
  </article>;
}

export default function Shop({onBack}){
  const [items,setItems]=useState(()=>location.protocol==="file:"?[]:null);
  useEffect(()=>{
    const controller=new AbortController();
    if(location.protocol==="file:")return;
    fetch("/api/gelato/products",{signal:controller.signal})
      .then(async r=>{
        if(!r.ok)throw new Error();
        const {products}=await r.json();
        if(!Array.isArray(products))throw new Error();
        setItems(products);
      }).catch(()=>{if(!controller.signal.aborted)setItems([])});
    return ()=>controller.abort();
  },[]);
  const extras=items?.filter(p=>!/^Field Notes 0[123]\b/i.test(p.title))??[];
  return <main className="simple-page shop-front">
    <Prints/>
    {extras.length>0 && <section className="shop-pieces">{extras.map(p=><Product key={p.id} product={p}/>)}</section>}
    <button className="back" aria-label="Portfolio" onClick={onBack}><Arrow direction="left"/></button>
  </main>;
}
