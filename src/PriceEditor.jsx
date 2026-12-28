import {useState,useEffect,useRef} from "react";
import {readAutoQuotes,saveQuotes,consultGelatoProduct,consultPrintify,applyPrintifyQuotes} from "./autoPricing.js";
import {shopVariants,finishes} from "./Shop";
import {euros,labelOf,orderedPaperSizes} from "./catalog.js";
import {countries,countryPrice} from "./countries.js";
import {estimates,priceBreakdown,targetPrice,recommendedPrice,pricePatch} from "./priceMath.js";
import {isLinkedPrint,collectLinkedQuotes,linkedProvider,linkedFinish} from './linkedPrints.js';

const countryName=code=>new Intl.DisplayNames(["es"],{type:"region"}).of(code)||countries[code];
const frameNames={Black:"Negro",White:"Blanco","Natural wood":"Madera natural","Dark wood":"Madera oscura"};
const money=n=>Number.isFinite(n)?euros(n):"—";
const toCents=value=>value.trim()===""?null:Math.round(Number(value.replace(",","."))*100);
function CompareSupplier({provider,quote,fees,goal,country}){
 const [base,setBase]=useState(""),[shipping,setShipping]=useState("")
 const b=toCents(base),s=toCents(shipping),other=provider==="Gelato"?"Printify":"Gelato"
 const valid=Number.isSafeInteger(b)&&b>0&&Number.isSafeInteger(s)&&s>=0
 const diff=valid&&quote?quote.base+quote.shipping-b-s:null
 return <details><summary>Comparar con {other} · {countryName(country)}</summary>
 <p>Busca el mismo tamaño, material y acabado en <a href="https://dashboard.gelato.com/" target="_blank" rel="noreferrer">Gelato</a> o <a href="https://printify.com/app/" target="_blank" rel="noreferrer">Printify</a>. Introduce los costes de una unidad en euros. Esta simulación no cambia la ficha.</p>
 <label>Fabricación en {other} (€)<input inputMode="decimal" value={base} onChange={e=>setBase(e.target.value)}/></label>
 <label>Envío estándar (€)<input inputMode="decimal" value={shipping} onChange={e=>setShipping(e.target.value)}/></label>
 <p>{provider} · {quote?money(quote.base+quote.shipping):"Sin costes disponibles"}</p>
 {valid&&<><p>{other} · {money(b+s)} · Venta sugerida para ganar {goal} € · {money(targetPrice(b,s,Math.round(goal*100),fees))}</p>
 {diff!==null&&<strong>{diff===0?"Mismo coste":(diff>0?other:provider)+" cuesta "+money(Math.abs(diff))+" menos por unidad"}</strong>}</>}
 </details>
}
function PriceInput({amount,onSave}){
 const [value,setValue]=useState(amount===undefined?"":(amount/100).toFixed(2));
 return <div className="priceAdjust"><label>Precio final (€, envío incluido)<input inputMode="decimal" value={value} onChange={e=>setValue(e.target.value)} placeholder="Sin venta"/></label><button type="button" onClick={()=>onSave(toCents(value))}>Guardar precio en borrador</button>{amount!==undefined&&<button type="button" onClick={()=>onSave(null)}>Desactivar este precio</button>}</div>;
}
export default function PriceEditor({p,card,publishedCard,change,request,busy,lock,notify,mode,preferred}){
 const available=shopVariants(p,card).filter(v=>!card.disabled.includes(v.id));
 const visible=card.views.some(v=>v.kind==="Print")?orderedPaperSizes(available):available;
 const framed=!p.printify&&card.frameMode!=="linked"&&card.views.some(v=>v.kind==="Frame");
 const [selected,select]=useState(preferred||""),[country,setCountry]=useState("ES"),[chosenFrame,setFrame]=useState("");
 const [rates,setRates]=useState(()=>readAutoQuotes(p.id)),[manual,setManual]=useState({}),[fees,setFees]=useState(estimates),[goal,setGoal]=useState(6),[status,setStatus]=useState("");
 const [loadingPrintify,setLoadingPrintify]=useState(false);
 const [loadingGelato,setLoadingGelato]=useState('');
 const [loadingAll,setLoadingAll]=useState(false);
 const requestRef=useRef(request);requestRef.current=request;
 useEffect(()=>{
  if(!p.printify)return;let active=true;setLoadingPrintify(true);setStatus("Consultando tarifas de Printify para todos los países.");
  consultPrintify(p.id,request).then(next=>{if(active){setRates(next);setStatus("Tarifas consultadas. Revisa los precios o aplícalos en bloque.")}}).catch(e=>{if(active)setStatus("No se pudieron consultar las tarifas: "+e.message)}).finally(()=>{if(active)setLoadingPrintify(false)});return ()=>{active=false};
 },[p.id]);
 const variant=visible.find(v=>v.id===selected)||visible[0];
 const selectedId=variant?.id;
 const selectedFrame=isLinkedPrint(selectedId)?'':selectedId==='manual-a5'?(chosenFrame||'Black'):framed?chosenFrame:'';
 const selectedProvider=isLinkedPrint(selectedId)?linkedProvider(card,selectedId):p.printify?'Printify':card.providers?.[selectedId]||(selectedId==='manual-a5'?'Pendiente':'Gelato');
 const selectedBucket=selectedFrame?'frames':'prints';
 const cached=!!rates[country]?.[selectedBucket]&&(isLinkedPrint(selectedId)?!!rates[country][selectedBucket][selectedId]:Object.keys(rates[country][selectedBucket]).length>0);
 useEffect(()=>{
  if(loadingAll||p.printify||!selectedId||!['Gelato','Pendiente'].includes(selectedProvider)&&!isLinkedPrint(selectedId)||cached)return;
  let active=true;const key=country+'|'+selectedBucket;setLoadingGelato(key);setStatus('Consultando tarifas de '+countryName(country)+'.');
  (selectedBucket==='frames'?requestRef.current({action:'frameRates',productId:p.id,country}):collectLinkedQuotes(requestRef.current,p.id,card,country)).then(result=>{
   if(!active)return;const entries=result[selectedBucket==='frames'?'rates':'quotes']||{};
   saveQuotes(p.id,country,selectedBucket==='prints'?entries:undefined,selectedBucket==='frames'?entries:undefined);
   setRates(prev=>({...prev,[country]:{...prev[country],[selectedBucket]:entries}}));setStatus(Object.keys(entries).length?'Tarifas de '+countryName(country)+' consultadas.':'No hay tarifa disponible para '+countryName(country)+'.');
  }).catch(()=>{if(active)setStatus('No se pudo consultar la tarifa de '+countryName(country)+'. Puedes reintentar.')}).finally(()=>{if(active)setLoadingGelato('')});
  return()=>{active=false;setLoadingGelato('')};
 },[p.id,p.printify,country,selectedBucket,selectedProvider,selectedId,cached]);
 if(!variant)return <p>No hay variantes visibles para configurar.</p>;
 const id=variant.id,frame=isLinkedPrint(id)?'':id==="manual-a5"?(chosenFrame||"Black"):framed?chosenFrame:"";
 const provider=isLinkedPrint(id)?linkedProvider(card,id):p.printify?"Printify":card.providers?.[id]||(id==="manual-a5"?"Pendiente":"Gelato");
 const external=!isLinkedPrint(id)&&!['Gelato','Pendiente'].includes(provider);
 const frameKey=frame?id+"-"+frame:id;
 const amount=countryPrice(card,country,id,frame);
 const publishedAmount=countryPrice(publishedCard||{},country,id,frame);
 const unpublished=publishedAmount!==amount;
 const bucket=frame?"frames":"prints";
 const quoteFor=(c,v=id,f=frame)=>{
  const key=f?v+"-"+f:v,entry=rates[c]?.[f?"frames":"prints"]?.[key];
  if(isLinkedPrint(v))return linkedProvider(card,v)==="Printify"?entry?.provider==="Printify"?entry:null:entry||null;
  const prov=p.printify?"Printify":card.providers?.[v]||(v==="manual-a5"?"Pendiente":"Gelato");
  if(!['Gelato','Pendiente'].includes(prov)){
   const m=manual[[c,v,f,prov].join("|")];
   if(m?.base!==""&&m?.shipping!==""&&m?.base!==undefined&&m?.shipping!==undefined){const base=toCents(m.base),shipping=toCents(m.shipping);if(Number.isSafeInteger(base)&&base>0&&Number.isSafeInteger(shipping)&&shipping>=0)return {base,shipping,manual:true};}
   return p.printify&&entry?.provider==="Printify"?entry:null;
  }
  if(f&&entry&&card.frameRefs?.[key]&&card.frameRefs[key]!==entry.uid)return null;
  return entry||null;
 };
 const quote=quoteFor(country),raw=rates[country]?.[bucket]?.[frameKey];
 const manualKey=[country,id,frame,provider].join("|"),estimate=amount&&quote?priceBreakdown(amount,quote.base,quote.shipping,fees):null;
 const peers=visible.flatMap(v=>[quoteFor(country,v.id,''),...(!isLinkedPrint(v.id)&&framed?Object.keys(finishes).filter(f=>!card.hiddenFrames?.includes(f)).map(f=>quoteFor(country,v.id,f)):[])]);
 const suggest=q=>recommendedPrice(q,country,Math.round(goal*100),fees,peers);
 const suggested=quote?suggest(quote):null;
 const frameMismatch=!!(frame&&raw?.uid&&card.frameRefs?.[frameKey]&&raw.uid!==card.frameRefs[frameKey]);
 const verifiedFrame=external||!frame||!!card.frameRefs?.[frameKey]||!!quote?.uid;
 async function consult(){
  const destination=country,type=bucket;
  lock(true);setStatus("Consultando el proveedor para "+countryName(destination)+"…");
  try{
   let result
   if(type==="frames")result=await request({action:"frameRates",productId:p.id,country:destination})
   else if(provider==="Gelato"&&/^[-a-f0-9]{36}$/i.test(card.printLinks?.[id]?.variantId||id)){
    const ref=card.printLinks?.[id],realId=ref?.variantId||id
    const response=await request({action:"quote",productId:ref?.productId||p.id,variantId:realId,country:destination})
    result={quotes:response.quotes?.[realId]?{[id]:response.quotes[realId]}:{}}
   }else result=await collectLinkedQuotes(request,p.id,card,destination)
   const entries={...rates[destination]?.[type],...(result[type==="frames"?"rates":"quotes"]||{})};
   saveQuotes(p.id,destination,type==='prints'?entries:undefined,type==='frames'?entries:undefined);
   setRates(prev=>({...prev,[destination]:{...prev[destination],[type]:entries}}));
   setStatus(Object.keys(entries).length?"Tarifas consultadas. Envío estándar medio de un artículo.":"El proveedor no ofrece tarifa para esta selección.");
  }catch(e){setStatus("No se pudieron consultar las tarifas: "+e.message)}finally{lock(false)}
 }
 function save(price){
  if(price!==null&&(!Number.isSafeInteger(price)||price<100||price>100000)){setStatus("Introduce un precio entre 1 y 1.000 €.");return;}
  if(price!==null&&(p.printify||isLinkedPrint(id)&&provider==="Printify")&&!quote){setStatus("Consulta primero las tarifas de Printify o introduce los costes confirmados.");return;}
  if(price!==null&&(!verifiedFrame||frameMismatch&&!external)){setStatus("Confirma primero la referencia del marco consultando Gelato; no se ha cambiado el precio.");return;}
  const patch=pricePatch(card,country,id,frame,price);
  if(price!==null&&frame&&quote?.uid&&!external){patch.frameRefs={...card.frameRefs,[frameKey]:quote.uid};if(id==="manual-a5")patch.providers={...card.providers,[id]:"Gelato"};}
  change(patch);setStatus(price===null?"Precio desactivado en el borrador.":"Precio guardado en el borrador. Pulsa Publicar cambios para actualizar la tienda.");
 }
 async function updatePrintify(apply=false){
  if(apply&&!confirm("¿Calcular el precio de este producto para todas las variantes y países con el beneficio objetivo? Solo se actualizará el borrador; los precios sin tarifa se conservan."))return;
  lock(true);setLoadingPrintify(true);setStatus("Consultando los costes y envíos de Printify.");
  try{
   const next=await consultPrintify(p.id,request);setRates(next);setManual({});
   if(apply){const r=applyPrintifyQuotes(card,visible,next,{overwrite:true,margin:Math.round(goal*100),fees});if(r.applied)change(r.card);setStatus(r.applied+" precios calculados en el borrador · "+r.unverified+" sin tarifa. Pulsa Publicar cambios.");}
   else setStatus("Tarifas consultadas para todos los países.");
  }catch(e){setStatus("No se pudieron consultar las tarifas: "+e.message)}finally{setLoadingPrintify(false);lock(false)}
 }
 async function updateGelato(apply){
  lock(true);setLoadingAll(true);setStatus('Preparando la consulta de Gelato…');
  try{
   const result=await consultGelatoProduct({p,card,variants:visible,request,apply,margin:Math.round(goal*100),fees,onProgress:({step,total,country})=>setStatus('Consultando '+step+'/'+total+' · '+countryName(country)+'…'),onRates:setRates});
   setRates(result.rates);
   if(apply&&result.applied)change(result.card);
   setStatus((apply?result.applied+' precios calculados en el borrador. Pulsa Publicar cambios.':'Tarifas de los 12 países consultadas.')+' '+result.unverified+' opciones sin tarifa verificada (se conservan los precios existentes).'+(result.failed?' '+result.failed+' consultas fallidas. Puedes reintentar.':''));
  }catch(e){setStatus('No se pudieron consultar todas las tarifas: '+e.message)}finally{setLoadingAll(false);lock(false)}
 }
 function changeProvider(value){
  if(!confirm("Cambiar de proveedor elimina los precios de esta variante en todos los países. ¿Continuar?"))return;
  const providers={...card.providers},prices={...card.prices},uk={...card.uk};
  if(value)providers[id]=value;else delete providers[id];delete prices[id];delete uk[id];
  const clean=field=>Object.fromEntries(Object.entries(card[field]||{}).filter(([k])=>!k.startsWith(id+"-")));
  const cleanIntl=(field,frames)=>Object.fromEntries(Object.entries(card[field]||{}).map(([c,values])=>[c,Object.fromEntries(Object.entries(values).filter(([k])=>frames?!k.startsWith(id+"-"):k!==id))]));
  change({providers,prices,uk,frameES:clean("frameES"),frameUK:clean("frameUK"),frameRefs:clean("frameRefs"),international:cleanIntl("international",false),frameInternational:cleanIntl("frameInternational",true)});setStatus("Proveedor cambiado en borrador. Revisa disponibilidad y precios.");
 }
 function applyVerified(){
  if(!confirm("¿Aplicar el beneficio objetivo a todas las variantes con tarifa verificada de "+countryName(country)+"? Solo cambia el borrador."))return;
  let next={...card},count=0;
  for(const v of visible)for(const f of frame?Object.keys(finishes):[""]){
   if(v.id==="manual-a5"&&!f||isLinkedPrint(v.id)&&f)continue;
   const q=quoteFor(country,v.id,f);if(!q||q.manual)continue;
   const price=suggest(q);if(!price)continue;
   next={...next,...pricePatch(next,country,v.id,f,price)};
   if(f&&q.uid){next.frameRefs={...next.frameRefs,[v.id+"-"+f]:q.uid};if(v.id==="manual-a5")next.providers={...next.providers,[v.id]:"Gelato"};}count++;
  }
  if(count)change(next);setStatus(count+" precios verificados aplicados al borrador. Revisa antes de publicar.");
 }
 const fmtProfit=(price,q)=>price&&q?money(priceBreakdown(price,q.base,q.shipping,fees).profit):"—";
 const rateRow=(c,v=id,f=frame)=>{const a=countryPrice(card,c,v,f),q=quoteFor(c,v,f);return <><td>{money(a)}</td><td>{q?money(q.base):"—"}</td><td>{q?money(q.shipping):"—"}</td><td className={a&&q&&priceBreakdown(a,q.base,q.shipping,fees).profit<0?"negativeProfit":""}>{fmtProfit(a,q)}</td></>};
 return <section className="priceBox pricingStudio">
  <h2>Precios, envíos y beneficio</h2>
  <p>Selecciona una variante y país. Consultar costes no modifica tus precios. Los importes se publican solo cuando pulses Publicar cambios.</p>
  {p.printify&&<div className="studioPublishChecklist"><strong>Tarifas automáticas de Printify</strong><p>Costes de fabricación y envío estándar de un artículo. Convertidos a euros con el cambio de referencia del BCE. Los gastos fiscales o de conversión reales pueden variar.</p><button disabled={busy||loadingPrintify} type="button" onClick={()=>updatePrintify(false)}>Actualizar tarifas de todos los países</button><button disabled={busy||loadingPrintify} type="button" onClick={()=>updatePrintify(true)}>Calcular precios de este producto · +{goal} €</button>{quote?.fxDate&&<small>Tipo de cambio de {quote.fxDate}.</small>}</div>}
  {!p.printify&&visible.some(v=>!card.providers?.[v.id]||card.providers[v.id]==='Gelato')&&<div className="studioPublishChecklist"><strong>Precios automáticos · Gelato y proveedores vinculados</strong><p>Consulta fabricación y envío de todas las variantes y acabados en los 12 países. Para los modelos habituales en España, usa el precio común siempre que cubra el margen. Calcula el precio con un beneficio estimado de {goal} €; conserva los precios sin tarifa verificada.</p><button disabled={busy||loadingAll||!!loadingGelato} type="button" onClick={()=>updateGelato(true)}>Calcular todos los precios de este producto · +{goal} €</button><button disabled={busy||loadingAll||!!loadingGelato} type="button" onClick={()=>updateGelato(false)}>Solo consultar tarifas de todos los países</button></div>}
  <p role="status" aria-live="polite">{status}</p>
  <div className="pricingSelects"><label>País de entrega<select value={country} onChange={e=>{setCountry(e.target.value);setStatus("")}}>{Object.keys(countries).map(c=><option key={c} value={c}>{countryName(c)}</option>)}</select></label>
  <label>Tamaño / modelo<select value={id} onChange={e=>{select(e.target.value);setStatus("")}}>{visible.map(v=><option key={v.id} value={v.id}>{labelOf(v)}{isLinkedPrint(v.id)?" · "+linkedFinish(card,v.id)+" / "+linkedProvider(card,v.id):""}</option>)}</select></label>
  {!isLinkedPrint(id)&&(framed||id==="manual-a5")&&<label>Acabado<select value={frame} onChange={e=>{setFrame(e.target.value);setStatus("")}}>{id!=="manual-a5"&&<option value="">Sin marco</option>}{Object.keys(finishes).map(f=><option key={f} value={f}>{frameNames[f]}{card.hiddenFrames?.includes(f)?" (oculto)":""}</option>)}</select></label>}
  <label>Proveedor<select disabled={p.printify||isLinkedPrint(id)} value={isLinkedPrint(id)?linkedProvider(card,id)==="Gelato"?"":linkedProvider(card,id):p.printify?"Printify":card.providers?.[id]||""} onChange={e=>changeProvider(e.target.value)}><option value="">{id==="manual-a5"?"Pendiente":"Gelato"}</option>{(id==="manual-a5"||card.providers?.[id]==="Gelato")&&<option value="Gelato">Gelato</option>}<option>Printify</option>{card.providers?.[id]==="Printful"&&<option>Printful</option>}</select></label></div>
  {external?<details open={!p.printify}><summary>{p.printify?"Introducir costes manualmente (opcional)":"Costes del proveedor"}</summary><div className="pricingSelects"><p>Introduce los costes confirmados por {provider} para {countryName(country)}; solo se usan para calcular aquí, no se publican ni se guardan en la tienda.</p>{[["base","Coste del producto (€)"],["shipping","Envío (€)"]].map(([k,label])=><label key={k}>{label}<input type="number" min="0" step=".01" value={manual[manualKey]?.[k]??""} onChange={e=>setManual(prev=>({...prev,[manualKey]:{...prev[manualKey],[k]:e.target.value}}))}/></label>)}</div></details>:<button type="button" disabled={busy||!!loadingGelato} onClick={consult}>Consultar {frame?"marcos":"costes y envío"} · {countryName(country)}</button>}
  {frameMismatch&&!external&&<p role="alert">La referencia de Gelato para este país difiere de la guardada. No se aplica automáticamente para evitar cambiar el marco de otros países.</p>}
  {!external&&frame&&!verifiedFrame&&<p>Sin referencia de marco verificada: consulta Gelato antes de activar la venta.</p>}
  <h3 aria-live="polite">Desglose · {countryName(country)}</h3>
  {unpublished&&<p role="status">Precio publicado en Shop: {money(publishedAmount)}. El precio del borrador solo cambia al pulsar Publicar cambios.</p>}
  <CompareSupplier key={[country,id,frame,provider].join('|')} {...{provider,quote,fees,goal,country}}/>
  {!quote&&!loadingGelato&&!loadingAll&&!loadingPrintify&&<p>{labelOf(variant)} · {countryName(country)}. {countryPrice(card,country,id,frame)?"Se conserva el precio guardado.":"Sin precio guardado para esta opción."} Revisa las otras medidas en Tamaño / modelo.</p>}
  {visible.length>1&&visible.length<=8&&<div>{visible.map(v=>{const amount=countryPrice(card,country,v.id,isLinkedPrint(v.id)?'':frame);return amount?<button type="button" key={v.id} aria-pressed={id===v.id} onClick={()=>{select(v.id);setStatus("")}}>{labelOf(v)} · {money(amount)}</button>:null})}</div>}
  <p>{loadingGelato||loadingPrintify||loadingAll?'Consultando costes…':quote?.manual?'Costes manuales para este país.':quote?'Tarifa de '+provider+' para '+countryName(country)+'. Algunos destinos tienen los mismos costes.':'Sin tarifa verificada para este destino.'}</p>
  <div className="pricingMetrics" key={[country,id,frame].join('|')}><div><small>Venta (envío incluido)</small><strong>{money(amount)}</strong></div><div><small>Coste de fabricación</small><strong>{quote?money(quote.base):"-"}</strong></div><div><small>Envío estándar</small><strong>{quote?money(quote.shipping):"-"}</strong></div><div className={estimate?.profit<0?"negativeProfit":"profitMetric"}><small>Beneficio estimado</small><strong>{estimate?money(estimate.profit):"-"}</strong>{estimate&&<small>{estimate.percent.toFixed(1)} % del precio</small>}</div></div>
  {quote?.delivery&&<p>Entrega estimada por Gelato (fabricación y transporte): {quote.delivery.min}–{quote.delivery.max} días. No garantizado.</p>}
  {(quote?.uid||variant.productUid)&&<details><summary>Material, acabado y referencia de fabricación</summary><p>{frame||linkedFinish(card,id)==="Frame"||String(quote?.uid||variant.productUid).startsWith("framed_")?"Producto con marco":"Producto base (sin marco si es una lámina)"}. El proveedor cobra el coste de esta referencia exacta; no se calcula un marco cuando se vende papel.</p><small style={{overflowWrap:"anywhere"}}>{quote?.uid||variant.productUid}</small></details>}
  {estimate?<p>Coste total estimado {money(estimate.total)} · IVA supuesto {money(estimate.vat)} · Stripe supuesto {money(estimate.payment)}.</p>:<p>{quote?"Añade un precio para calcular el beneficio.":"Consulta o introduce los costes para calcular el beneficio; no se inventan tarifas."}</p>}
  <PriceInput key={[country,id,frame,amount].join("|")} amount={amount} onSave={save}/>
  <div className="suggestedPrice"><label>Beneficio objetivo (€)<input type="number" min="0" max="100" step="1" value={goal} onChange={e=>setGoal(Math.min(100,Math.max(0,Number(e.target.value)||0)))}/></label><div><small>Precio orientativo</small><strong>{money(suggested)}</strong></div><button disabled={!suggested||!verifiedFrame||frameMismatch&&!external} onClick={()=>save(suggested)}>Usar precio orientativo</button></div>
  <details><summary>Supuestos del cálculo (editables)</summary><div className="pricingSelects">{[["vat","IVA sobre venta (%)",40],["stripe","Comisión Stripe (%)",20],["fee","Comisión fija (céntimos)",1000]].map(([k,label,max])=><label key={k}>{label}<input type="number" min="0" max={max} step={k==="fee"?1:.1} value={fees[k]} onChange={e=>setFees(prev=>({...prev,[k]:Math.max(0,Math.min(max,Number(e.target.value)||0))}))}/></label>)}</div><p>Son supuestos de cálculo, no tarifas fiscales ni comisiones reales garantizadas. No incluyen aduanas, devoluciones, posibles impuestos del proveedor, otros gastos o impuestos sobre beneficios. Comprueba los importes de cada pedido.</p></details>
  <details><summary>Comparar países · {labelOf(variant)}{frame?" · "+frameNames[frame]:""}</summary><div className="pricingTable"><table><thead><tr><th>País</th><th>Venta</th><th>Producto</th><th>Envío</th><th>Beneficio</th></tr></thead><tbody>{Object.keys(countries).map(c=><tr key={c} className={c===country?"selectedCountry":""}><th><button onClick={()=>{setCountry(c);setStatus("")}}>{countryName(c)}</button></th>{rateRow(c)}</tr>)}</tbody></table></div><p>- = sin precio o coste consultado. Consulta las tarifas de todos los países con el botón superior.</p></details>
  {visible.length>1&&<details><summary>Todas las variantes · {countryName(country)}</summary><div className="pricingTable"><table><thead><tr><th>Variante</th><th>Venta</th><th>Producto</th><th>Envío</th><th>Beneficio</th></tr></thead><tbody>{visible.filter(v=>frame||v.id!=="manual-a5").map(v=><tr key={v.id}><th><button onClick={()=>select(v.id)}>{labelOf(v)}{isLinkedPrint(v.id)?" · "+linkedProvider(card,v.id):""}</button></th>{rateRow(country,v.id,frame)}</tr>)}</tbody></table></div></details>}
  {!p.printify&&Object.keys(rates[country]?.[bucket]||{}).length>0&&<details><summary>Aplicar precios verificados en bloque</summary><p>No necesitas este paso si has calculado todos los precios del producto. Aplica únicamente las tarifas ya consultadas para {countryName(country)} ({frame?"marcos":"sin marco"}); omite referencias incompatibles y proveedores externos.</p><button onClick={applyVerified}>Aplicar beneficio objetivo a variantes verificadas</button></details>}
  <label><input type="checkbox" checked={!!card.sale} onChange={e=>change({sale:e.target.checked})}/> Permitir comprar las variantes con precio</label>
  <p>{mode==="live"?"Stripe en producción":mode==="test"?"Stripe en pruebas. No se cobra.":"Stripe desactivado. Puedes publicar los precios."} Tramita cada pedido con el proveedor indicado.</p>
 </section>;
}
