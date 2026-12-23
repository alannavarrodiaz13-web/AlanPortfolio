import PhotoPurchase,{Download} from "./PhotoPurchase"
import Arrow from "./Arrow";
import { useState, useEffect } from "react";
import { projects, destinations, inFolder } from "./data";
import Shop from "./Shop";
import Atlas from "./Atlas";
import "./App.css";
import "./atlas.css";

const photo = path => window.portfolioPhotos?.[path] ?? path;
function App() {
 if(location.hash==="#order-received")return <main className="simple-page"><h1>Thank you</h1><p>Check your email for confirmation.</p><a style={{color:"inherit"}} href="/">Portfolio</a></main>
 if(location.hash.startsWith("#download="))return <Download session={location.hash.slice(10)}/>
 return <Portfolio/>
}
function Portfolio(){

const [atlas,setAtlas] = useState(true);
const [page, setPage] = useState(location.hash==="#shop"?"shop":"home");
const [selectedProject, setSelectedProject] = useState(()=>projects.find(p=>location.hash==="#photo="+p.id)||null);
const [selectedLocation, setSelectedLocation] = useState(null);
const [worksOpen, setWorksOpen] = useState(false);
const [worksFilter, setWorksFilter] = useState("FEATURED");
useEffect(() => {
if (selectedProject) {
window.scrollTo(0, 0);
}
}, [selectedProject]);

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

const featuredProjects = featuredTitles
.map((title) =>
projects.find(
(project) =>
project.title.toLowerCase() === title.toLowerCase()
)
)
.filter(Boolean);



const showMap=worksFilter==="MAP";
const workCategories = ["FEATURED", "MAP", ...destinations.map(d=>d.name.toUpperCase()),"ALL"];
const destination = destinations.find(d=>d.name.toUpperCase()===worksFilter);
const parent = destinations.find(d=>d.folders.some(folder=>folder.toUpperCase()===worksFilter));
const filteredProjects = worksFilter==="ALL" ? projects :
  worksFilter==="FEATURED" ? featuredProjects :
  projects.filter(p=>destination ? destination.folders.some(folder=>inFolder(p,folder)) : inFolder(p,parent?.folders.find(f=>f.toUpperCase()===worksFilter)));

const openHome = () => {
if(location.hash==="#shop")history.replaceState(null,"",location.pathname);
setAtlas(true);
setWorksFilter("FEATURED");
setPage("home");
setSelectedProject(null);
setSelectedLocation(null);
setWorksOpen(false);
setWorksFilter("FEATURED");
window.scrollTo(0, 0);
};

const selectWorksCategory = (category) => {
setAtlas(category==="MAP");

setWorksFilter(category);
setWorksOpen(false);
setSelectedProject(null);
setSelectedLocation(null);
setPage("home");
window.scrollTo(0, 0);
};

const openShop = () => {
setPage("shop");
setSelectedProject(null);
setSelectedLocation(null);

setWorksOpen(false);
window.scrollTo(0, 0);
};

const landing = atlas && page==="home" && !selectedProject;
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
        aria-expanded={worksOpen}
        className={worksOpen || (page==="home" && showMap) ? "nav-active" : ""}
        onClick={() => {
          setWorksOpen(!worksOpen);
          setSelectedProject(null);
          setSelectedLocation(null);
          setPage("home");
        }}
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
        onClick={() => {
          setWorksOpen(false);
          setPage("about");
          setSelectedProject(null);
          setSelectedLocation(null);
          window.scrollTo(0, 0);
        }}
      >
        ABOUT
      </button>

      <button
        onClick={() => {
          setWorksOpen(false);
          setPage("contact");
          setSelectedProject(null);
          setSelectedLocation(null);
          window.scrollTo(0, 0);
        }}
      >
        CONTACT
      </button>

    </nav>

  </header>


  {/* WORKS DROPDOWN */}

  {worksOpen && page === "home" && (

    <div className="works-dropdown">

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
    !selectedProject &&
    !selectedLocation && (

      <main>

        {atlas ? <Atlas explore={selectWorksCategory} showMap={showMap}/> :
          <section className="collection">
            <button className="back" aria-label={parent?.name ?? "Portfolio"} onClick={()=>parent ? selectWorksCategory(parent.name.toUpperCase()) : openHome()}><Arrow direction="left"/></button>
            <h1>{destination?.name ?? worksFilter.toLowerCase()}</h1>
            {filteredProjects.length} photograph{filteredProjects.length===1?"":"s"}
          </section>}


        {destination ? <section className="folders" aria-label={destination.name}>
          {destination.folders.map(folder=>{
            const photos=filteredProjects.filter(p=>inFolder(p,folder));
            const cover=photos.find(p=>p.id===(folder==="Serengeti"?1:34)) ?? photos[0];
            return <button key={folder} onClick={()=>selectWorksCategory(folder.toUpperCase())}>
              <span className="folder-cover">{cover ? <img src={cover.image} alt=""/> :
                <svg viewBox="0 0 64 48" width="56" aria-hidden="true"><path d="M4 13V9Q4 5 9 5H25L32 12H55Q60 12 60 17V38Q60 43 55 43H9Q4 43 4 38Z M4 17H60" fill="none" stroke="currentColor" strokeWidth="1.5"/></svg>}</span>
              <span className="folder-title">{folder} <Arrow direction="upRight"/></span>
              <small>{photos.length ? photos.length+" photograph"+(photos.length===1?"":"s") : "Coming soon"}</small>
            </button>
          })}
        </section> :

        !showMap && <section className="featured-section">

          <div className="section-heading">
            {worksFilter === "ALL"
              ? "ALL"
              : worksFilter}
          </div>

          <div className="featured-grid">

            {filteredProjects.map((project) => (

              <article
                className="photo-card"
                key={project.id}
                onClick={() => setSelectedProject(project)}
              >

                <div className="image-wrapper">

                  <img
                    loading="lazy" src={project.image}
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
                      {featuredDescriptions[project.title]}
                    </p>
                  )}

                </div>

              </article>

            ))}

          </div>

          {filteredProjects.length === 0 && (

            <p className="empty-category">
              Photographs coming soon.
            </p>

          )}

        </section>}
      </main>
    )}

  {/* LOCATION PAGE */}

  {page === "location" &&
    selectedLocation &&
    !selectedProject && (

      <main className="location-page">

        <button
          className="back" aria-label="Return to gallery"
          onClick={() => {
            setSelectedLocation(null);
            setPage("home");
            window.scrollTo(0, 0);
          }}
        >
          <Arrow direction="left"/>
        </button>


        <section className="location-intro">

          <p className="eyebrow">
            PROJECT
          </p>

          <h1>
            {selectedLocation}
            <br />
            <span className="contrast-title">
              SERIES.
            </span>
          </h1>

          <p className="location-story">
            A photographic series documenting places, wildlife
            and moments from the journey.
          </p>

        </section>


        <section className="location-gallery">

          {projects
            .filter(
              (project) =>
                project.location === selectedLocation
            )
            .map((project) => (

              <article
                className="location-photo"
                key={project.id}
                onClick={() =>
                  setSelectedProject(project)
                }
              >

                <div className="image-wrapper">

                  <img
                    src={project.image}
                    alt={project.title}
                  />

                  <div className="image-overlay">

                    <span>
                      VIEW PROJECT
                    </span>

                  </div>

                </div>

                <div className="photo-info">

                  <h2>
                    {project.title}
                  </h2>

                  <p>
                    {project.location}
                  </p>

                </div>

              </article>

            ))}

        </section>

      </main>
    )}


  {/* INDIVIDUAL PHOTO */}

  {selectedProject && (

    <main className="project-page">

      <button
        className="back" aria-label="Return to gallery"
        onClick={() => {setSelectedProject(null); if(atlas) requestAnimationFrame(()=>document.querySelector(".featured-section")?.scrollIntoView())}}
      >
        <Arrow direction="left"/>
      </button>

<div className="project-image">

  <img
    src={selectedProject.image}
    alt={selectedProject.title}
    onContextMenu={(e) => e.preventDefault()}
  />

</div>

<p className="image-note">
  Web resolution
</p>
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


        {selectedProject.settings && <div className="technical">

          <div>
            <span>DATE</span>
            <p>{selectedProject.date}</p>
          </div>

          <div>
            <span>CAMERA</span>
            <p>{selectedProject.camera}</p>
          </div>

          <div>
            <span>LENS</span>
            <p>{selectedProject.lens}</p>
          </div>

          <div>
            <span>SETTINGS</span>

            <p>
              Aperture&nbsp;&nbsp; {selectedProject.settings?.aperture}
              <br />
              Shutter&nbsp;&nbsp; {selectedProject.settings?.shutter}
              <br />
              ISO&nbsp;&nbsp; {selectedProject.settings?.iso}
            </p>
          </div>

        </div>}

      </div>

    </main>
  )}


  {/* ABOUT */}

  {page === "about" &&
    !selectedProject &&
    !selectedLocation && (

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
    !selectedProject &&
    !selectedLocation && (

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
