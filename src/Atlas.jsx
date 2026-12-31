import Arrow from "./Arrow";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import SmoothPhoto from "./SmoothPhoto.jsx";
import Freedom from "./Freedom";
import {destinations,projects,inFolder} from "./data";
import {createGlobe} from "./earth";

const clamp=n=>Math.min(3,Math.max(.75,n));
const rad=Math.PI/180;
const zero=()=>[0,0,0];
const initial=()=>compose(turn([19*rad,0,0]),turn([0,3.7*rad,0]));
function turn(v){
  const length=Math.hypot(...v);
  const k=length ? Math.sin(length/2)/length : 0;
  return [...v.map(x=>x*k),Math.cos(length/2)];
}
function compose([a,b,c,d],[x,y,z,w]){
  const q=[d*x+a*w+b*z-c*y,d*y+b*w+c*x-a*z,d*z+c*w+a*y-b*x,d*w-a*x-b*y-c*z];
  const n=Math.hypot(...q);
  return q.map(i=>i/n);
}
function matrix([x,y,z,w]){
  return [1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w),
    2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w),
    2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y)];
}
function arc(e,box){
  const x=2*(e.clientX-box.left)/box.width-1,y=1-2*(e.clientY-box.top)/box.height;
  const r=x*x+y*y,z=r<.5?Math.sqrt(1-r):.5/Math.sqrt(r);
  const n=Math.hypot(x,y,z);
  return [x/n,y/n,z/n];
}

function Globe({explore,places=destinations}){
  const canvas=useRef(null), fingers=useRef(new Map()),pins=useRef([]);
  const [zoom,setZoom]=useState(1);
  const currentPlaces=useRef(places);
  useLayoutEffect(()=>{currentPlaces.current=places;motion.current.animate?.()},[places]);
  const motion=useRef({q:initial(),speed:zero()});
  useEffect(()=>{
    const el=canvas.current,m=motion.current;
    let frame,last=0,timer;
    m.stopReturn=()=>{clearTimeout(timer);m.home=null};
    m.schedule=()=>{
      m.stopReturn();
      timer=setTimeout(()=>{
        if(fingers.current.size)return;
        m.speed=zero();
        const target=initial();
        const sign=m.q.reduce((sum,v,i)=>sum+v*target[i],0)<0?-1:1;
        m.home={from:m.q,to:target.map(v=>sign*v),start:performance.now()};
        m.animate();
      },2200);
    };
    let radius=el.getBoundingClientRect().width*.48/Number(el.parentElement.dataset.zoom);
    const resize=new ResizeObserver(([entry])=>{
      radius=entry.contentRect.width*.48;
      m.animate();
    });
    resize.observe(el);
    function wheel(e){if(!e.ctrlKey && !e.shiftKey)return;e.preventDefault();setZoom(v=>clamp(v-e.deltaY*.0015))}
    el.addEventListener("wheel",wheel,{passive:false});
    function tick(now){
      const dt=Math.min(32,now-last);
      last=now;
      m.q=compose(turn(m.speed.map(v=>v*dt)),m.q);
      m.speed=m.speed.map(v=>v*Math.exp(-dt/620));
      if(m.home){
        const {from,to,start}=m.home;
        const t=Math.max(0,Math.min(1,(now-start)/1650));
        const ease=t*t*(3-2*t);
        const q=from.map((v,i)=>v+(to[i]-v)*ease);
        const norm=Math.hypot(...q);
        m.q=q.map(v=>v/norm);
        if(t===1)m.home=null;
      }
      m.draw??=createGlobe(el,()=>m.animate());
      // Filter orientation once for both the canvas and the labels.
      const prev=m.rendered??m.q;
      const sign=prev.reduce((sum,v,i)=>sum+v*m.q[i],0)<0?-1:1;
      const alpha=1-Math.exp(-dt/28);
      const step=prev.map((v,i)=>sign*m.q[i]-v);
      const settling=Math.hypot(...step)>.00002;
      const blended=prev.map((v,i)=>v+step[i]*alpha);
      const length=Math.hypot(...blended);
      m.rendered=settling?blended.map(v=>v/length):m.q;
      const rotation=matrix(m.rendered);
      m.draw(rotation);
      currentPlaces.current.forEach((d,i)=>{
        const a=d.lon*rad,b=d.lat*rad;
        const x=Math.cos(b)*Math.sin(a),z=Math.cos(b)*Math.cos(a),y=Math.sin(b);
        const project=j=>rotation[j]*x+rotation[j+3]*y+rotation[j+6]*z;
        const pin=pins.current[i];
        if(!pin)return;
        const opacity=Math.min(1,Math.max(0,(project(2)-.025)/.16));
        pin.style.opacity=opacity;
        pin.style.visibility=opacity>0?"visible":"hidden";
        pin.style.transform="translate3d("+project(0)*radius+"px,"+(-project(1)*radius)+"px,0) translate(-50%,-50%) scale(var(--pin-scale))";
      });
      frame=0;
      if(Math.hypot(...m.speed)<=.000008)m.speed=zero();
      if(m.home||settling||Math.hypot(...m.speed)>0)m.animate();
    }
    m.animate=()=>{if(!frame)frame=requestAnimationFrame(tick)};
    m.animate();
    return ()=>{m.stopReturn();resize.disconnect();m.animate=()=>{};cancelAnimationFrame(frame);el.removeEventListener("wheel",wheel)};
  },[]);
  function move(e){
    const map=fingers.current,prev=map.get(e.pointerId),m=motion.current;
    if(!prev)return;
    const other=[...map.values()].find(p=>p!==prev);
    if(other){
      const distance=p=>Math.hypot(p.clientX-other.clientX,p.clientY-other.clientY);
      const ratio=distance(e)/Math.max(1,distance(prev));
      setZoom(v=>clamp(v*ratio));
      const angle=p=>Math.atan2(other.clientY-p.clientY,p.clientX-other.clientX);
      m.q=compose(turn([0,0,angle(e)-angle(prev)]),m.q);
      m.v=zero();
      m.animate();
    }else{
      const box=e.currentTarget.getBoundingClientRect();
      const [x,y,z]=arc(prev,box),[a,b,c]=arc(e,box);
      const axis=[y*c-z*b,z*a-x*c,x*b-y*a];
      const n=Math.hypot(...axis);
      const delta=axis.map(v=>v*Math.atan2(n,x*a+y*b+z*c)/Math.max(n,1e-8));
      m.q=compose(turn(delta),m.q);
      m.v=delta.map((v,i)=>.5*m.v[i]+.5*v/Math.max(5,e.timeStamp-prev.timeStamp));
      m.animate();
    }
    map.set(e.pointerId,e);
  }
  function release(e){
    const m=motion.current,prev=fingers.current.get(e.pointerId);
    fingers.current.delete(e.pointerId);
    if(prev && !fingers.current.size)m.schedule();
    if(prev && !fingers.current.size && e.timeStamp-prev.timeStamp<90 && !matchMedia("(prefers-reduced-motion: reduce)").matches){
      m.speed=m.v.map(v=>v/Math.max(1,Math.hypot(...m.v)/.005));
      m.animate();
    }
  }
  return <div className="world">
    <div className="sphere" data-zoom={zoom} style={{"--pin-scale":1/zoom,transform:"scale("+zoom+")"}}>
      <canvas ref={canvas} width="2048" height="2048" aria-label="Drag to rotate, pinch or Shift-scroll to zoom"
        onPointerDown={e=>{motion.current.stopReturn();motion.current.v=motion.current.speed=zero();fingers.current.set(e.pointerId,e);e.currentTarget.setPointerCapture(e.pointerId)}}
        onPointerUp={release} onLostPointerCapture={release} onPointerMove={move}/>
      {places.map((d,i)=><button key={d.name} ref={el=>{pins.current[i]=el}} className="pin"
        onClick={()=>explore(d.name.toUpperCase())}>{d.name} <Arrow direction="upRight"/></button>)}
    </div>
    <div className="zoom">
      <button aria-label="Zoom out" onClick={()=>setZoom(clamp(zoom-.25))}>−</button>
      <button aria-label="Reset globe" onClick={()=>{const m=motion.current;m.stopReturn();m.q=initial();m.rendered=m.q;m.speed=zero();m.animate();setZoom(1)}}>{Math.round(zoom*100)}%</button>
      <button aria-label="Zoom in" onClick={()=>setZoom(clamp(zoom+.25))}>+</button>
    </div>
  </div>
}

function PortfolioTitle(){
  const anchor=useRef(null),title=useRef(null);
  useLayoutEffect(()=>{
    const box=anchor.current,button=title.current;
    const site=box.closest(".site"),hero=box.closest(".atlas");
    let frame=0,layout,lastScroll=-1;
    const reduce=matchMedia("(prefers-reduced-motion: reduce)");
    const clamp01=v=>Math.min(1,Math.max(0,v));
    function paint(){
      frame=0;
      const scroll=Math.max(0,window.scrollY);
      if(scroll===lastScroll || (lastScroll>=layout.distance && scroll>=layout.distance))return;
      lastScroll=scroll;
      const ratio=clamp01(scroll/layout.distance);
      const p=reduce.matches?Number(ratio>.65):ratio*ratio*(3-2*ratio);
      site.style.setProperty("--fold",p);
      site.style.setProperty("--fade",clamp01(1-p*1.1));

      site.classList.toggle("compact",p>.94);
      for(const part of layout.parts){
        const {el,x,y,dx,dy,scale}=part;
        el.style.transform="translate3d("+(x+p*dx)+"px,"+(y+p*dy)+"px,0) scale("+(1+(scale-1)*p)+")";
      }
    }
    function measure(){
      const mobile=window.innerWidth<=850;
      const center=mobile?25:47;
      const bounds=Array.from(box.children,el=>el.getBoundingClientRect());
      const sizes=[mobile?25:34,mobile?17:23];
      const scales=Array.from(box.children,(el,i)=>sizes[i]/parseFloat(getComputedStyle(el).fontSize));
      const total=bounds[0].width*scales[0]+bounds[1].width*scales[1]+12;
      let left=mobile?(document.documentElement.clientWidth-total)/2:document.documentElement.clientWidth*.05;
      layout={distance:hero.offsetHeight*.72,parts:bounds.map((rect,i)=>{
        const x=rect.left,y=rect.top+window.scrollY,scale=scales[i];
        const target=left;
        left+=rect.width*scale+12;
        return {el:button.children[i],x,y,scale,dx:target-x,dy:center-rect.height*scale/2-y+(i?1:0)};
      })};
      lastScroll=-1;
      if(frame)cancelAnimationFrame(frame);
      paint();
    }
    function onScroll(){if(!frame)frame=requestAnimationFrame(paint)}
    const observer=new ResizeObserver(measure);
    observer.observe(box);observer.observe(hero);
    measure();
    window.addEventListener("scroll",onScroll,{passive:true});

    document.fonts.addEventListener("loadingdone",measure);
    return ()=>{
      observer.disconnect();
      window.removeEventListener("scroll",onScroll);

      document.fonts.removeEventListener("loadingdone",measure);
      cancelAnimationFrame(frame);
      site.classList.remove("compact");
      for(const key of ["--fold","--fade"])site.style.removeProperty(key);
    };
  },[]);
  const words=<><span className="script-word">My</span> <span className="portfolio-word">PORTFOLIO</span></>;
  return <>
    <h1 className="wordmark" ref={anchor}>{words}</h1>
    <div className="wordmark floating-title" role="button" tabIndex={0} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();window.scrollTo({top:0})}}} aria-label="My portfolio — back to top" ref={title} onClick={()=>window.scrollTo({top:0,behavior:"smooth"})}>{words}</div>
  </>;
}

export default function Atlas({explore,showMap,galleryProjects=projects,galleryDestinations=destinations,openPhoto}){
  if(!showMap)return <section className="atlas nature">
    <Freedom/>
    <div className="caption intro">
      <PortfolioTitle/>
      <p className="nature-credit">Wildlife &amp; Nature Photography</p>
    </div>
    <button className="scroll-cue" aria-label="Scroll to featured photographs" onClick={()=>document.querySelector(".featured-section").scrollIntoView()}><Arrow direction="down"/></button>
  </section>;
  return <><section className="atlas">
    <div className="caption intro">
      <p className="eyebrow">Wildlife &amp; Nature Photography</p>
      <PortfolioTitle/>

      <button className="enter" onClick={()=>explore("ALL")}>Explore all photos &nbsp; <Arrow direction="upRight"/></button>
    </div>
    <Globe explore={explore} places={galleryDestinations}/>
  </section>
  <section className="journeys" aria-label="Destinations">
    {galleryDestinations.map(d=><Ticket key={d.name} destination={d} explore={explore} galleryProjects={galleryProjects} openPhoto={openPhoto}/>)}
  </section></>
}


function Ticket({destination,explore,galleryProjects,openPhoto}){
  const {name,folders}=destination;
  const photos=galleryProjects.filter(p=>folders.some(f=>inFolder(p,f)));
  const strip=useRef(null);
  const plane=useRef(null);
  const mouse=useRef(null);
  const suppressClick=useRef(false);
  const storageKey="portfolio.ticket:"+name;
  const read=()=>{try{return JSON.parse(sessionStorage.getItem(storageKey)||"{}")||{}}catch{return {}}};
  const store=patch=>{try{sessionStorage.setItem(storageKey,JSON.stringify({...read(),...patch}))}catch{}};
  const [index,setIndex]=useState(0);
  function step(direction){
    const row=strip.current;
    if(row.children.length<2)return;
    const stride=row.children[1].offsetLeft-row.children[0].offsetLeft;
    row.scrollBy({left:stride*direction,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  }
  function launch(next){
    const icon=plane.current;
    icon.getAnimations().forEach(a=>a.cancel());
    setProgress(next);
    store({open:!!next});
    navigator.vibrate?.(next?[12,45,9]:9);
    if(!next || matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const track=icon.parentElement.getBoundingClientRect();
    const width=track.width-46;
    const x=document.documentElement.clientWidth-track.left+32;
    const radius=Math.min(105,width*.26,window.innerHeight*.16);
    const start=progress*.70*width;
    const end=width-radius*1.1;
    const frames=[];
    // Level entry and departure, with a complete loop in between.
    for(let i=0;i<=120;i++){
      const t=i/120;
      const a=Math.min(1,Math.max(0,(t-.26)/.46))*2*Math.PI;
      const u=Math.max(0,(t-.72)/.28);
      const entry=end+(start-end)*Math.max(0,1-t/.26);
      const px=entry+radius*Math.sin(a)+u*(x-end);
      const py=radius*(Math.cos(a)-1);
      frames.push({transform:"translate3d("+px+"px,"+py+"px,0) rotate("+(-a/rad)+"deg)",opacity:1});
    }
    icon.animate(frames,{duration:1640,easing:"linear"});
  }
  const [progress,setProgress]=useState(()=>read().open?1:0);
  const drag=useRef(null);
  const [moving,setMoving]=useState(false);
  const open=progress===1;
  useLayoutEffect(()=>{if(open&&strip.current)strip.current.scrollLeft=read().left||0},[open,photos.length]);
  function start(e){
    if(!e.isPrimary || e.button!==0)return;
    const track=e.currentTarget;
    track.setPointerCapture(e.pointerId);
    drag.current={id:e.pointerId,x:e.clientX,initial:progress,width:track.clientWidth-46};
    setMoving(true);
  }
  function finish(e){
    const d=drag.current;
    if(!d || d.id!==e.pointerId)return;
    drag.current=null;
    setMoving(false);
    const dx=e.clientX-d.x;
    if(e.type==="pointercancel")setProgress(d.initial);
    else if(!d.initial && dx<18)setProgress(0);
    else if(d.initial && dx>6)setProgress(1);
    else launch(1-d.initial);
  }
  return <article className={moving?"ticket moving":"ticket"} style={{"--cut":progress}}>
    <div className="ticket-row">
      <button className="tear" aria-expanded={open} aria-label={(open?"Hide ":"Reveal ")+name+" photographs"}
        onPointerDown={start} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={e=>{if(drag.current?.id===e.pointerId){setProgress(drag.current.initial);drag.current=null;setMoving(false)}}}
        onClick={e=>{if(e.detail===0)launch(open?0:1)}} aria-description="Drag right to take off, or press Enter"
        onPointerMove={e=>{
          const d=drag.current;
          if(d?.id===e.pointerId)setProgress(Math.max(0,Math.min(d.initial?1:.99,d.initial+(e.clientX-d.x)/d.width)));
        }}>
        <svg ref={plane} aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinejoin="round">
          <path d="M29 16Q29 14 25 14L20 14 11 3H8L12 14 5 15 2 11H1L2 16 1 21H2L5 17 12 18 8 29H11L20 18H25Q29 18 29 16Z"/>
        </svg>
      </button>
      <button className="ticket-title" onClick={()=>explore(name.toUpperCase())}>{name} <Arrow direction="upRight"/></button>
    </div>
    <div className="ticket-window" inert={!open}>
      <div className="filmstrip" ref={strip} tabIndex={0} role="region" aria-label={name+" photographs"}
        onScroll={e=>{
          const row=e.currentTarget;
          if(open)store({left:row.scrollLeft});
          if(row.children.length<2)return;
          setIndex(Math.round(row.scrollLeft/(row.children[1].offsetLeft-row.children[0].offsetLeft)));
        }}
        onPointerDown={e=>{
          suppressClick.current=false;
          if(e.pointerType!=="mouse" || e.button!==0)return;
          const row=e.currentTarget;
          mouse.current={x:e.clientX,left:row.scrollLeft,id:e.pointerId,dragged:false};
        }}
        onPointerMove={e=>{const drag=mouse.current;if(!drag||drag.id!==e.pointerId)return;const row=e.currentTarget,dx=e.clientX-drag.x;if(!drag.dragged&&Math.abs(dx)<7)return;if(!drag.dragged){drag.dragged=true;suppressClick.current=true;row.setPointerCapture(e.pointerId);row.classList.add("pulling")}row.scrollLeft=drag.left-dx}}
        onPointerUp={e=>{mouse.current=null;e.currentTarget.classList.remove("pulling")}}
        onPointerCancel={e=>{mouse.current=null;e.currentTarget.classList.remove("pulling")}}
        onPointerLeave={e=>{if(!mouse.current?.dragged)mouse.current=null}}
        onLostPointerCapture={e=>{mouse.current=null;e.currentTarget.classList.remove("pulling")}}>
        {photos.map(p=><button type="button" className="filmstrip-photo" key={p.id} aria-label={"View "+p.title} onClick={e=>{if(suppressClick.current&&e.detail!==0){suppressClick.current=false;return}openPhoto?.(p,e)}}><SmoothPhoto draggable={false} loading="lazy" src={p.image} alt={p.title}/></button>)}
      </div>
      <div className="strip-controls">
        <button aria-label={"Previous "+name+" photograph"} onClick={()=>step(-1)}><Arrow direction="left"/></button>
        <span>{photos.length?Math.min(index+1,photos.length):0} / {photos.length}</span>
        <button aria-label={"Next "+name+" photograph"} onClick={()=>step(1)}><Arrow/></button>
      </div>
    </div>
  </article>
}
