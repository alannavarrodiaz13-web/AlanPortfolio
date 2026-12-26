import PhotoPurchase,{Download} from "./PhotoPurchase"
import Arrow from "./Arrow";
import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { projects as baseProjects, inFolder } from "./data";
import Shop from "./Shop";
import Atlas from "./Atlas";
import "./App.css";
import "./atlas.css";
import {useGallery} from "./galleryData.js";
import SmoothPhoto from "./SmoothPhoto.jsx";
import PhotoLicense from "./PhotoLicense.jsx";
import {parseRoute,routeHash,collectionBack} from "./routes.js";

const photo = path => window.portfolioPhotos?.[path] ?? path;
function App() {
 if(location.hash==="#order-received")return <main className="simple-page"><h1>Thank you</h1><p>Check your email for confirmation.</p><a style={{color:"inherit"}} href="/">Portfolio</a></main>
 if(location.hash.startsWith("#download="))return <Download session={location.hash.slice(10)}/>
 return <Portfolio/>
}
function Portfolio(){

const {projects,destinations,data,error,loaded}=useGallery();
const [route,setRoute]=useState(()=>parseRoute(location.hash));
const {page,category:worksFilter,landing:atlas}=route;
const selectedProject=projects.find(p=>p.id===route.photoId)||null;
const origin=useRef(null),gesture=useRef(null),returnCard=useRef(null);
const key=routeHash(route);
const currentKey=useRef(key);
const scrollKey=h=>"portfolio.scroll:"+h;
const readScroll=h=>{try{return Math.max(0,Number(sessionStorage.getItem(scrollKey(h)))||0)}catch{return 0}};
const remember=()=>{try{sessionStorage.setItem(scrollKey(currentKey.current),String(window.scrollY))}catch{}};
const pending=useRef({key,y:readScroll(key)});
const [worksOpen, setWorksOpen] = useState(false);
function navigate(next,{replace=false,y=0,card=null}={}){
 remember();const hash=routeHash(next);
 if(hash!==location.hash)history[replace?"replaceState":"pushState"](next.photoId&&next.from?{portfolioGallery:next.from}:null,"",location.pathname+location.search+hash);
 currentKey.current=hash;pending.current={key:hash,y,card};setRoute(next);setWorksOpen(false);
}
useEffect(()=>{
 const old=history.scrollRestoration;history.scrollRestoration="manual";
 const changed=()=>{const next=parseRoute(location.hash),hash=routeHash(next);if(hash===currentKey.current)return;remember();currentKey.current=hash;pending.current={key:hash,y:readScroll(hash),card:returnCard.current};returnCard.current=null;setRoute(next);setWorksOpen(false)};
 const onScroll=()=>{if(!pending.current)remember()};
 window.addEventListener("popstate",changed);window.addEventListener("hashchange",changed);window.addEventListener("scroll",onScroll,{passive:true});window.addEventListener("pagehide",remember);
 return ()=>{history.scrollRestoration=old;window.removeEventListener("popstate",changed);window.removeEventListener("hashchange",changed);window.removeEventListener("scroll",onScroll);window.removeEventListener("pagehide",remember)};
},[]);
useLayoutEffect(()=>{
 const task=pending.current;if(!task||task.key!==key)return;
 if(!loaded&&!error&&(task.y>0||task.card||route.photoId&&!selectedProject))return;
 const frame=requestAnimationFrame(()=>{if(pending.current!==task)return;const el=task.card&&document.querySelector(`[data-photo-id="${task.card.id}"]`);window.scrollTo({top:el?window.scrollY+el.getBoundingClientRect().top-task.card.top:task.y,behavior:"instant"});pending.current=null;remember()});
 return ()=>cancelAnimationFrame(frame);
},[route,loaded,error,selectedProject?.id]);
useEffect(()=>{
 if(!worksOpen)return;
 const outside=e=>{if(e.target instanceof Element&&!e.target.closest(".works-dropdown,[data-works-toggle]"))setWorksOpen(false)};
 const escape=e=>{if(e.key==="Escape"){e.stopPropagation();setWorksOpen(false)}};
 document.addEventListener("pointerdown",outside,true);window.addEventListener("keydown",escape,true);
 return ()=>{document.removeEventListener("pointerdown",outside,true);window.removeEventListener("keydown",escape,true)};
},[worksOpen]);

const featuredDescriptions = {
  "Giraffe & Birds":
    "One of my favourite photographs from the trip, capturing a giraffe in profile with three birds adding movement to the scene.",

  "Ostrich":
    "An ostrich standing alone in the open Serengeti, surrounded by a simple landscape that lets its shape stand out.",

  "Leopard":
    "The animal I most wanted to see in Tanzania, photographed sleeping peacefully among the branches of a tree.",

  "Cheetah":
    "A mother cheetah looking back towards us while her cubs were feeding, creating a brief moment of eye contact.",

  "Giraffe":
    "A close portrait of a giraffe with its long neck disappearing from the frame and soft light falling across its face.",

  "Elephants":
    "A family of elephants moving together through the Serengeti, capturing the quiet connection and scale of the group.",
};

const featuredTitles = [
"Giraffe & Birds",
"Ostrich",
"Leopard",
"Cheetah",
"Giraffe",
"Elephants",
];

const featuredProjects = featuredTitles.map(title=>baseProjects.find(p=>p.title.toLowerCase()===title.toLowerCase())?.id).map(id=>projects.find(p=>p.id===id)).filter(Boolean);



const showMap=worksFilter==="MAP";
const workCategories = ["FEATURED", "MAP", ...destinations.map(d=>d.name.toUpperCase()),"ALL"];
const destination = destinations.find(d=>d.name.toUpperCase()===worksFilter);
const parent = destinations.find(d=>d.name===collectionBack(destinations,worksFilter));
const filteredProjects = worksFilter==="ALL" ? projects :
  worksFilter==="FEATURED" ? featuredProjects :
  projects.filter(p=>destination ? destination.folders.some(folder=>inFolder(p,folder)) : inFolder(p,parent?.folders.find(f=>f.toUpperCase()===worksFilter)));

const subfolders=destination?.folders.filter(f=>f!==destination.name)||[];
const shownProjects=destination?filteredProjects.filter(p=>inFolder(p,destination.name)):filteredProjects;
const photoFolder=selectedProject&&(destinations.flatMap(d=>d.folders).find(f=>inFolder(selectedProject,f))||selectedProject.location);
const closePhoto=()=>{
 const next=route.from?parseRoute(route.from==="home"?"":route.from):photoFolder?parseRoute("#"+new URLSearchParams({works:photoFolder})):parseRoute("");
 const card=selectedProject?{id:selectedProject.id,top:origin.current?.top??120}:null;
 origin.current=null;
 if(route.from&&history.state?.portfolioGallery===route.from){returnCard.current=card;setWorksOpen(false);history.back();return;}
 navigate(next,{replace:true,y:readScroll(routeHash(next)),card});
};
const openPhoto=(p,e)=>{origin.current={id:p.id,top:e.currentTarget.getBoundingClientRect().top};navigate({...route,photoId:p.id,from:key.slice(1)||"home"})};
const sequence=selectedProject&&route.from&&shownProjects.some(p=>p.id===selectedProject.id)?shownProjects:selectedProject?projects.filter(p=>p.location===selectedProject.location):[];
const photoIndex=sequence.findIndex(p=>p.id===selectedProject?.id);
const before=sequence[photoIndex-1]?.image,after=sequence[photoIndex+1]?.image;
useEffect(()=>{if(!selectedProject)return;for(const src of [before,after])if(src){const img=new Image();img.decoding="async";img.src=src;img.decode?.().catch(()=>{})}},[selectedProject?.id,before,after]);
const movePhoto=step=>{const next=sequence[photoIndex+step];if(next)navigate({...route,photoId:next.id},{replace:true,y:window.scrollY})};
useEffect(()=>{if(!selectedProject)return;const key=e=>{if(e.target instanceof HTMLElement&&(e.target.closest("dialog,input,select,textarea,button,a")||e.target.isContentEditable))return;if(e.key==="ArrowLeft")movePhoto(-1);else if(e.key==="ArrowRight")movePhoto(1);else if(e.key==="Escape")closePhoto();else return;e.preventDefault()};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key)},[selectedProject,photoIndex,sequence]);
const openHome = () => navigate(parseRoute(""));
const selectWorksCategory = category => navigate(parseRoute("#"+new URLSearchParams({works:category})));
const openShop = () => navigate(parseRoute("#shop"));

const landing = atlas && page==="home" && !route.photoId;
return ( <div onClickCapture={e=>{
  const control=e.target.closest("button:not(.tear),a,[role=button],.photo-card");
  if(!control)return;
  if(navigator.vibrate?.(14))return;
  if(!matchMedia("(prefers-reduced-motion: reduce)").matches){
    control.animate([{filter:"brightness(.88)"},{filter:"brightness(1.05)"},{filter:"brightness(1)"}],{duration:240});
  }
}} className={landing?"site landing":"site"}>


  {/* NAVIGATION */}

  <header className="navbar">

    <button
      className="logo"
      onClick={openHome}
    >
      ALAN NAVARRO
    </button>

    <nav>

      <button
        data-works-toggle aria-controls="works-menu" aria-expanded={worksOpen}
        className={worksOpen || (page==="home" && showMap) ? "nav-active" : ""}
        onClick={() => setWorksOpen(open=>!open)}
      >
        WORKS
      </button>

      <button
        className={page === "shop" ? "nav-active" : ""}
        onClick={openShop}
      >
        SHOP
      </button>

      <button
        onClick={()=>navigate(parseRoute("#about"))}
      >
        ABOUT
      </button>

      <button
        onClick={()=>navigate(parseRoute("#contact"))}
      >
        CONTACT
      </button>

    </nav>

  </header>


  {/* WORKS DROPDOWN */}

  {worksOpen && (

    <div className="works-dropdown" id="works-menu">

      {workCategories.map((category) => (

        <button
          key={category}
          aria-current={worksFilter===category?"page":undefined}
          className={
            worksFilter === category
              ? "works-category active"
              : "works-category"
          }
          onClick={() => selectWorksCategory(category)}
        >
          {category}
        </button>

      ))}

    </div>

  )}


  {page === "shop" && <Shop onBack={openHome}/>}

  {/* HOME */}

  {page === "home" &&
    !route.photoId && (

      <main>

        {atlas ? <Atlas explore={selectWorksCategory} showMap={showMap} galleryProjects={projects} galleryDestinations={destinations}/> :
          <section className="collection">
            <button className="back" aria-label={parent?.name ?? "Portfolio"} onClick={()=>parent ? selectWorksCategory(parent.name.toUpperCase()) : openHome()}><Arrow direction="left"/></button>
            <h1>{destination?.name ?? worksFilter.toLowerCase()}</h1>
            <span className="photograph-count">{filteredProjects.length} photograph{filteredProjects.length===1?"":"s"}</span>
          </section>}


        {destination && subfolders.length>0 && <section className="folders" aria-label={destination.name}>
          {subfolders.map(folder=>{
            const photos=filteredProjects.filter(p=>inFolder(p,folder));
            const cover=photos.find(p=>p.id===(folder==="Serengeti"?1:34)) ?? photos[0];
            return <button key={folder} onClick={()=>selectWorksCategory(folder.toUpperCase())}>
              <span className="folder-cover">{cover ? <SmoothPhoto key={cover.image} src={cover.image} alt="" loading="lazy"/> :
                <svg viewBox="0 0 64 48" width="56" aria-hidden="true"><path d="M4 13V9Q4 5 9 5H25L32 12H55Q60 12 60 17V38Q60 43 55 43H9Q4 43 4 38Z M4 17H60" fill="none" stroke="currentColor" strokeWidth="1.5"/></svg>}</span>
              <span className="folder-title">{folder} <Arrow direction="upRight"/></span>
              <small className="photograph-count">{photos.length ? photos.length+" photograph"+(photos.length===1?"":"s") : "Coming soon"}</small>
            </button>
          })}
        </section>}

        {!showMap && (!destination || destination.folders.includes(destination.name)) && <section className="featured-section">

          <div className="section-heading">
            {destination?"Photographs":worksFilter}
          </div>

          <div className="featured-grid">

            {shownProjects.map((project,index) => (

              <article
                className="photo-card"
                key={project.id}
                data-photo-id={project.id}
                tabIndex={0} role="button" aria-label={"View "+project.title}
                onClick={e => openPhoto(project,e)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openPhoto(project,e)}}}
              >

                <div className="image-wrapper">

                  <SmoothPhoto key={project.image}
                    loading={index<4?"eager":"lazy"} src={project.image}
                    alt={project.title}
                  />

                  <div className="image-overlay">
                    <span>
                      VIEW PROJECT
                    </span>
                  </div>

                </div>


                <div className="featured-info">

                  <div className="featured-title-row">

                    <h2>
                      {project.title}
                    </h2>

                    <span className="featured-location">
                      {project.location}
                    </span>

                  </div>

                  {worksFilter === "FEATURED" && (
                    <p>
                      {data.photos.some(p=>p.id===project.id)?project.story:featuredDescriptions[project.title]}
                    </p>
                  )}

                </div>

              </article>

            ))}

          </div>

          {shownProjects.length === 0 && !subfolders.length && (

            <p className="empty-category">
              Photographs coming soon.
            </p>

          )}

        </section>}
      </main>
    )}

  {/* Direct links to new photos wait for the live gallery rather than showing the homepage. */}
  {route.photoId&&!selectedProject&&<main className="simple-page"><button className="back" aria-label="Return to gallery" onClick={closePhoto}><Arrow direction="left"/></button><p role="status">{error?"Unable to load the photograph. Please reload.":loaded?"Photograph unavailable.":"Loading photograph…"}</p></main>}

  {/* INDIVIDUAL PHOTO */}

  {selectedProject && (

    <main className="project-page">

      <button
        className="back" aria-label="Return to gallery"
        onClick={closePhoto}
      >
        <Arrow direction="left"/>
      </button>

<div className="project-image swipe-photo" onTouchStart={e=>{if(e.touches.length===1)gesture.current={x:e.touches[0].clientX,y:e.touches[0].clientY};else gesture.current=null}} onTouchEnd={e=>{const start=gesture.current;gesture.current=null;if(!start)return;const t=e.changedTouches[0],dx=t.clientX-start.x,dy=t.clientY-start.y;if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.5)movePhoto(dx<0?1:-1)}} onTouchCancel={()=>gesture.current=null}>

  <SmoothPhoto key={selectedProject.image}
    fetchPriority="high" src={selectedProject.image} width={selectedProject.width} height={selectedProject.height}
    alt={selectedProject.title}
    onContextMenu={(e) => e.preventDefault()}
  />

{sequence.length>1&&<div className="photo-navigation"><button aria-label="Previous photograph" disabled={photoIndex<=0} onClick={()=>movePhoto(-1)}><Arrow direction="left"/></button><button aria-label="Next photograph" disabled={photoIndex>=sequence.length-1} onClick={()=>movePhoto(1)}><Arrow direction="right"/></button></div>}
</div>

<div className="image-meta"><p className="image-note">Web resolution</p>{sequence.length>1&&<span className="photo-position" aria-live="polite">{photoIndex+1} / {sequence.length}</span>}</div>
      <PhotoPurchase key={selectedProject.id} photo={selectedProject}/>
      <div className="project-details">

        <div>

          <p className="eyebrow">
            {selectedProject.location}
          </p>

          <h1>
            {selectedProject.title}
          </h1>

          <p className="story">
            {selectedProject.story}
          </p>

        </div>


        {(selectedProject.settings||selectedProject.date||selectedProject.camera||selectedProject.lens) && <div className="technical">

          {selectedProject.date&&<div>
            <span>DATE</span>
            <p>{selectedProject.date}</p>
          </div>}

          {selectedProject.camera&&<div>
            <span>CAMERA</span>
            <p>{selectedProject.camera}</p>
          </div>}

          {selectedProject.lens&&<div>
            <span>LENS</span>
            <p>{selectedProject.lens}</p>
          </div>}

          {selectedProject.settings&&<div>
            <span>SETTINGS</span>

            <p>
              {Object.entries(selectedProject.settings).filter(([,v])=>v).map(([k,v])=><span style={{display:"block",color:"inherit"}} key={k}>{k==="iso"?"ISO":k[0].toUpperCase()+k.slice(1)}&nbsp;&nbsp; {v}</span>)}
            </p>
          </div>}

        </div>}

      </div>

    </main>
  )}


  {/* ABOUT */}

  {page === "about" &&
    !selectedProject && (

      <main className="simple-page">

        <p className="eyebrow">
          ABOUT
        </p>

        <h1>
          About
          <br />
          <span className="contrast-title">
            ME.
          </span>
        </h1>

        <div className="about-content">

          <div className="about-image">

            <img
              src={photo("/photos/alan-web.jpg")}
              alt="alan"
            />

          </div>

          <div className="about-text">

            <p>
              I'm Alan, a 17-year-old student and photographer based in
              Barcelona. I'm passionate about nature, travelling and
              discoveringnew places, always looking for new stories and
              moments to capture.
              I love creating things and exploring different forms of
              visual art, from photography and editing to experimenting
              with new ideas and creative projects. For me, photography
              is a way of documenting the world while also seeing it
              from my own perspective.
            </p>

            <p>
              I enjoy documenting places, people and moments
              through photography, while also exploring editing
              and visual work.
            </p>

            <div className="equipment">

              <div className="equipment-item">
                <img
                  src={photo("/photos/equipment/a6400.png")}
                  alt="Sony α6400"
                />
                <p>Sony α6400</p>
              </div>

              <div className="equipment-item">
                <img
                  src={photo("/photos/equipment/lens.png")}
                  alt="Sony 55–210mm"
                />
                <p>55–210mm</p>
              </div>

            </div>


            <div className="socials">

              <a
                href="https://instagram.com/aalannavaarro"
                target="_blank"
                rel="noreferrer"
              >
                Instagram <Arrow/>
              </a>

              <a href="mailto:alannavarrodiaz13@gmail.com">
                Email <Arrow/>
              </a>

            </div>

          </div>

        </div>

      </main>

  )}


  {/* CONTACT */}

  {page === "contact" &&
    !selectedProject && (

      <main className="simple-page contact-page">

        <p className="eyebrow">
          CONTACT
        </p>

        <h1>
          Let's work
          <br />
          <span className="contrast-title">
            TOGETHER.
          </span>
        </h1>

        <a
          className="email"
          href="mailto:alannavarrodiaz13@gmail.com"
        >
          alannavarrodiaz13@gmail.com <Arrow/>
        </a>

        <a
          href="https://instagram.com/aalannavaarro"
          target="_blank"
          rel="noreferrer"
          className="instagram"
        >
          Instagram <Arrow/>
        </a>

      </main>

    )}


  <footer>
    <PhotoLicense/>

    <span>
      © 2026 ALAN NAVARRO
    </span>

    <span>
      BARCELONA
    </span>

  </footer>

</div>
);
}

export default App;
