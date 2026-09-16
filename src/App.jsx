import { useState, useEffect } from "react";
import { projects } from "./data";
import { shopProducts } from "./shopData";
import "./App.css";

function App() {
const [page, setPage] = useState("home");
const [selectedProject, setSelectedProject] = useState(null);
const [selectedLocation, setSelectedLocation] = useState(null);
const [worksOpen, setWorksOpen] = useState(false);
const [worksFilter, setWorksFilter] = useState("FEATURED");
const [selectedShopProduct, setSelectedShopProduct] = useState(null);
const [selectedSize, setSelectedSize] = useState(null);
const [cart, setCart] = useState([]);
const [cartOpen, setCartOpen] = useState(false);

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

const locations = [...new Set(projects.map((project) => project.location))];

const workCategories = [
"FEATURED",
"SERENGETI",
"VIEWS",
"BEINGS",
"ALL",
];

const filteredProjects =
worksFilter === "ALL"
? projects
: worksFilter === "FEATURED"
? featuredProjects
: projects.filter(
(project) =>
project.location.toUpperCase() === worksFilter
);

const openHome = () => {
setPage("home");
setSelectedProject(null);
setSelectedLocation(null);
setWorksOpen(false);
setWorksFilter("FEATURED");
window.scrollTo(0, 0);
};

const selectWorksCategory = (category) => {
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
setSelectedShopProduct(null);
setWorksOpen(false);
window.scrollTo(0, 0);
};

const openShopProduct = (product) => {
setSelectedShopProduct(product);
setSelectedSize(product.sizes[0].id);
setCartOpen(false);
window.scrollTo(0, 0);
};

const addToCart = () => {
if (!selectedShopProduct || !selectedSize) return;

const size = selectedShopProduct.sizes.find((item) => item.id === selectedSize);
const itemId = `${selectedShopProduct.id}-${size.id}`;

setCart((currentCart) => {
const existingItem = currentCart.find((item) => item.id === itemId);

if (existingItem) {
return currentCart.map((item) =>
item.id === itemId ? { ...item, quantity: item.quantity + 1 } : item
);
}

return [
...currentCart,
{
id: itemId,
productId: selectedShopProduct.id,
title: selectedShopProduct.title,
image: selectedShopProduct.image,
size: size.label,
price: size.price,
quantity: 1,
},
];
});

setCartOpen(true);
};

const updateCartQuantity = (itemId, change) => {
setCart((currentCart) =>
currentCart
.map((item) =>
item.id === itemId
? { ...item, quantity: item.quantity + change }
: item
)
.filter((item) => item.quantity > 0)
);
};

const removeFromCart = (itemId) => {
setCart((currentCart) => currentCart.filter((item) => item.id !== itemId));
};

const cartCount = cart.reduce((total, item) => total + item.quantity, 0);
const cartSubtotal = cart.reduce(
(total, item) => total + item.price * item.quantity,
0
);

return ( <div className="site">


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
        className={worksOpen ? "nav-active" : ""}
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

      <button
        className={cartOpen ? "nav-active cart-toggle" : "cart-toggle"}
        onClick={() => setCartOpen(!cartOpen)}
      >
        CART{cartCount > 0 ? ` (${cartCount})` : ""}
      </button>

    </nav>

  </header>


  {/* WORKS DROPDOWN */}

  {worksOpen && page === "home" && (

    <div className="works-dropdown">

      {workCategories.map((category) => (

        <button
          key={category}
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


  {/* SHOP */}

  {page === "shop" && !selectedShopProduct && (

    <main className="shop-page">

      <section className="intro shop-intro">

        <p className="eyebrow">
          SELECTED PRINTS
        </p>

        <h1>
          Moments,
          <br />
          <span className="contrast-title">
            to keep.
          </span>
        </h1>

        <p className="intro-text">
          A selection of photographs available as fine-art prints.
        </p>

      </section>

      <section className="featured-section shop-grid-section">

        <div className="section-heading">
          AVAILABLE PRINTS
        </div>

        <div className="featured-grid">

          {shopProducts.map((product) => (

            <article
              className="photo-card"
              key={product.id}
              onClick={() => openShopProduct(product)}
            >

              <div className="image-wrapper">

                <img
                  src={product.image}
                  alt={product.title}
                />

                <div className="image-overlay">
                  <span>
                    VIEW PRINT
                  </span>
                </div>

              </div>

              <div className="featured-info">

                <div className="featured-title-row">
                  <h2>{product.title}</h2>
                  <span className="featured-location">{product.location}</span>
                </div>

                <p>FROM €{Math.min(...product.sizes.map((size) => size.price))}</p>

              </div>

            </article>

          ))}

        </div>

      </section>

    </main>

  )}


  {/* SHOP PRODUCT */}

  {page === "shop" && selectedShopProduct && (

    <main className="project-page shop-product-page">

      <button
        className="back"
        onClick={() => {
          setSelectedShopProduct(null);
          window.scrollTo(0, 0);
        }}
      >
        → BACK TO SHOP
      </button>

      <div className="project-image">
        <img
          src={selectedShopProduct.image}
          alt={selectedShopProduct.title}
        />
      </div>

      <div className="shop-product-details">

        <div>
          <p className="eyebrow">{selectedShopProduct.location}</p>
          <h1>{selectedShopProduct.title}</h1>
          <p className="story">{selectedShopProduct.description}</p>
        </div>

        <div className="product-options">

          <p className="option-label">SELECT SIZE</p>

          <div className="size-options">
            {selectedShopProduct.sizes.map((size) => (
              <button
                className={selectedSize === size.id ? "size-option selected" : "size-option"}
                key={size.id}
                onClick={() => setSelectedSize(size.id)}
              >
                <span>{size.label}</span>
                <span>€{size.price}</span>
              </button>
            ))}
          </div>

          <div className="product-price-row">
            <span>PRICE</span>
            <p>
              €{selectedShopProduct.sizes.find((size) => size.id === selectedSize)?.price}
            </p>
          </div>

          <button className="add-to-cart" onClick={addToCart}>
            ADD TO CART →
          </button>

          <p className="shop-note">
            Print options and checkout are currently presented as a preview.
          </p>

        </div>

      </div>

    </main>

  )}


  {/* HOME */}

  {page === "home" &&
    !selectedProject &&
    !selectedLocation && (

      <main>

        <section className="intro">

          <p className="eyebrow">
            PHOTOGRAPHER / VISUAL CREATOR
          </p>

          <h1>
            Moments,
            <br />
            <span className="captured">
              captured.
            </span>
          </h1>

          <p className="intro-text">
            Photography portfolio by Alan Navarro, based in Barcelona.
          </p>

        </section>


        {/* FEATURED / WORKS */}

        <section className="featured-section">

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
                    src={project.image}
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
              No projects in this category yet.
            </p>

          )}

        </section>

      </main>
    )}


  {/* LOCATION PAGE */}

  {page === "location" &&
    selectedLocation &&
    !selectedProject && (

      <main className="location-page">

        <button
          className="back"
          onClick={() => {
            setSelectedLocation(null);
            setPage("home");
            window.scrollTo(0, 0);
          }}
        >
          → BACK TO WORKS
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
        className="back"
        onClick={() => setSelectedProject(null)}
      >
        → BACK TO PROJECT
      </button>

<div className="project-image">

  <img
    src={selectedProject.image}
    alt={selectedProject.title}
    onContextMenu={(e) => e.preventDefault()}
  />

</div>

<p className="image-note">
  Web resolution · Originals: 24 MP
</p>
<a
  className="shop-button"
  href="https://alannavarro.pic-time.com/client/serengeti"
  target="_blank"
  rel="noreferrer"
>
  SEE MORE OR BUY →
</a>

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


        <div className="technical">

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

        </div>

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
              src="/photos/alan.jpg"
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
                  src="/photos/equipment/a6400.png"
                  alt="Sony α6400"
                />
                <p>Sony α6400</p>
              </div>

              <div className="equipment-item">
                <img
                  src="/photos/equipment/lens.png"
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
                Instagram →
              </a>

              <a href="mailto:alannavarrodiaz13@gmail.com">
                Email →
              </a>

            </div>

          </div>

        </div>

      </main>

  )}


  {/* CART */}

  {cartOpen && (

    <>
      <button
        className="cart-backdrop"
        aria-label="Close cart"
        onClick={() => setCartOpen(false)}
      />

      <aside className="cart-panel" aria-label="Shopping cart">

        <div className="cart-header">
          <p className="eyebrow">YOUR CART</p>
          <button className="cart-close" onClick={() => setCartOpen(false)}>×</button>
        </div>

        {cart.length === 0 ? (
          <div className="empty-cart">
            <p>Your cart is empty.</p>
            <button
              className="cart-shop-link"
              onClick={() => {
                setCartOpen(false);
                openShop();
              }}
            >
              EXPLORE PRINTS →
            </button>
          </div>
        ) : (
          <>
            <div className="cart-items">
              {cart.map((item) => (
                <article className="cart-item" key={item.id}>
                  <img src={item.image} alt={item.title} />
                  <div className="cart-item-info">
                    <div>
                      <h2>{item.title}</h2>
                      <p>{item.size}</p>
                    </div>
                    <p>€{item.price}</p>
                    <div className="cart-item-actions">
                      <div className="quantity-control">
                        <button onClick={() => updateCartQuantity(item.id, -1)}>−</button>
                        <span>{item.quantity}</span>
                        <button onClick={() => updateCartQuantity(item.id, 1)}>+</button>
                      </div>
                      <button className="remove-item" onClick={() => removeFromCart(item.id)}>
                        REMOVE
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <div className="cart-summary">
              <div>
                <span>SUBTOTAL</span>
                <p>€{cartSubtotal}</p>
              </div>
              <p className="cart-note">Shipping and taxes will be calculated at checkout.</p>
              <button className="checkout-preview">CHECKOUT COMING SOON →</button>
            </div>
          </>
        )}

      </aside>
    </>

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
          alannavarrodiaz13@gmail.com →
        </a>

        <a
          href="https://instagram.com/aalannavaarro"
          target="_blank"
          rel="noreferrer"
          className="instagram"
        >
          Instagram →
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
