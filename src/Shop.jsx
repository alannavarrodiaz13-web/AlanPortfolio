import {useEffect,useRef,useState} from "react";
import Arrow from "./Arrow";
import "./shop.css";

const prints=[
  ["Elephants","Serengeti","elephants/1"],
  ["Giraffe & Birds","Serengeti","giraffe/birds"],
  ["Focus on the freedom","Garraf","artyy"]
];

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

function Prints({items}){
  const dialog=useRef(null);
  const [index,select]=useState(0);
  const step=dir=>select(i=>(i+dir+prints.length)%prints.length);
  return <>
    <div className="fn-heading"><h1>Field <em>Notes</em></h1><span>Photographic prints · Vol. 01</span></div>
    <section className="fn-grid" aria-label="Field Notes prints">
      {prints.map(([name,place],i)=>{
        const link=items?.find?.(p=>p.title.startsWith("Field Notes 0"+(i+1)))?.variants[0]?.link;
        return <article key={name}>
          <button className="fn-stage" aria-label={"Enlarge "+name} onClick={()=>{select(i);dialog.current.showModal()}}>
            <Sheet index={i}/><span><Arrow direction="upRight"/></span>
          </button>
          <div className="fn-info"><h2>{name}</h2><a href={link||"mailto:alannavarrodiaz13@gmail.com?subject="+encodeURIComponent("Field Notes — "+name+" · A4 print")}>{link?"View in store":"Enquire"} <Arrow direction="upRight"/></a></div>
          <small>{place} · A4 · Museum-quality matte paper</small>
        </article>
      })}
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
    <Prints items={items}/>
    {extras.length>0 && <section className="shop-pieces">{extras.map(p=><Product key={p.id} product={p}/>)}</section>}
    <button className="back" aria-label="Portfolio" onClick={onBack}><Arrow direction="left"/></button>
  </main>;
}
