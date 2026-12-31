import {destinationName} from './destinationNames.js'
import {useId,useState} from 'react'
import {productCollection,productTypes,shopTypes} from './shopPresentation.js'

export function ProductDetails({info}){
 const rows=[['Material',info.material],['Frame',info.frame],['Features',info.feature],['Production',info.production],['Environment',info.environment]].filter(([,value])=>value)
 if(!rows.length)return null
 return <details className="shopProductDetails"><summary>Product details <span aria-hidden="true"/></summary><dl>{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></details>
}

export function ShopFilters({collections,types,collection,type,onCollection,onType}){
 return <div className="shopFilters" role="navigation" aria-label="Filter shop">
  {collections.length>0&&<div className="shopFilterChoices" role="group" aria-label="Collection">{[['','All collections'],...collections.map(c=>[c,c])].map(([value,name])=><button type="button" className="shopFilter" key={value} aria-pressed={collection===value} onClick={()=>onCollection(value)}>{name}</button>)}</div>}
  {types.length>0&&<label className="shopTypeFilter"><select aria-label="Product type" value={type} onChange={e=>onType(e.target.value)}><option value="">All products</option>{types.map(t=><option key={t} value={t}>{shopTypes[t]}</option>)}</select></label>}
 </div>
}

export function ShopPresentationEditor({p,card,change,gallery}){
 const list=useId(),[finish,setFinish]=useState('default')
 const autoCollection=productCollection(p,{...card,shopCollection:''},gallery)
 const autoTypes=productTypes(p,{...card,shopType:''})
 const info=card.shopInfo?.[finish]||{}
 const updateInfo=(name,value)=>change({shopInfo:{...card.shopInfo,[finish]:{...info,[name]:value}}})
 const wallArt=!p.printify&&autoTypes.some(t=>['prints','framed'].includes(t))
 return <details className="shopPresentationEditor"><summary>Colecciones e información del producto</summary>
  <label>Colección en Shop<input maxLength={60} list={list} placeholder={autoCollection||'Automática o nueva colección'} value={destinationName(card.shopCollection||'')} onChange={e=>change({shopCollection:e.target.value})}/><datalist id={list}>{(gallery?.destinations||[]).map(d=><option key={d.name} value={d.name}/>)}</datalist></label>
  <small>Vacío: se deduce de la fotografía o su ubicación. Escribe otro nombre para crear una colección en Shop.</small>
  <label>Tipo de producto<select value={card.shopType||''} onChange={e=>change({shopType:e.target.value})}><option value="">Automático · {autoTypes.map(t=>shopTypes[t]).join(', ')}</option>{Object.entries(shopTypes).map(([id,name])=><option value={id} key={id}>{name}</option>)}</select></label>
  <h3>Product details · texto en inglés</h3>
  <small>Gelato indica el material según la referencia real. Deja los campos vacíos para usar esa información automática. Para Printify, escribe las características confirmadas por el proveedor.</small>
  {wallArt&&<label>Acabado<select value={finish} onChange={e=>setFinish(e.target.value)}><option value="default">Producto base</option><option value="print">Print only · sin marco</option><option value="frame">Print + frame</option></select></label>}
  <label>Material<input maxLength={220} placeholder="e.g. Premium matte paper · 200 g/m²" value={info.material||''} onChange={e=>updateInfo('material',e.target.value)}/></label>
  <label>Acabado o característica<input maxLength={220} placeholder="e.g. Smooth, non-reflective finish" value={info.feature||''} onChange={e=>updateInfo('feature',e.target.value)}/></label>
  <label>Origen o certificación ambiental<input maxLength={220} placeholder="Solo datos verificados" value={info.environment||''} onChange={e=>updateInfo('environment',e.target.value)}/></label>
  <small>La fabricación bajo pedido se muestra automáticamente. Evita prometer certificaciones o ventajas ambientales no confirmadas. Comprueba el desplegable Product details de la vista previa.</small>
 </details>
}
