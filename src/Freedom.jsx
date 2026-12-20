import {useEffect,useRef} from "react";

export default function Freedom(){
  const scene=useRef(null);
  useEffect(()=>{
    const el=scene.current,hero=el.parentElement;
    const reduced=matchMedia("(prefers-reduced-motion: reduce)");
    let timer;
    function sway(e){
      if(reduced.matches)return;
      const rect=hero.getBoundingClientRect();
      const x=(e.clientX-rect.left)/rect.width;
      const y=(e.clientY-rect.top)/rect.height;
      const force=e.pointerType==="touch"?1.5:1;
      el.style.setProperty("--sway",((x-.5)*3.2*force)+"%");
      el.style.setProperty("--rise",((y-.5)*1.15*force)+"%");
    }
    function settle(){
      clearTimeout(timer);
      timer=setTimeout(()=>{
        el.style.setProperty("--sway","0%");
        el.style.setProperty("--rise","0%");
      },320);
    }
    const events={pointerdown:sway,pointermove:sway,pointerup:settle,pointerleave:settle,pointercancel:settle};
    for(const [name,fn] of Object.entries(events))hero.addEventListener(name,fn,{passive:true});
    return ()=>{
      clearTimeout(timer);
      for(const [name,fn] of Object.entries(events))hero.removeEventListener(name,fn);
    };
  },[]);
  const path="/photos/artyy.jpg";
  const src=globalThis.portfolioPhotos?.[path]??path;
  return <div className="freedom" ref={scene} aria-hidden="true">
    <div className="freedom-frame">
      <img src={src} alt="" fetchPriority="high"/>
      <div className="blossoms"><img src={src} alt=""/></div>
    </div>
  </div>;
}
