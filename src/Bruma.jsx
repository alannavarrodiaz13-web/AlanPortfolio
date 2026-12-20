import {useEffect,useRef} from "react";

// A fixed, tileable field of noise keeps the fog coherent while it drifts.
function fogField(){
  const size=256, noise=new Float32Array(size*size);
  let seed=127;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let n=4;n<=128;n*=2){
    const grid=Float32Array.from({length:n*n},random);
    const at=(x,y)=>grid[(y%n)*n+x%n];
    for(let i=0;i<noise.length;i++){
      const x=(i%size)*n/size,y=Math.floor(i/size)*n/size;
      const a=Math.floor(x),b=Math.floor(y);
      let u=x-a,v=y-b;
      u=u*u*(3-2*u);v=v*v*(3-2*v);
      noise[i]+=((at(a,b)*(1-u)+at(a+1,b)*u)*(1-v)+(at(a,b+1)*(1-u)+at(a+1,b+1)*u)*v-.5)/Math.sqrt(n);
    }
  }
  return noise;
}

export default function Bruma(){
  const scene=useRef(null),mist=useRef(null);
  useEffect(()=>{
    const el=scene.current,hero=el.parentElement;
    const ctx=mist.current.getContext("2d");
    const width=360,height=192;
    const image=ctx.createImageData(width,height),noise=fogField();
    const mobile=matchMedia("(max-width:850px) and (orientation:portrait)");
    const reduced=matchMedia("(prefers-reduced-motion: reduce)");
    let frame,last=0,time=0,x=0,y=0,tx=0,ty=0,gust=0,active=false;
    const sample=(a,b)=>noise[(Math.floor(b)&255)*256+(Math.floor(a)&255)];
    function draw(now){
      if(!active)return;
      if(!reduced.matches)frame=requestAnimationFrame(draw);
      if(now-last<33&&!reduced.matches)return;
      const dt=Math.min(.06,(now-last)/1000);
      last=now;time+=dt;
      const portrait=mobile.matches;
      x+=(tx-x)*dt*3;y+=(ty-y)*dt*3;
      gust*=Math.exp(-dt*1.6);
      el.style.setProperty("--dx",x*(portrait?8:13)+"px");
      el.style.setProperty("--dy",y*8+"px");
      el.style.setProperty("--wind",(Math.sin(time*.48)*(portrait?5:1.1)+x*(portrait?7:3)+gust*(portrait?6:2.7))+"deg");
      const shift=time*(portrait?17:3)+x*(portrait?32:12);
      for(let j=0;j<height;j++){
        const level=j/height,band=Math.exp(-((level-.58)**2)*13);
        const drift=shift+Math.sin(j*.043+time*.32)*6;
        for(let i=0;i<width;i++){
          const dx=i-180*(1+x),dy=j-96*(1+y);
          const wake=gust*1900/(1900+dx*dx+dy*dy);
          const u=i*.52-drift-wake*18,v=j*.97+y*7-wake*9;
          const a=Math.floor(u),b=Math.floor(v),fx=u-a,fy=v-b;
          const f=(sample(a,b)*(1-fx)+sample(a+1,b)*fx)*(1-fy)+(sample(a,b+1)*(1-fx)+sample(a+1,b+1)*fx)*fy;
          const k=(j*width+i)*4;
          image.data[k]=251;image.data[k+1]=249;image.data[k+2]=230;
          image.data[k+3]=band*(portrait?88+f*360:70+f*214)*(1-.9*wake);
        }
      }
      ctx.putImageData(image,0,0);
    }
    function breeze(e){
      if(reduced.matches)return;
      const rect=hero.getBoundingClientRect();
      tx=2*(e.clientX-rect.left)/rect.width-1;
      ty=2*(e.clientY-rect.top)/rect.height-1;
      gust=e.type==="pointerdown"?1:Math.max(gust,portrait?.78:.4);
    }
    function settle(){tx=ty=0}
    const observer=new IntersectionObserver(([entry])=>{
      active=entry.isIntersecting;
      cancelAnimationFrame(frame);
      if(active)frame=requestAnimationFrame(draw);
    });
    observer.observe(hero);
    hero.addEventListener("pointermove",breeze);
    hero.addEventListener("pointerdown",breeze);
    hero.addEventListener("pointerleave",settle);
    return ()=>{
      active=false;observer.disconnect();cancelAnimationFrame(frame);
      hero.removeEventListener("pointermove",breeze);
      hero.removeEventListener("pointerdown",breeze);
      hero.removeEventListener("pointerleave",settle);
    };
  },[]);
  const path="/photos/bruma.jpg";
  return <div ref={scene} className="bruma" aria-hidden="true">
    <img alt="" src={globalThis.portfolioPhotos?.[path]??path} fetchPriority="high"/>
    <canvas width="360" height="192" ref={mist}/>
    <div className="haze"/>
    <svg className="bough" viewBox="0 0 500 430">
      <defs>
        <linearGradient id="leaf" x2="1" y2="1"><stop stopColor="#172e24"/><stop offset="1" stopColor="#6b8149"/></linearGradient>
        <g id="twig" fill="url(#leaf)">
          <path d="M0 0 Q98 15 213 87 Q101 21 0 5Z"/>
          {Array.from({length:15},(_,i)=>{
            const t=i/15;
            return <path key={i} transform={`translate(${12+190*t} ${3+34*t+45*t*t}) rotate(${(i%2?-20:72)+t*19}) scale(${1.15-.54*t})`} d="M0 0 Q29 -23 77 5 Q28 13 0 0"/>;
          })}
        </g>
      </defs>
      <path d="M-20 1 Q140 80 350 330 Q159 93 -14 27Z" fill="#263929"/>
      {Array.from({length:9},(_,i)=>{
        const t=i/9;
        return <use key={i} href="#twig" transform={`translate(${10+318*t} ${25+161*t+130*t*t}) rotate(${i%2?-26:52}) scale(${1.2-.63*t})`}/>;
      })}
    </svg>
  </div>;
}
