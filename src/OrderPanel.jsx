import {useEffect,useRef,useState} from 'react'
import {moveOrder,orderItems,replaceSubsetOrder} from './displayOrder.js'
import './orderPanel.css'

export default function OrderPanel({items,order,revision,scopes,disabled,onSave,onDirty,saveLabel='Guardar orden'}){
 const [draft,setDraft]=useState(null),[scope,setScope]=useState(''),[busy,setBusy]=useState(false),[note,setNote]=useState(''),[over,setOver]=useState(null)
 const dragging=useRef(null)
 const ordered=orderItems(items,draft?.ids??order),active=scopes.find(s=>s.value===scope)||scopes[0]
 const visible=ordered.filter(active.contains),ids=visible.map(item=>item.id)
 const stale=!!draft&&draft.revision!==revision,locked=disabled||busy||stale
 useEffect(()=>{onDirty?.(!!draft)},[!!draft,onDirty])
 useEffect(()=>{if(!draft)return;const warn=e=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',warn);return ()=>window.removeEventListener('beforeunload',warn)},[!!draft])
 function move(from,to){
  if(locked)return
  const next=moveOrder(ids,from,to);if(next===ids)return
  setDraft({revision:draft?.revision??revision,ids:replaceSubsetOrder(ordered.map(item=>item.id),next)});setNote('')
 }
 async function save(){
  if(!draft||locked)return
  setBusy(true);setNote('Guardando orden...')
  try{await onSave(draft.ids,draft.revision);setDraft(null);setNote('Orden publicado correctamente.')}catch(e){setNote(e.message||'No se pudo guardar el orden. Conserva los cambios.')}finally{setBusy(false)}
 }
 return <div className="orderPanel">
  {scopes.length>1&&<label>Colección<select value={active.value} disabled={busy} onChange={e=>{setScope(e.target.value);setNote('')}}>{scopes.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select></label>}
  <p>Arrastra las imágenes o utiliza las flechas para cambiar su posición.</p>
  <small>{visible.length} elementos</small>
  <ol className="orderList" aria-label="Orden de aparición">{visible.map((item,i)=><li key={item.id} draggable={!locked} className={over===item.id?'orderRow orderTarget':'orderRow'} onDragStart={e=>{if(locked){e.preventDefault();return}dragging.current=item.id;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(item.id))}} onDragOver={e=>{if(!locked&&dragging.current!==null){e.preventDefault();setOver(item.id)}}} onDrop={e=>{e.preventDefault();const from=ids.indexOf(dragging.current);dragging.current=null;setOver(null);move(from,i)}} onDragEnd={()=>{dragging.current=null;setOver(null)}}>
   <span className="orderIndex" title="Arrastrar">{i+1}<span aria-hidden="true">&#8942;</span></span>
   {item.image?<img src={item.image} alt="" loading="lazy" draggable={false} referrerPolicy="no-referrer"/>:<span className="orderPlaceholder"/>}
   <span className="orderTitle">{item.title}{item.subtitle&&<small>{item.subtitle}</small>}</span>
   <div className="orderArrows"><button type="button" title="Subir" aria-label={'Subir '+item.title} disabled={locked||i===0} onClick={()=>move(i,i-1)}>&#8593;</button><button type="button" title="Bajar" aria-label={'Bajar '+item.title} disabled={locked||i===ids.length-1} onClick={()=>move(i,i+1)}>&#8595;</button></div>
  </li>)}</ol>
  {!visible.length&&<p>No hay elementos en esta selección.</p>}
  {stale&&<p role="alert">El catálogo ha cambiado. Descarta este orden para partir de la versión actual.</p>}
  <div className="orderButtons"><button type="button" className="orderSave" disabled={!draft||locked} onClick={save}>{saveLabel}</button>{draft&&<button type="button" disabled={busy} onClick={()=>{setDraft(null);setNote('')}}>Descartar orden</button>}</div>
  <p role="status">{note|| (draft?'Orden sin publicar.':'')}</p>
 </div>
}
