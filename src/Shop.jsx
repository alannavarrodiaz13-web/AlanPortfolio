import {useEffect,useState} from "react";
import Arrow from "./Arrow";
import "./shop.css";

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
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    if(location.protocol==="file:")return;
    fetch("/api/gelato/products",{signal:controller.signal})
      .then(async r=>{
        if(!r.ok)throw new Error();
        const {products}=await r.json();
        if(!Array.isArray(products))throw new Error();
        setItems(products);
      }).catch(()=>{if(!controller.signal.aborted)setItems(false)});
    return ()=>controller.abort();
  },[attempt]);
  return <main className="simple-page shop-front">
    <p className="eyebrow">SHOP</p>
    {items===null && <p role="status">Loading collection…</p>}
    {items===false && <div role="alert">The shop is temporarily unavailable.
      <button className="back" aria-label="Portfolio" onClick={()=>{setItems(null);retry(n=>n+1)}}>Try again</button></div>}
    {items?.length===0 && <h1>Coming <span className="contrast-title">soon.</span></h1>}
    {items?.length>0 && <>
      <h1>The <span className="contrast-title">collection.</span></h1>
      <section className="shop-pieces">{items.map(p=><Product key={p.id} product={p}/>)}</section>
    </>}
    <button className="back" onClick={onBack}><Arrow direction="left"/></button>
  </main>;
}

