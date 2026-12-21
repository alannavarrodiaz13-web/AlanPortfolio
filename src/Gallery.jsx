import {useRef,useState,useId} from "react"
import {designs} from "./Studio"

function Accessory({index}){
 const id=useId().replaceAll(":",""),[title,place,file]=designs[index],bag=index===3
 const url=n=>"url(#"+id+n+")"
 return <svg className="pieceArt" viewBox={bag?"0 0 520 620":"0 0 320 660"} aria-label={title} role="img">
 <defs>
 <linearGradient id={id+"linen"}>
 {["#b19e80","#e2d5bd","#f5ecd9","#ded1b7","#f2e7d0","#f8efdb","#d7c6a9","#ac997b"].map((c,i)=><stop key={i} offset={[0,.03,.13,.2,.29,.71,.95,1][i]} stopColor={c}/>)}
 </linearGradient>
 <filter id={id+"grain"}><feTurbulence type="fractalNoise" baseFrequency=".67" numOctaves="3" stitchTiles="stitch"/></filter>
 <linearGradient id={id+"metal"} x2=".8" y2="1"><stop stopColor="#fafafa"/><stop offset=".3" stopColor="#716d66"/><stop offset=".55" stopColor="#e9e3da"/><stop offset="1" stopColor="#595650"/></linearGradient>
 <radialGradient id={id+"glass"} cx=".37" cy=".28"><stop stopColor="#7893ac"/><stop offset=".22" stopColor="#152738"/><stop offset=".55" stopColor="#111321"/><stop offset=".8" stopColor="#283342"/><stop offset="1" stopColor="#05060b"/></radialGradient>
 <clipPath id={id+"back"}><rect x="9" y="9" width="302" height="642" rx="50"/></clipPath>
 </defs>
 {bag?<g>
 {[0,1].map(n=><path key={n} d="M142 217 C143 -40 375 -40 378 217" transform={n?"translate(0 13)":""} stroke={n?url("linen"):"#b9a98e"} strokeWidth="30" fill="none"/>)}
 <path d="M24 175 Q260 184 496 175 L500 567 Q501 600 470 601 Q270 612 47 601 Q20 601 20 570Z" fill={url("linen")}/>
 <path d="M26 200 Q260 209 495 200 M128 178v47h30v-47m205 0v47h30v-47 M128 180l30 45m-30 0l30-45m205 0l30 45m-30 0l30-45" stroke="#ad9877" strokeDasharray="3 2" fill="none"/>
 <image href={"/photos/"+file+".jpg"} x="110" y="251" width="300" height="292" preserveAspectRatio="xMidYMid slice" style={{mixBlendMode:"multiply"}}/>
 <text x="110" y="566" fontFamily="Georgia" fontSize="15">{title}</text><text x="410" y="566" textAnchor="end" fontSize="6" letterSpacing="1">{place.toUpperCase()} / 2026 · ALAN NAVARRO</text>
 <rect x="25" y="181" width="470" height="416" filter={url("grain")} opacity=".32" style={{mixBlendMode:"multiply"}}/>
 </g>:<g>
 <rect x="3" y="3" width="314" height="654" rx="57" fill="#222427" stroke={url("metal")} strokeWidth="5"/>
 <image href={"/photos/"+file+".jpg"} width="320" height="660" preserveAspectRatio="xMidYMid slice" clipPath={url("back")}/>
 <rect x="21" y="22" width="161" height="166" rx="41" fill="#27282a" stroke="#121212" strokeWidth="6"/>
 <rect x="24" y="25" width="155" height="160" rx="39" fill={url("metal")} opacity=".38"/>
 {[[66,68],[66,142],[137,105]].map(([x,y])=><g key={y} transform={"translate("+x+" "+y+")"}>
 <circle r="35" fill="#111" stroke={url("metal")} strokeWidth="4"/><circle r="28" fill="#08090e" stroke="#383b40"/><circle r="19" fill={url("glass")}/><circle r="6"/><ellipse cx="-8" cy="-8" rx="4" ry="2" fill="white" opacity=".5"/></g>)}
 <circle cx="137" cy="51" r="13" fill="#fff3db"/><circle cx="137" cy="159" r="14" fill="#141619"/><circle cx="163" cy="145" r="3"/>
 <rect x="32" y="537" width="256" height="71" fill="#fffdf7" opacity=".94"/>
 <text x="160" y="570" textAnchor="middle" fontFamily="Georgia" fontSize="17">{title}</text>
 <text x="160" y="587" textAnchor="middle" fontSize="6" letterSpacing="1.5">ROSES / 2026 · ALAN NAVARRO</text>
 </g>}
 </svg>
}

export default function Gallery({index,Sheet}){
 const [view,set]=useState(0),dialog=useRef(),start=useRef(),title=designs[index][0]
 const step=n=>set(i=>(i+n+3)%3)
 const art=<div className={"productScene item"+index+" scene"+view} onTouchStart={e=>start.current=e.touches[0].clientX} onTouchEnd={e=>{const d=e.changedTouches[0].clientX-start.current;if(Math.abs(d)>35)step(d<0?1:-1)}}>
 {index<3?<Sheet index={index}/>:<Accessory index={index}/>}
 </div>
 const controls=<nav className="productViews" aria-label={title+" views"}>{["Studio",index<3?"Framed":"In light","Detail"].map((label,i)=><button key={i} aria-pressed={i===view} onClick={()=>set(i)}>{label}</button>)}</nav>
 return <><button className="expandPiece" aria-label={"Enlarge "+title} onClick={()=>dialog.current.showModal()}>{art}</button>{controls}
 <dialog ref={dialog} className="pieceZoom" aria-label={title} onKeyDown={e=>{if(e.key==="ArrowLeft")step(-1);if(e.key==="ArrowRight")step(1)}} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
 {art}{controls}<button className="pieceClose" aria-label="Close preview" onClick={()=>dialog.current.close()}>×</button></dialog></>
}
