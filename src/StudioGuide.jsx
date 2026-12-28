import './studioGuide.css'
const tasks=[
 ['design','Diseñar','Foto y composición'],
 ['export','Exportar','Calidad y archivos'],
 ['publish','Fabricar','Gelato y Printify'],
 ['shop','Tienda','Productos y precios'],
 ['gallery','Galería','Fotos y portada'],
 ['originals','Originales','Descargas y R2'],
 ['orders','Pedidos','Envíos y marcos']
]
const guides={
 design:['Prepara tu diseño','Elige una composición o abre un proyecto .fieldnotes.','Carga el original desde tu dispositivo o desde Originales.','Ajusta el encuadre. Desmarca el texto inferior si quieres dejarlo en blanco.'],
 export:['Elige el archivo adecuado','Guarda el proyecto para poder volver a editarlo.','Comprueba los ppp reales de cada medida. El zoom reduce el detalle.','Descarga el PNG del tamaño que vas a imprimir. Para publicar directamente puedes saltarte la descarga.'],
 publish:['Del diseño a Shop','En Gelato elige una plantilla con las medidas que vendes. En Printify selecciona una tienda y un producto base.','Revisa cada variante, su encuadre y el precio con envío. Sin tarifa, comprueba otro tamaño o país.','Publica una vez. Mantén Studio abierto mientras calcula los precios y revisa la venta en Tienda.'],
 gallery:['Publica una fotografía','Elige Nueva fotografía o Editar existente.','Selecciona el JPG y su colección. Para crear un lugar, sitúalo primero en el mapa.','Revisa la venta digital antes de publicar. El orden y Featured se guardan por separado.'],
 originals:['Usa el JPG privado','Selecciona una fotografía y revisa si tiene original en R2.','Prueba la descarga gratis para comprobar el archivo que recibirá el cliente.','Pulsa Cargar original para diseñar con esa foto. Se abrirá Diseñar.'],
 orders:['Gestiona una venta','Consulta los pedidos pagados y verifica producto, variante y destino.','Para un marco, revisa también Pedidos pagados con marco. Comprueba si ya se ha tramitado antes de enviarlo al proveedor.','Cuando tengas el enlace del transportista, guárdalo en el pedido correspondiente.']
}
export function TaskNav({page,go,pricing,pending}){
 return <nav className="fnTasks" aria-label="Tareas de Studio">{tasks.map(([key,title,desc])=><button type="button" key={key} aria-current={page===key?'page':undefined} disabled={key==='shop'&&pricing} onClick={()=>go(key)}><strong>{title}</strong><span>{key==='publish'&&pending?pending+' pendientes':desc}</span></button>)}</nav>
}
export function TaskGuide({page,go,provider,ready,pricing}){
 const [title,...steps]=guides[page]
 return <aside className="fnGuide"><details key={page}><summary>Guía rápida · {title}</summary><ol>{steps.map(step=><li key={step}>{step}</li>)}</ol>
 {page==='publish'&&<p>{provider==='Gelato'?'Lámina y marco en una ficha: crea cada acabado por separado y vincúlalos en Tienda → Proveedores.':'Si ya existe en Printify, usa Añadir o actualizar en Shop. Comprueba que la venta esté activa en Tienda.'}</p>}</details>
 {page==='design'&&<button type="button" onClick={()=>go(ready?'publish':'originals')}>{ready?'Fabricar este diseño →':'Usar una foto de R2 →'}</button>}
 {page==='publish'&&<button type="button" disabled={ready&&pricing} onClick={()=>go(ready?'shop':'design')}>{ready?'Revisar tienda →':'Ir al diseño →'}</button>}
 </aside>
}
export function ShopGuide({section}){
 const tips={details:'Revisa el nombre, la descripción y la visibilidad. El orden de Shop se guarda aparte.',prices:'Selecciona país y medida. Compara los costes o calcula los precios. Revisa el margen y marca Permitir comprar para activar la venta.',providers:'Vincula la lámina y el marco del mismo diseño. Cada acabado conserva sus medidas y proveedor.',views:'Elige una vista y cambia su imagen. En fundas, selecciona el modelo antes de subir el mockup.'}
 return <aside className="fnGuide"><details key={section}><summary>Guía rápida · Cómo editar esta sección</summary><p>{tips[section]}</p><p>Comprueba la vista previa y pulsa Publicar cambios para actualizar Shop.</p></details></aside>
}
