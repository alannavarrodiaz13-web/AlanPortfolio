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

function Options({index,config,model,setModel,hidden,variants=[]}){
  const [size,setSize]=useState(designs[index][3]);
  const [status,setStatus]=useState("");
  const modal=useRef(null),mount=useRef(null),checkout=useRef(null),generation=useRef(0);
  const title=designs[index][0];
  const models=variants.map(v=>v.title.replace(/^Apple - /i,"")).filter(m=>/^iPhone /i.test(m))
  const amount=index===4&&config?.mode!=="test"?null:config?.prices?.[size];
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
          const res=await fetch("/api/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({index,size,amount,model})});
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
  if(hidden||(!variants.length&&index!==3))return null
  return <>
    <div className="print-options">
      {index<3?<select aria-label={"Size for "+title} value={size} onChange={e=>setSize(e.target.value)}>
        {variants.some(v=>/21\s*x\s*29[.,]7|\bA4\b/i.test(v.title))&&<option value="A4">A4 · 21 × 29.7 cm</option>}
        {variants.some(v=>/\bA3\b/i.test(v.title))&&<option value="A3">A3 · 29.7 × 42 cm</option>}
        {variants.some(v=>/\bA2\b/i.test(v.title))&&<option value="A2">A2 · 42 × 59.4 cm</option>}
      </select>:index===3?<small>Natural cotton</small>:<select aria-label="iPhone model" value={model} onChange={e=>setModel(e.target.value)}>
        {models.map(m=><option key={m}>{m}</option>)}
      </select>}
      {amount?<button onClick={buy}>{config.mode==="test"?"Test":"Buy"} · €{(amount/100).toFixed(2)}</button>:
        <span className="soon">Coming soon</span>}
    </div>
    {amount&&<small>Spain only · Shipping included</small>}
    <dialog className="print-checkout" ref={modal} aria-label="Secure checkout" onClose={dispose}>
      <button onClick={()=>modal.current.close()} aria-label="Close checkout">×</button>
      <p>{title} · {index===4?model:size}</p>
      <p role="status">{status}</p>
      <div ref={mount}/>
    </dialog>
  </>
}

const accessoryTitles=["Butterfly I · Tote","Just here · iPhone 16 Pro Max"]
function Prints({items}){
  const [views,setViews]=useState({})
  const [model,setModel]=useState("iPhone 16 Pro Max")
  const change=i=>label=>setViews(old=>({...old,[i]:label}))
  const [config,configure]=useState(null);
  useEffect(()=>{
    if(location.protocol!=="file:")fetch("/api/checkout").then(r=>r.json()).then(configure).catch(()=>configure(null));
  },[]);
  return <>
    <div className="fn-heading"><h1>Shop</h1></div>
    <section className="fn-grid" aria-label="Photographic prints">
      {prints.map(([name,place],i)=>{
        return <article key={name}>
          <Gallery onView={change(i)} index={i} Sheet={Sheet}/>
          <div className="fn-info"><h2>{name}</h2></div>
          <small>{place} · Museum-quality matte paper</small>
          <Options variants={items?.find(p=>p.title.startsWith("Field Notes 0"+(i+1)+" - "+name+" - A4"))?.variants} hidden={views[i]==="Photograph"} index={i} config={config}/>
        </article>
      })}
    </section>
    <section className="fn-grid" aria-label="Accessories" style={{marginTop:"5vw"}}>
      {designs.slice(3).map(([title,place,,type],i)=><article key={type}>
        <Gallery onView={change(i+3)} index={i+3} Sheet={Sheet} photos={items?.find(p=>p.title===accessoryTitles[i])?.photos}/>
        <div className="fn-info"><h2>{title}</h2></div>
        <small>{i?"Phone case":"Tote bag"} · {place}</small>
        <Options variants={items?.find(p=>p.title===accessoryTitles[i])?.variants} model={model} setModel={setModel} hidden={views[i+3]==="Photograph"} index={3+i} config={config}/>
      </article>)}
    </section>

  </>
}

function Product({product}){
  const [choice,choose]=useState(0);
  const variant=product.variants[choice];
  const title=product.title
  const description=/tote/i.test(product.title)?"Tote bag · Natural cotton":
    /iphone/i.test(product.title)?product.variants.length>1?"Phone case":"Phone case · "+variant.title.replace(/^Apple - /i,""):
    variant.title!==product.title?variant.title:""
  return <article>
    <Gallery photos={product.photos} product={title}/>
    <div className="fn-info"><h2>{title}</h2></div>
    {description&&<small>{description}</small>}
    <div className="print-options">
      {product.variants.length>1&&<select aria-label={"Options for "+title} value={choice} onChange={e=>choose(Number(e.target.value))}>
        {product.variants.map((v,i)=><option value={i} key={v.id}>{v.title.replace(/^Apple - /i,"")}</option>)}
      </select>}
      {variant.link && !variant.link.startsWith("mailto:")?<a href={variant.link}>View in store</a>:<span className="soon">Coming soon</span>}
    </div>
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
  const extras=items?.filter(p=>!accessoryTitles.includes(p.title)&&!prints.some(([name],i)=>p.title==="Field Notes 0"+(i+1)+" - "+name+" - A4"))??[];
  return <main className="simple-page shop-front">
    <Prints items={items}/>
    {extras.length>0 && <section className="fn-grid" style={{marginTop:"5vw"}}>{extras.map(p=><Product key={p.id} product={p}/>)}</section>}
    <button className="back" aria-label="Portfolio" onClick={onBack}><Arrow direction="left"/></button>
  </main>;
}
