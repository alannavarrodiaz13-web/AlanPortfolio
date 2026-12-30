import {TaskNav,TaskGuide} from './StudioGuide.jsx'
import Originals from "./Originals"
import GalleryEditor from "./GalleryEditor.jsx"
import {useGallery} from "./galleryData.js"
import {uploadPrivate,fileFingerprint} from "./privateFiles.js"
import {fonts,fetchShop} from "./catalog.js"
import {consultPrintify,applyPrintifyQuotes} from "./autoPricing.js"
import {requiresSmallDesign,compositionFor,compositionMetrics,validSmallDesign,pairedCards,readPairs} from './productionPair.js'
import {designParents,designLinkError,printDesignTitle} from './printDesigns.js'
import {readPendingGelato,publishPendingGelato,checkPendingGelato} from './pendingGelato.js'
import {recommendedPrice} from './priceMath.js'
import {importPrintifyCard,printifyCardId} from "./printifyCatalog.js"
import {loadSupplierSelection,publishRequirements,validPrintPositions,printPositionLabel} from "./supplierSelection.js"
import "./studio.css"
import StoreEditor from "./StoreEditor"
import {OrderTracking} from "./OrderTracking.jsx"
import {shopImageData,shopImagePayload} from "./shopImage.js"
import {useState,useRef,useEffect} from "react"
import {designs,printedFooter,projectIdentity} from "./designs"
import GelatoSetup from "./GelatoSetup.jsx"
import {areaKey} from "./gelatoTemplates.js"
import {readPresets,savePresets,validLayout,presetTitle} from "./designPresets.js"
import {printSizes as sizes,printMetrics,pngWithDensity,isPaperFormat,validCustomFormat} from "./printResolution.js"
export default function Studio({request}){
 const gallery=useGallery();
 const loadOriginal=(file,p)=>{go("design");pick(-1);name(p.title);setProductName(p.title.slice(0,100));loc(p.location);reset();loadFile(file)}
 const [id,pick]=useState(0),[title,name]=useState("Elephants"),[place,loc]=useState("Serengeti"),[format,size]=useState("A4"),[vertical,rotate]=useState(false),[src,photo]=useState("/photos/elephants/1.jpg"),[x,X]=useState(50),[y,Y]=useState(50),[zoom,Z]=useState(100),[year,date]=useState("2026"),[msg,info]=useState(""),[ready,set]=useState(false)
 const [custom,setCustom]=useState({width:300,height:400,paper:true}),[layoutMode,setLayoutMode]=useState("default"),[marginSide,setMarginSide]=useState(7.6),[marginTop,setMarginTop]=useState(6.6),[marginBottom,setMarginBottom]=useState(13.4)
 const [presets,setPresets]=useState(readPresets),[presetName,setPresetName]=useState(""),[presetId,setPresetId]=useState("")
 const [gelatoSelection,setGelatoSelection]=useState(null),[previewArea,setPreviewArea]=useState(null)
 const [frameSelection,setFrameSelection]=useState(null),[both,setBoth]=useState(false)
 const [smallDesign,setSmallDesign]=useState(null),[mainDesign,setMainDesign]=useState(null)
 const [fullBleedOf,setFullBleedOf]=useState(''),[designCatalog,setDesignCatalog]=useState(null),[designCatalogError,setDesignCatalogError]=useState('')
 const layout=layoutMode==="custom"?{side:marginSide,top:marginTop,bottom:marginBottom}:undefined
 const metricsOptions={custom,layout,fullBleed:layoutMode==='full'}
 const [productName,setProductName]=useState("Elephants"),[showFooter,setShowFooter]=useState(true)
 const canvas=useRef(),original=useRef(null),render=useRef(null)
 const [light,L]=useState(100),[contrast,C]=useState(100),[sat,S]=useState(100),[quality,Q]=useState("native"),[fileLabel,F]=useState("Copia web"),[busy,B]=useState(false)
 const [productionQuality,setProductionQuality]=useState("300")
 const [face,setFace]=useState("Georgia"),[caption,setCaption]=useState("Arial"),[caps,setCaps]=useState(false),[typeSize,setTypeSize]=useState(100)
 const [webCopy,copy]=useState(null)
 const [editing,edit]=useState(false)
 const [sourceLong,setSourceLong]=useState(0)
 const [sourcePixels,setSourcePixels]=useState(null)
 const fileInput=useRef(),projectInput=useRef(),smallInput=useRef()
 function composition(){return {custom,layoutMode,marginSide,marginTop,marginBottom,face,caption,caps,typeSize,title,showFooter,place,year,format,vertical,x,y,zoom,light,contrast,sat,quality}}
 function applyComposition(d){size(d.format);rotate(d.vertical);setCustom(d.custom||custom);setLayoutMode(d.layoutMode);setMarginSide(d.marginSide);setMarginTop(d.marginTop);setMarginBottom(d.marginBottom);setFace(d.face);setCaption(d.caption);setCaps(d.caps);setTypeSize(d.typeSize);name(d.title);setShowFooter(d.showFooter);loc(d.place);date(d.year);X(d.x);Y(d.y);Z(d.zoom);L(d.light);C(d.contrast);S(d.sat);Q(d.quality);setPreviewArea(null)}
 async function importSmall(file){
  try{
   if(!original.current)throw Error('Carga primero el original del diseño principal.')
   const bytes=new Uint8Array(await file.slice(0,65536).arrayBuffer()),n=bytes.indexOf(10)
   if(n<1)throw Error('No es un proyecto Field Notes.')
   const m=JSON.parse(new TextDecoder().decode(bytes.slice(0,n)))
   const smallFormat=m.format==='13 × 18 cm'||m.format==='Custom'&&[m.custom?.width,m.custom?.height].sort((a,b)=>a-b).every((v,i)=>Math.abs(v-[130,180][i])<4)
   if(m.version!==1||!smallFormat)throw Error('Elige el proyecto de 13 × 18 cm (5 × 7″).')
   const pic=file.slice(n+1);if(pic.size!==original.current.size)throw Error('El proyecto pequeño debe usar el mismo JPG original.')
   const [a,b]=await Promise.all([original.current,pic].map(async f=>new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))))
   if(a.some((v,i)=>v!==b[i]))throw Error('El proyecto pequeño usa otra imagen. Utiliza el mismo original.')
   const d={...composition(),...m,format:'13 × 18 cm',showFooter:projectIdentity(m).showFooter,face:fonts.includes(m.face)?m.face:'Georgia',caption:fonts.includes(m.caption)?m.caption:'Arial'}
   if(!validSmallDesign(d)||d.vertical!==vertical)throw Error('Comprueba los ajustes y que ambos proyectos tienen la misma orientación.')
   setSmallDesign(d);info('Composición de 5 × 7″ importada.')
  }catch(e){info(e.message||'No se pudo importar el proyecto pequeño.')}
 }
 function editSmall(){const main=composition();setMainDesign(main);applyComposition({...compositionFor(main,smallDesign,{finish:'Print',title:'13x18 cm'}),format:'13 × 18 cm'});setPreviewArea(null)}
 function finishSmall(save){if(save){if(vertical!==mainDesign.vertical){info('El diseño pequeño debe tener la misma orientación que el principal.');return}setSmallDesign({...composition(),format:'13 × 18 cm'})}applyComposition(mainDesign);setMainDesign(null)}
 function newFormat(f){size(f);setPreviewArea(null);setPresetId("")}
 function resetLayout(){setLayoutMode("default");setMarginSide(7.6);setMarginTop(6.6);setMarginBottom(13.4);setPresetId("")}
 function reset(){X(50);Y(50);Z(100);L(100);C(100);S(100)}
 function loadFile(file){
  setFullBleedOf('')
  setSmallDesign(null);setMainDesign(null)
  setProductName(previous=>previous.trim()?previous:(file.name||"Nuevo producto").replace(/\.[^.]+$/,"").slice(0,100));
  original.current=file;photo(URL.createObjectURL(file));F(file.name+" · "+(file.size/1e6).toFixed(2)+" MB")
 }
 function fresh(){
  setFullBleedOf('')
  setSmallDesign(null);setMainDesign(null)
  pick(-1);name("");setProductName("");setShowFooter(true);loc("");date(String(new Date().getFullYear()));size("A4");rotate(false);resetLayout();setPreviewArea(null);reset();photo("");original.current=null;F("Elige una foto original");set(false);info("Nuevo diseño");fileInput.current.click()
 }
 function download(blob,suffix,exportFormat=format){
  if(!blob){info("No hay memoria suficiente. Prueba con 300 ppp.");return}
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=(productName.trim()||title.trim()||"Field Notes")+"-"+exportFormat+suffix;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }
 async function project(){
  const file=original.current||await fetch(src).then(r=>r.blob())
  const meta=JSON.stringify({version:1,smallDesign:validSmallDesign(smallDesign)?smallDesign:null,custom,layoutMode,marginSide,marginTop,marginBottom,face,caption,caps,typeSize,title,productName,showFooter,place,year,format,vertical,x,y,zoom,light,contrast,sat,quality,fileLabel,type:file.type})
  download(new Blob([meta,"\n",file]),".fieldnotes")
 }
 async function openProject(file){
  setFullBleedOf('')
  try{
   const bytes=new Uint8Array(await file.slice(0,65536).arrayBuffer()),n=bytes.indexOf(10)
   const m=JSON.parse(new TextDecoder().decode(bytes.slice(0,n)))
   if(n<1||m.version!==1||!(Object.hasOwn(sizes,m.format)||m.format==="Custom"&&validCustomFormat(m.custom))||!/^image\/(jpeg|png|webp|avif|heic|heif)$/i.test(m.type)||![m.title,m.place,m.year,m.fileLabel].every(v=>typeof v==="string")||!["300","native"].includes(m.quality)||![m.x,m.y,m.zoom,m.light,m.sat,m.contrast].every(v=>Number.isFinite(v)&&v>=0&&v<=250)||m.zoom<100)throw Error()
   setSmallDesign(validSmallDesign(m.smallDesign)?m.smallDesign:null);setMainDesign(null);const identity=projectIdentity(m);resetLayout();setPreviewArea(null);if(validLayout(m)){setCustom(m.custom||custom);setLayoutMode(m.layoutMode);setMarginSide(m.marginSide);setMarginTop(m.marginTop);setMarginBottom(m.marginBottom)};setProductName(identity.productName);setShowFooter(identity.showFooter);
   const pic=file.slice(n+1,file.size,m.type);original.current=pic;photo(URL.createObjectURL(pic));pick(-1);name(m.title);loc(m.place);date(m.year);size(m.format);if(validCustomFormat(m.custom))setCustom(m.custom);rotate(!!m.vertical);X(m.x);Y(m.y);Z(m.zoom);L(m.light);C(m.contrast);S(m.sat);Q(m.quality);F(m.fileLabel);setFace(fonts.includes(m.face)?m.face:"Georgia");setCaption(fonts.includes(m.caption)?m.caption:"Arial");setCaps(!!m.caps);setTypeSize(m.typeSize>=60&&m.typeSize<=140?m.typeSize:100)
  }catch{info("No se pudo abrir este proyecto Field Notes.")}
 }
 const paper=isPaperFormat(format,custom)
 function savePreset(){
  const label=presetName.trim();if(!label){info("Escribe un nombre para tu plantilla.");return}
  const entry={id:crypto.randomUUID(),name:label.slice(0,70),format,custom,vertical,showFooter,layoutMode,marginSide,marginTop,marginBottom,face,caption,caps,typeSize}
  if(!validLayout(entry)||presets.length>=40){info("Revisa las medidas y márgenes; máximo 40 plantillas.");return}
  const next=[...presets,entry];if(!savePresets(next)){info("No se pudo guardar la plantilla en este navegador.");return}
  setPresets(next);setPresetId(entry.id);setPresetName("");info("Plantilla de diseño guardada. No contiene la foto.")
 }
 function applyDesignPreset(id){
  const m=presets.find(p=>p.id===id);if(!m)return
  pick(-1);setPresetId(m.id);setPreviewArea(null);size(m.format);if(validCustomFormat(m.custom))setCustom(m.custom);rotate(m.vertical);setShowFooter(m.showFooter);setLayoutMode(m.layoutMode);setMarginSide(m.marginSide);setMarginTop(m.marginTop);setMarginBottom(m.marginBottom);setFace(fonts.includes(m.face)?m.face:"Georgia");setCaption(fonts.includes(m.caption)?m.caption:"Arial");setCaps(!!m.caps);setTypeSize(m.typeSize||100)
 }
 function choose(i){
  if(i<0)return;setSmallDesign(null);setMainDesign(null);reset();resetLayout();setPreviewArea(null);original.current=null;F("Copia web");const [t,p,f,s]=designs[i];pick(i);name(t);setProductName(t.slice(0,100));setShowFooter(true);loc(p);photo("/photos/"+f+".jpg");size(s);rotate(i===2);X(50);Y(50);Z(100)
 }
 useEffect(()=>()=>{if(src.startsWith("blob:"))URL.revokeObjectURL(src)},[src])
 useEffect(()=>{
  if(!src){setSourceLong(0);setSourcePixels(null);canvas.current.width=1;canvas.current.height=1;return}
  let active=true;const im=new Image();set(false);info("Preparando…")
  im.onerror=()=>{if(active)info("Prueba con un JPEG o PNG.")}
  im.onload=()=>{
   if(!active)return
   setSourceLong(Math.max(im.width,im.height));setSourcePixels([im.width,im.height]);
   function paint(c,preview,targetFormat=format,area=null,overrideQuality=null){
   const d=compositionFor(composition(),smallDesign,area||(!mainDesign&&targetFormat==='13 × 18 cm'?{finish:'Print',title:'13x18 cm'}:null));const {vertical,zoom,quality,x,y,light,contrast,sat,title,place,year,showFooter,caps,typeSize,face,caption,custom}=d;const opts=compositionMetrics(d);
   const paper=area?area.finish!=="Other":isPaperFormat(targetFormat,custom),bag=targetFormat==="Tote"
   const metrics=printMetrics(targetFormat,vertical,im.width,im.height,zoom,overrideQuality||quality,{...opts,paper,area})
   const {w,h,bleed,a,b,W,H,scale,factor}=metrics
   const g=c.getContext("2d")
   const k=preview?1100/(Math.max(w,h)+2*bleed):factor
   const pixelsW=Math.round((w+2*bleed)*k),pixelsH=Math.round((h+2*bleed)*k);if(!preview&&pixelsW*pixelsH>120000000)throw Error("Archivo demasiado grande; usa 300 ppp o reduce el tamaño.")
   c.width=pixelsW;c.height=pixelsH
   g.scale(k,k);g.translate(bleed,bleed)
   if(paper){g.fillStyle="#fffdf7";g.fillRect(-bleed,-bleed,w+2*bleed+1,h+2*bleed+1)}
   g.save();g.filter="brightness("+light+"%) contrast("+contrast+"%) saturate("+sat+"%)";g.beginPath();g.rect(a,b,W,H);g.clip();g.drawImage(im,a+(W-im.width*scale)*x/100,b+(H-im.height*scale)*y/100,im.width*scale,im.height*scale);g.restore()
   const footer=printedFooter({format:targetFormat,title,place,year,showFooter,caps})
   if(footer){
    g.fillStyle="#282d26"
    const base=bag?h*.965:h*(h>w?.96:.947)
    if(footer.title.trim()){g.font=W*.027*typeSize/100+"px "+face;g.fillText(footer.title,a,base,W*.51)}
    g.textAlign="right";g.font=W*.013+"px "+caption;g.fillText(footer.caption,w-a,base,W*.46)
   }
   return metrics
   }
   const metrics=paint(canvas.current,true,format,previewArea),dpi=Math.floor(metrics.effectiveDpi+1e-8)
   render.current=(targetFormat=format,area=null,preview=false,overrideQuality=null)=>{const out=document.createElement("canvas");const m=paint(out,preview,targetFormat,area,overrideQuality);return {out,metrics:m}}
   info(im.width+" × "+im.height+" px de origen · "+metrics.width+" × "+metrics.height+" px de salida · "+dpi+" ppp efectivos en la foto"+(dpi<250?" · Usa el original o reduce el zoom para ganar detalle.":""));set(true)
  };im.src=src;return()=>{active=false}
 },[src,title,showFooter,place,year,format,vertical,x,y,zoom,paper,light,contrast,sat,quality,face,caption,caps,typeSize,custom,layoutMode,marginSide,marginTop,marginBottom,previewArea,smallDesign,mainDesign])
 const [pairs,setPairs]=useState(()=>{try{return readPairs(localStorage.getItem('studio.gelatoPairs'))}catch{return {}}});const pairsRef=useRef(pairs);pairsRef.current=pairs
 function rememberPair(frameId,printId){const next={...pairsRef.current};if(printId)next[frameId]={printId};else delete next[frameId];try{localStorage.setItem('studio.gelatoPairs',JSON.stringify(next))}catch{};pairsRef.current=next;setPairs(next)}
 const [notice,notify]=useState(""),[pendingIds,setPendingIds]=useState(()=>{try{return readPendingGelato(localStorage.getItem("studio.pendingPrice"))}catch{return []}})
 const pending=pendingIds[0]||""
 const [priceNote,setPriceNote]=useState(""),[pricing,setPricing]=useState(false),[progress,setProgress]=useState(null),[retryPending,setRetryPending]=useState(0)
 const pricingRunning=useRef(false),busyRef=useRef(false),pendingRef=useRef(pendingIds)
 const [pendingNotes,setPendingNotes]=useState({})
 busyRef.current=busy
 pendingRef.current=pendingIds
 function track(id,remove=false){setPendingIds(prev=>{const next=remove?prev.filter(v=>v!==id):[...new Set([...prev,id])];try{if(next.length)localStorage.setItem("studio.pendingPrice",JSON.stringify(next));else localStorage.removeItem("studio.pendingPrice")}catch{}return next})}
 async function runAutomatic(id){
  if(pricingRunning.current)throw Error('Hay otra consulta en curso. Reintenta más tarde.')
  pricingRunning.current=true;setPricing(true);setPriceNote("Consultando las fichas y tarifas de Gelato.");setProgress(null)
  try{
   let data=await fetchShop({editor:true,request})
   const pair=pairsRef.current[id]||(data.cards[id]?.pairPrintId?{printId:data.cards[id].pairPrintId}:null);if(pair){const cards=pairedCards(data,id,pair.printId);if(cards!==data.cards){const saved=await request({action:'shopSave',cards,revision:data.revision});data={...data,...saved}}}
   const result=await publishPendingGelato({data,id,request,onProgress:setProgress,onSpain:r=>setPriceNote(r.applied?`${r.applied} precios de España publicados. Consultando el resto de países…`:'España: no hay precios nuevos verificados. Consultando el resto de países…')})
   const message=result.title+" · "+result.applied+" precios publicados · "+result.unverified+" tarifas no verificadas (sin cambios)"+(result.failed?" · "+result.failed+" consultas fallidas":"")
   if(pair&&result.complete){const fresh=await fetch('/api/studio',{cache:'no-store'}).then(r=>r.json());if(fresh.cards?.[id]?.pairPrintId){const c={...fresh.cards[id]};delete c.pairPrintId;await request({action:'shopSave',cards:{...fresh.cards,[id]:c},revision:fresh.revision})}}
   setPriceNote(message+(result.unverified?". Revisa los casos pendientes en Editar tienda.":"."))
   return result
  }catch(e){setPriceNote("No se pudieron publicar los precios: "+e.message);throw e}
  finally{pricingRunning.current=false;setPricing(false);setProgress(null)}
 }
 useEffect(()=>{let active=true;fetch('/api/studio',{cache:'no-store'}).then(r=>r.json()).then(data=>{if(active)for(const [id,c] of Object.entries(data.cards||{}))if(c.pairPrintId){rememberPair(id,c.pairPrintId);track(id)}}).catch(()=>{});return()=>{active=false}},[])
 useEffect(()=>{
  if(!pending||editing)return
  let active=true,inFlight=false
  const attempts=new Map()
  async function tick(){
   if(!active||busyRef.current||pricingRunning.current||inFlight)return
   inFlight=true
   try{
    await checkPendingGelato({ids:pendingRef.current,attempts,request,price:runAutomatic,canContinue:()=>active&&!busyRef.current&&!pricingRunning.current,onOutcome:(id,outcome)=>{
     if(!active)return
     const r=outcome.result
     const message=r?`${r.title}: ${r.applied} precios nuevos. ${r.sale&&r.priced?'La venta está activa para las variantes con precio.':r.priced?'Venta pausada. Para vender, marca Permitir comprar en Editar tienda y pulsa Publicar cambios.':'Todavía no hay tarifas verificadas.'}${r.failed?' Quedan consultas fallidas.':''}`:outcome.message
     setPendingNotes(prev=>({...prev,[id]:message}));notify(message)
     if(r?.complete){track(id,true);if(pairsRef.current[id])rememberPair(id,null)}
    }})
   }finally{inFlight=false}
  }
  const timer=setInterval(tick,15000);tick()
  return ()=>{active=false;clearInterval(timer)}
 },[!!pending,request,editing,retryPending])
 const [provider,selectProvider]=useState("Gelato"),[shop,selectShop]=useState(""),[model,selectModel]=useState("")
 const [shops,setShops]=useState([]),[models,setModels]=useState([])
 const [supplierBusy,setSupplierBusy]=useState(false),[supplierNote,setSupplierNote]=useState(""),[modelCheck,setModelCheck]=useState(null),[printPositions,setPrintPositions]=useState([])
 const external=provider!=="Gelato"
 const kind=paper?((format==="Custom"?custom.height>custom.width:vertical)?"portrait":"landscape"):format==="Custom"?"custom":format
 const combo=both&&paper&&!external;const selections=combo?[gelatoSelection,frameSelection]:[gelatoSelection];const requirements=publishRequirements({provider,shop,model,modelCheck,printPositions,gelatoSelection,ready,hasOriginal:!!original.current,sourceLong,productName,format,paper,pending})
 const fullBleed=paper&&layoutMode==='full'
 const availableParents=designCatalog?designParents(designCatalog.items,designCatalog.cards):[]
 if(fullBleed&&(!fullBleedOf||fullBleedOf!=='new'&&!availableParents.some(p=>p.id===fullBleedOf)))requirements.push('Elige la ficha Field Notes a la que añadir esta fotografía completa, o crea una ficha independiente.')
 if(fullBleed&&!external&&gelatoSelection?.finish==='Other')requirements.push('Elige una plantilla de lámina o marco para la fotografía completa.')
 if(combo&&(!frameSelection?.valid||frameSelection.finish!=='Frame'||gelatoSelection?.finish!=='Print'))requirements.push('Elige una plantilla de lámina y otra de marco de la misma orientación.')
 if(!external&&requiresSmallDesign(selections)&&smallDesign&&smallDesign!=='main'&&smallDesign.vertical!==vertical)requirements.push('El diseño 5 × 7″ debe tener la misma orientación que el principal.')
 if(!external&&requiresSmallDesign(selections)&&!smallDesign)requirements.push('Prepara el diseño de 5 × 7″ o confirma que quieres reutilizar el principal.')
 if(mainDesign)requirements.push('Guarda la composición de 5 × 7″ y vuelve al diseño principal.')
 function metricsForArea(area){const d=compositionFor(composition(),smallDesign,area);return printMetrics(format,d.vertical,...sourcePixels,d.zoom,productionQuality,{...compositionMetrics(d),area,paper:area.finish!=='Other'})}
 const designMetadata=()=>fullBleed?{printDesign:'full',...(fullBleedOf&&fullBleedOf!=='new'?{fullBleedOf}:{})}:{}
 async function checkDesignTarget(){
  if(!fullBleed||fullBleedOf==='new')return
  const latest=await fetchShop({editor:true,request})
  if(!designParents(latest.items,latest.cards).some(p=>p.id===fullBleedOf))throw Error('La ficha seleccionada ya no está disponible o ya tiene una versión Full bleed. Actualiza la lista antes de publicar.')
 }
 async function verifyModel(nextProvider,nextShop,nextModel,previousPositions=[]){
  setModelCheck(null);setPrintPositions([])
  if(nextProvider!=="Printify"||!nextShop||!nextModel)return
  setSupplierNote("Comprobando las variantes y el área de impresión del modelo…")
  try{
   const r=await request({action:"supplierList",provider:nextProvider,shop:nextShop,model:nextModel,measurements:true})
   if(r.error||!r.model?.ok||!Array.isArray(r.model.positions)||!r.model.positions.length)throw Error(r.error||"Printify no confirmó la plantilla.")
   const checked={...r.model,shop:nextShop,model:nextModel,ok:true}
   setModelCheck(checked);setPrintPositions(validPrintPositions(checked,previousPositions)?previousPositions:r.model.defaultPositions)
   setSupplierNote("Conexión correcta · "+r.model.variants+" variantes activas · "+r.model.positions.length+" zonas de impresión.")
  }catch(e){setModelCheck({shop:nextShop,model:nextModel,ok:false,message:e.message});setSupplierNote("No se puede utilizar este modelo: "+e.message)}
 }
 async function connect(nextProvider,nextShop="",previousModel=""){
  selectProvider(nextProvider);setPreviewArea(null);setGelatoSelection(null);setModelCheck(null);setPrintPositions([]);notify("")
  if(nextProvider==="Gelato"){selectShop("");selectModel("");setShops([]);setModels([]);setSupplierNote("");return}
  setSupplierBusy(true);setSupplierNote("Conectando con "+nextProvider+"…")
  try{
   const r=await loadSupplierSelection(request,nextProvider,nextShop,previousModel)
   setShops(r.shops);selectShop(r.shop);setModels(r.models);selectModel(r.model)
   setSupplierNote(r.error||(!r.shop&&nextProvider==="Printify"?(r.shops.length?"Conectado. Elige la tienda.":"No hay tiendas de Printify disponibles."):r.models.length?"Conectado · "+r.models.length+" productos base. Elige el que quieras copiar.":"La tienda no tiene productos base. Crea y guarda uno en Printify, y vuelve a actualizar sus productos."))
   if(r.model)await verifyModel(nextProvider,r.shop,r.model,r.shop===shop&&r.model===model?printPositions:[])
  }catch(e){setSupplierNote("No se pudo actualizar: "+e.message)}
  finally{setSupplierBusy(false)}
 }
 async function chooseModel(nextModel){
  selectModel(nextModel);setModelCheck(null);setPrintPositions([]);setSupplierNote("")
  if(!nextModel)return
  setSupplierBusy(true)
  try{await verifyModel(provider,shop,nextModel)}finally{setSupplierBusy(false)}
 }
 async function addPrintifyProduct(product,options={}){
  const imported=await request({action:"printifyImport",shop,model:product})
  const snapshot=imported.product,id=printifyCardId(snapshot.shop,snapshot.product)
  let source
  if(options.preview){const result=await request({action:"shopPhoto",...shopImagePayload(options.preview)});source=result.source}
  const response=await fetch("/api/studio",{cache:"no-store"})
  if(!response.ok)throw Error("No se pudieron consultar las fichas de Shop.")
  const {cards,revision}=await response.json()
  cards[id]=importPrintifyCard(snapshot,cards[id],{title:options.title,description:options.description,source})
  if(options.design?.printDesign==='full'){
   cards[id]={...cards[id],...options.design,shopType:options.shopType||'prints'}
   const error=designLinkError(cards);if(error)throw Error(error)
  }
  const saved=await request({action:"shopSave",cards,revision})
  try{
   notify("Producto en Shop. Calculando precios en los países disponibles.")
   const rates=await consultPrintify(id,request),result=applyPrintifyQuotes(cards[id],snapshot.variants,rates)
   if(result.applied){cards[id]=result.card;await request({action:"shopSave",cards,revision:saved.revision})}
   return {card:cards[id],pricing:result.applied+" precios nuevos; "+result.unverified+" tarifas no disponibles."}
  }catch(e){return {card:cards[id],pricing:"No se pudieron calcular los precios. Reintenta en Editar tienda."}}
 }
 async function importExistingPrintify(){
  if(!shop||!model||busy||supplierBusy||pricing)return
  const label=models.find(m=>String(m.id)===model)?.name||"producto seleccionado"
  if(!confirm("¿Añadir o actualizar "+label+" en el Shop de tu portfolio? Si es nuevo aparecerá como vista previa sin venta activa; no se publicará en KYSSD ni se hará un pedido."))return
  B(true);notify("Importando el producto y sus mockups de Printify…")
  try{const {card:c,pricing}=await addPrintifyProduct(model);notify(c.title+" en Shop. "+pricing+" "+(c.sale?"Conserva su estado de venta.":"Revisa y activa la compra en Editar tienda."))}
  catch(e){notify("No se pudo importar: "+e.message)}finally{B(false)}
 }
 async function publish(){
  if(combo)return publishPair()
  if(busy||pricing||supplierBusy)return
  if(requirements.length){notify(requirements.join(" "));return}
  if(!original.current||sourceLong<2400){notify("Carga el JPG original desde Galería · originales y descargas o desde tu dispositivo antes de publicar.");return}
  const label=(printDesignTitle(designMetadata(),productName.trim())+" · "+(external?(format==="Case"?"iPhone Case":presetTitle(format,custom)):gelatoSelection.finish==="Frame"?"Frame":gelatoSelection.finish==="Print"?"Print":format==="Case"?"Case":presetTitle(format,custom))).slice(0,120)
  if(!confirm(external?"¿Crear un borrador de "+label+" en "+(shops.find(s=>String(s.id)===shop)?.name||provider)+" usando el modelo seleccionado"+(provider==="Printify"?" · Impresión: "+printPositions.map(printPositionLabel).join(", "):"")+"? No se publicará en el canal de venta. Revisa el encuadre y los precios en el proveedor.":"¿Enviar el diseño terminado a Gelato y mostrar "+label+" en Shop? Se generarán archivos para "+gelatoSelection.variants.length+" variantes seleccionadas. La foto original y el proyecto quedan en tu dispositivo."))return
  B(true)
  try{
   await checkDesignTarget()
   notify("Preparando el archivo de impresión…")
   const preview=displayCopy(external?null:gelatoSelection.variants[0])
   let photoPreview
   if(!external&&['Print','Frame'].includes(gelatoSelection.finish)){
    const {out,metrics:{w,h,bleed,a,b,W,H}}=render.current(format,gelatoSelection.variants[0],true)
    const k=1100/(Math.max(w,h)+2*bleed),crop=document.createElement('canvas')
    crop.width=Math.max(1,Math.floor(W*k));crop.height=Math.max(1,Math.floor(H*k))
    crop.getContext('2d').drawImage(out,-Math.ceil((a+bleed)*k),-Math.ceil((b+bleed)*k))
    photoPreview=crop.toDataURL('image/jpeg',.9)
   }
   async function uploadArtwork(area=null){
    const {out,metrics}=render.current(format,area,false,productionQuality)
    if(out.width*out.height>120000000){out.width=1;throw Error("El área requiere demasiados píxeles. Selecciona 300 ppp o exporta en el ordenador.")}
    const raw=await new Promise(r=>out.toBlob(r,"image/png"));out.width=1
    if(!raw)throw Error("Falta memoria para exportar.")
    const file=await pngWithDensity(raw,metrics.factor)
    const data=await request({action:"upload",provider,kind,title:label,size:file.size,sha256:await fileFingerprint(file)})
    await uploadPrivate(data,file,"image/png");return data.pathname
   }
   let result
   if(external){
    const pathname=await uploadArtwork()
    notify("Creando el producto en "+provider+".")
    result=await request({action:"publish",kind,title:label,pathname,provider,model,shop,positions:printPositions})
   }else{
    const files=[],paths=new Map()
    for(const v of gelatoSelection.variants){
     const key=areaKey(v)
     if(!paths.has(key)){notify("Preparando archivo "+(paths.size+1)+" · "+v.width+" × "+v.height+" mm.");paths.set(key,await uploadArtwork(v))}
     files.push({id:v.id,width:v.width,height:v.height,pathname:paths.get(key)})
    }
    notify("Creando en Gelato "+files.length+" variantes reales.")
    result=await request({action:"publish",kind,title:label,provider,templateId:gelatoSelection.id,files})
   }
   if(external){
    if(provider==="Printify"){
     notify("Borrador creado en Printify. Añadiéndolo a Shop…")
     try{const imported=await addPrintifyProduct(String(result.id),{title:productName.trim(),description:place,preview,design:designMetadata(),shopType:/frame|marco/i.test(models.find(m=>String(m.id)===model)?.name||'')?'framed':'prints'});notify("Creado en Printify y añadido a Shop. "+imported.pricing+" Revisa antes de activar la venta.")}
     catch(e){notify("Borrador creado en Printify, pero no se pudo añadir a Shop: "+e.message+". Actualiza los productos, elige el nuevo borrador y usa Importar a Shop.")}
    }else notify("Borrador creado en "+provider+" · "+result.id+". Comprueba las vistas y precios en el proveedor.")
    return
   }
   track(result.id)
   try{
    const {source}=await request({action:"shopPhoto",...shopImagePayload(preview)})
    const response=await fetch("/api/studio",{cache:"no-store"})
    if(!response.ok)throw Error()
    const {cards,revision}=await response.json()
    if(!cards[result.id]){
     const view=(kind,src)=>({kind,src,label:kind,models:{}})
     const print=result.finish==="Print",frame=result.finish==="Frame";const views=print?[view("Print",source)]:[view("Mockup","gelato:0"),view("Detail",source)]
     if(photoPreview&&(print||frame)){
      try{
       const photo=await request({action:"shopPhoto",...shopImagePayload(photoPreview)})
       if(photo.source){
        if(frame)views.splice(0,views.length,view("Mockup",source))
        views.push(view("Photograph",photo.source))
       }
      }catch{ /* Keep the saved public design if the extra photo upload fails. */ }
     }
     cards[result.id]={title:productName.trim(),description:[place,frame?"Print + frame":print?"Print only":""].filter(Boolean).join(" · "),hidden:false,disabled:[],views,...(print?{frameMode:"linked"}:{}),...designMetadata()}
     if(fullBleed&&frame){cards[result.id]={...cards[result.id],nativeFrame:true,frameMode:'linked',views:[view('Frame',source),...views.filter(v=>v.kind==='Photograph')]}}
     if(designLinkError(cards))throw Error(designLinkError(cards))
     await request({action:"shopSave",cards,revision})
    }
    notify("Diseño enviado. Vista web reducida guardada.")
   }catch{notify("Gelato recibió el diseño. Revisa la vista reducida desde Editar tienda.")}
  }catch(e){notify(e.message||"Revisa Gelato antes de reintentar.")}
  finally{B(false)}
 }
 async function publishPair(){
  if(busy||pricing||supplierBusy||requirements.length)return
  if(!confirm('Crear dos productos en Gelato y una única ficha en Shop, con lámina y marco?'))return
  B(true);let created=[]
  try{
   await checkDesignTarget()
   const prepared=[]
   // Prepare both before creating either supplier product.
   for(const selection of selections){
    const label=(printDesignTitle(designMetadata(),productName.trim())+' · '+selection.finish).slice(0,120),files=[],paths=new Map()
    const representative=selection.variants.find(v=>/\bA4\b|21x29[.,]7/i.test(v.title))||selection.variants[0]
    const preview=displayCopy(representative)
    const source=(await request({action:'shopPhoto',...shopImagePayload(preview)})).source
    const {out,metrics:{w,h,bleed,a,b,W,H}}=render.current(format,representative,true)
    const k=1100/(Math.max(w,h)+2*bleed),crop=document.createElement('canvas');crop.width=Math.max(1,Math.floor(W*k));crop.height=Math.max(1,Math.floor(H*k));crop.getContext('2d').drawImage(out,-Math.ceil((a+bleed)*k),-Math.ceil((b+bleed)*k));out.width=1
    const photograph=(await request({action:'shopPhoto',...shopImagePayload(crop.toDataURL('image/jpeg',.9))})).source
    // Each distinct size gets its own true layout, including the small composition.
    for(const v of selection.variants){
     const key=areaKey(v)
     if(!paths.has(key)){
      notify('Preparando '+selection.finish+' · '+v.title)
      const {out,metrics}=render.current(format,v,false,productionQuality);const raw=await new Promise(r=>out.toBlob(r,'image/png'));out.width=1
      if(!raw)throw Error('No hay memoria para preparar todos los archivos.')
      const file=await pngWithDensity(raw,metrics.factor),upload=await request({action:'upload',provider,kind,title:label,size:file.size,sha256:await fileFingerprint(file)})
      await uploadPrivate(upload,file,'image/png');paths.set(key,upload.pathname)
     }
     files.push({id:v.id,width:v.width,height:v.height,pathname:paths.get(key)})
    }
    const view=(kind,src)=>({kind,src,label:kind,models:{}})
    prepared.push({selection,label,files,card:{title:productName.trim(),description:place,hidden:true,disabled:[],views:[view(selection.finish,source),view('Photograph',photograph)],...(selection.finish==='Frame'?designMetadata():{})}})
   }
   for(const p of prepared){
    notify('Creando '+p.selection.finish+' en Gelato.')
    const result=await request({action:'publish',kind,title:p.label,provider,templateId:p.selection.id,files:p.files})
    created.push({id:result.id,finish:p.selection.finish,card:p.card})
    const response=await fetch('/api/studio',{cache:'no-store'});if(!response.ok)throw Error('No se pudieron leer las fichas guardadas.')
    const {cards,revision}=await response.json()
    const card=p.selection.finish==='Frame'?{...p.card,pairPrintId:created.find(x=>x.finish==='Print').id}:p.card
    await request({action:'shopSave',cards:{...cards,[result.id]:card},revision})
   }
   const frameId=created.find(p=>p.finish==='Frame').id,printId=created.find(p=>p.finish==='Print').id
   rememberPair(frameId,printId);track(frameId);notify('Dos acabados enviados. Se unirán automáticamente cuando Gelato confirme ambos; después se calcularán los precios.')
  }catch(e){notify((created.length?'Se han creado '+created.length+' producto(s), conservados ocultos si se guardó su ficha. Revisa Gelato antes de repetir para no duplicarlos. ':'')+(e.message||'No se pudo completar la publicación.'))}
  finally{B(false)}
 }
 async function save(targetFormat=format,area=null){
  B(true)
  try{const {out,metrics}=render.current(typeof targetFormat==="string"?targetFormat:format,area);const blob=await new Promise(r=>out.toBlob(r,"image/png"));out.width=1;download(await pngWithDensity(blob,metrics.factor),".png",typeof targetFormat==="string"?targetFormat:format)}
  catch{info("No se pudo exportar. Prueba con 300 ppp o en ordenador.")}finally{B(false)}
 }
 function displayCopy(area=null){
  if(area){const {out}=render.current(format,area,true);return shopImageData(out)}
  const target=document.createElement("canvas")
  target.width=canvas.current.width;target.height=canvas.current.height
  const ctx=target.getContext("2d")
  ctx.drawImage(canvas.current,0,0)
  return shopImageData(target)
 }
 const [page,setPage]=useState("design")
 async function refreshDesignCatalog(){
  setDesignCatalogError('')
  try{const latest=await fetchShop({editor:true,request});setDesignCatalog(latest)}catch(e){setDesignCatalogError(e.message||'No se pudo consultar la tienda.')}
 }
 useEffect(()=>{if(page==='publish'&&fullBleed)refreshDesignCatalog()},[page,fullBleed,external,request])
 const manage=["gallery","originals","orders"].includes(page)
 const tasksRef=useRef(null)
 function go(next){
  if(next==="shop"){edit(true);return}
  setPage(next)
  requestAnimationFrame(()=>{
   const first=tasksRef.current?.closest("main")?.querySelector(".fnManageBlock:not([hidden]) > details")
   if(first)first.open=true
   tasksRef.current?.scrollIntoView({block:"start"})
  })
 }
 return <><div hidden={editing}><main className={"fnStudio"+(manage?" fnManage":"")}>
 <header className="studioHeader"><div><small>ALAN NAVARRO / ESTUDIO</small><h1>Field <i>Notes</i></h1></div><a href="/">Ver portfolio ↗</a><button type="button" disabled={busy||pricing} onClick={()=>location.reload()}>Cerrar sesión</button></header>
 <div ref={tasksRef} style={{gridColumn:"1/-1"}}><TaskNav page={page} go={go} pricing={pricing} pending={pendingIds.length}/></div>
 <section hidden={manage} className="studioPreview"><div><strong>Vista previa</strong><small>{previewArea?previewArea.width+" × "+previewArea.height+" mm · Gelato":presetTitle(format,custom)} · {vertical&&paper?"Vertical":" "}{productName||"Sin nombre"}</small></div><canvas ref={canvas} className={!(previewArea?previewArea.finish!=="Other":paper)?"transparentDesign":undefined}/><small className="studioResolution">{msg}</small></section>
 <section className="studioWorkspace"><TaskGuide {...{page,go,provider,ready,pricing}}/><div hidden={!manage} className="studioPanel"><h2>{{gallery:"Galería",originals:"Originales y descargas",orders:"Pedidos"}[page]}</h2>
 <div className="fnManageBlock" hidden={page!=="gallery"}> <GalleryEditor request={request} gallery={gallery} onLoadOriginal={loadOriginal}/></div>
 <div className="fnManageBlock" hidden={page!=="originals"}> <Originals request={request} gallery={gallery} onLoadOriginal={loadOriginal}/></div>
 <div className="fnManageBlock" hidden={page!=="orders"}> <OrderTracking request={request}/></div>
 <div className="fnManageBlock" hidden={page!=="orders"}> <FrameOrders request={request}/></div>
 <button disabled={pricing} onClick={()=>edit(true)}>Editar tienda · productos, fotos y modelos →</button>
 </div>
 <div hidden={page!=="design"} className="studioPanel"><h2>Crear un diseño</h2>
 <div className="studioActions"><button onClick={fresh}>+ Nuevo diseño</button><button onClick={()=>projectInput.current.click()}>Abrir proyecto</button></div>
 {paper&&!mainDesign&&<div className="studioPublishChecklist"><h3>Estilo de impresión</h3><div className="studioActions"><button type="button" aria-pressed={!fullBleed} disabled={busy} onClick={()=>{if(layoutMode==='full'){setLayoutMode('default');setShowFooter(true)}setFullBleedOf('');setPreviewArea(null)}}>Field Notes</button><button type="button" aria-pressed={fullBleed} disabled={busy} onClick={()=>{setLayoutMode('full');setPreviewArea(null)}}>Full bleed · Foto completa</button></div><small>{fullBleed?'Sin márgenes ni texto. La fotografía cubre todo el papel; ajusta el encuadre para cada proporción.':'Composición editorial con márgenes y texto opcional.'}</small></div>}
 <input hidden ref={projectInput} type="file" accept=".fieldnotes" onChange={e=>{if(e.target.files[0])openProject(e.target.files[0]);e.target.value=""}}/>
 <h3>Foto y composición</h3>{(paper||mainDesign)&&<div className='fnGuide'><strong>{mainDesign?'Editando 5 × 7″ · 13 × 18 cm':'Composiciones de impresión'}</strong>{mainDesign?<><small>Ajusta encuadre, márgenes y texto. El diseño principal se conserva.</small><button onClick={()=>finishSmall(true)}>Guardar 5 × 7″ y volver al principal</button><button onClick={()=>finishSmall(false)}>Cancelar edición</button></>:<><small>El diseño principal se usa para A4, A3 y A2. Prepara un encuadre independiente para 5 × 7″.</small><button disabled={!original.current||busy} onClick={editSmall}>{smallDesign&&smallDesign!=='main'?'Editar composición 5 × 7″':'Preparar composición 5 × 7″'}</button><button disabled={!original.current||busy} onClick={()=>smallInput.current.click()}>Importar proyecto 5 × 7″ (.fieldnotes)</button><input hidden ref={smallInput} type='file' accept='.fieldnotes' onChange={e=>{if(e.target.files[0])importSmall(e.target.files[0]);e.target.value=''}}/><small>{smallDesign==='main'?'Reutilización del principal confirmada':smallDesign?'Composición pequeña guardada':'Composición pequeña pendiente'}</small><button disabled={busy} onClick={()=>setSmallDesign('main')}>Usar el principal también en 5 × 7″</button></>}</div>}<label>Plantilla de diseño<select value={presetId?"preset:"+presetId:String(id)} onChange={e=>{const v=e.target.value;if(v.startsWith("preset:"))applyDesignPreset(v.slice(7));else if(v==="-1"){pick(-1);setPresetId("");resetLayout()}else choose(+v)}}><option value="-1">Nuevo diseño sin plantilla</option>{designs.map(([t,,,f],i)=><option key={i} value={i}>{t} · {f}</option>)}{presets.map(p=><option key={p.id} value={"preset:"+p.id}>{p.name} · {presetTitle(p.format,p.custom)}</option>)}</select></label>
 <small>La plantilla de diseño guarda composición y medidas; la plantilla del proveedor define los productos y variantes que se fabrican.</small>
 <label>Foto original · {fileLabel}<input ref={fileInput} type="file" accept="image/*" onChange={e=>{if(e.target.files[0])loadFile(e.target.files[0]);e.target.value=""}}/></label>
 <label>Medidas del diseño<select disabled={!!mainDesign} value={format} onChange={e=>newFormat(e.target.value)}>{Object.keys(sizes).map(f=><option key={f}>{f}</option>)}<option value="Custom">Medidas personalizadas (mm)</option></select></label>
 {format==="Custom"?<><label>Tipo de diseño<select value={custom.paper?"paper":"object"} onChange={e=>{setCustom(c=>({...c,paper:e.target.value==="paper"}));setPreviewArea(null)}}><option value="paper">Lámina / marco</option><option value="object">Área de impresión (taza, camiseta, etc.)</option></select></label><div className="studioActions">{[["width","Ancho (mm)"],["height","Alto (mm)"]].map(([k,label])=><label key={k}>{label}<input type="number" min="10" max="1500" step=".1" key={k+custom[k]} defaultValue={custom[k]} onBlur={e=>{const value=Number(e.target.value);if(value>=10&&value<=1500)setCustom(c=>({...c,[k]:value}));else e.target.value=custom[k];setPreviewArea(null)}}/></label>)}</div></>:paper&&<select aria-label="Orientación" value={+vertical} onChange={e=>{rotate(!!+e.target.value);setPreviewArea(null)}}><option value="0">Horizontal</option><option value="1">Vertical</option></select>}
 {previewArea&&<button type="button" onClick={()=>setPreviewArea(null)}>Volver a la vista del diseño (sin medidas del proveedor)</button>}
 <details><summary>Márgenes de la composición</summary><label>Distribución<select value={layoutMode} onChange={e=>setLayoutMode(e.target.value)}><option value="default">Márgenes originales</option><option value="custom">Márgenes personalizados</option>{paper&&<option value="full">Sin márgenes · Full bleed</option>}</select></label>{layoutMode==="custom"&&[[marginSide,setMarginSide,"Laterales"],[marginTop,setMarginTop,"Superior"],[marginBottom,setMarginBottom,"Inferior"]].map(([v,setter,label])=><label key={label}>{label} · {v}%<input type="range" min="0" max="35" step=".5" value={v} onChange={e=>setter(+e.target.value)}/></label>)}<small>Son los espacios del diseño, no la zona de corte de la imprenta. Deja espacio inferior si utilizas el texto.</small></details>
 <label>Nombre del producto (solo en la tienda)<input value={productName} maxLength={100} onChange={e=>setProductName(e.target.value)} placeholder="Ej. Butterfly I — Tote"/><small>Este nombre no aparece impreso.</small></label>
 {format!=="Case"&&!fullBleed&&<div className="studioFooterControls"><label className="printPositionChoice"><input type="checkbox" checked={showFooter} onChange={e=>setShowFooter(e.target.checked)}/><span>Mostrar texto en la parte inferior</span></label>
 <small>Desmarca para dejar la parte inferior completamente libre de título, lugar, año y firma. El tamaño y encuadre de la foto no cambian.</small>
 <label>Título impreso (opcional)<input value={title} onChange={e=>name(e.target.value)} placeholder="Sin título impreso" disabled={!showFooter}/></label>
 <label>Lugar<input value={place} onChange={e=>loc(e.target.value)}/></label>
 <label>Año<input value={year} onChange={e=>date(e.target.value)} disabled={!showFooter}/></label></div>}
 {[[x,X,"Horizontal"],[y,Y,"Vertical"],[zoom,Z,"Zoom"]].map(([v,s,t],i)=><label key={t}>{t}<input type="range" min={i===2?100:0} max={i===2?250:100} value={v} onChange={e=>s(+e.target.value)}/></label>)}
 {[[light,L,"Luz"],[contrast,C,"Contraste"],[sat,S,"Saturación"]].map(([v,s,t])=><label key={t}>{t} · {v}%<input type="range" min="0" max="200" value={v} onChange={e=>s(+e.target.value)}/></label>)}
 <button onClick={reset}>Restablecer encuadre y color</button>
 {format!=="Case"&&<><h3>Tipografía</h3>
 <label>Fuente del título impreso<select value={face} onChange={e=>setFace(e.target.value)}>{fonts.map(f=><option key={f}>{f}</option>)}</select></label>
 <label>Fuente del lugar, año y firma<select value={caption} onChange={e=>setCaption(e.target.value)}>{fonts.map(f=><option key={f}>{f}</option>)}</select></label>
 <label>Estilo del título<select value={+caps} onChange={e=>setCaps(!!+e.target.value)}><option value="0">Tal como lo escribo</option><option value="1">MAYÚSCULAS</option></select></label>
 <label>Tamaño del título · {typeSize}%<input type="range" min="60" max="140" value={typeSize} onChange={e=>setTypeSize(+e.target.value)}/></label>
 </>}
 <details><summary>Guardar esta composición como plantilla reutilizable</summary><label>Nombre de la plantilla<input value={presetName} maxLength={70} onChange={e=>setPresetName(e.target.value)} placeholder="Ej. Lámina 30 × 40 / tote / taza"/></label><button type="button" onClick={savePreset}>Guardar plantilla de diseño</button><small>La foto no se guarda en la plantilla. Para conservarla, guarda también el proyecto editable. Estas plantillas se guardan en este navegador.</small>{presetId&&<button type="button" onClick={()=>{if(confirm("¿Eliminar esta plantilla del navegador? Tus proyectos no cambian.")){const next=presets.filter(p=>p.id!==presetId);if(savePresets(next)){setPresets(next);setPresetId("")}}}}>Eliminar plantilla seleccionada</button>}</details>
 <div className="fnNext"><button onClick={()=>go("export")}>Guardar y exportar →</button><button onClick={()=>go("publish")}>Fabricar y publicar →</button></div></div><div hidden={page!=="export"} className="studioPanel"> <h2>Guardar y exportar</h2><label>Resolución<select value={quality} onChange={e=>Q(e.target.value)}><option value="300">Impresión · 300 ppp</option><option value="native">Máxima · conservar los píxeles del recorte</option></select></label>
 <small>{paper?"Sangrado: 4 mm extra por cada borde para que la imprenta pueda recortar sin dejar líneas blancas. No cambia el tamaño final.":format==="Case"?"Comprueba el hueco de la cámara en Gelato.":"Fondo transparente para algodón natural."}</small>
 <button disabled={!ready} onClick={project}>Guardar proyecto editable (.fieldnotes)</button><small>Guarda el diseño, todos sus ajustes y la imagen cargada en un archivo para volver a editarlo con Abrir proyecto. No publica ni cobra nada.</small><button disabled={!ready||busy} onClick={save}>{busy?"Exportando…":"Descargar PNG sin pérdida"}</button>
 {paper&&ready&&sourcePixels&&<div className="studioPrintSizes"><h4>Calidad por tamaño de impresión</h4><small>Los ppp reales dependen del original y del zoom, aunque el PNG se exporte a 300 ppp o más. Descarga el archivo correspondiente a cada tamaño, en vez de ampliar el PNG de A4.</small>
 <table><thead><tr><th>Tamaño</th><th>PPP reales</th><th>Archivo</th></tr></thead><tbody>{[...new Set(["13 × 18 cm","A4","A3","A2",format])].filter(f=>isPaperFormat(f,custom)).map(f=>{const d=compositionFor(composition(),mainDesign?null:smallDesign,f==='13 × 18 cm'?{finish:'Print',title:'13x18 cm'}:null),m=printMetrics(f,d.vertical,...sourcePixels,d.zoom,d.quality,compositionMetrics(d)),dpi=Math.floor(m.effectiveDpi+1e-8);return <tr key={f}><th>{f}</th><td><strong className={dpi<150?"printDpiLow":dpi<250?"printDpiMedium":"printDpiGood"}>{dpi}</strong><small>{dpi<150?"Baja":dpi<250?"Aceptable":"Alta"}</small></td><td><button disabled={busy} onClick={()=>save(f)}>PNG · {f}</button><small>{m.width} × {m.height} px</small></td></tr>})}</tbody></table><small>Comprueba el encuadre y el sangrado en el editor de tu proveedor antes de publicar.</small></div>}
 {previewArea&&ready&&<button disabled={busy} onClick={()=>save(format,previewArea)}>Descargar PNG del área exacta de Gelato</button>}
 <small>Al publicar con Gelato se envía un PNG privado renderizado desde el original y una copia de hasta 1100 px a Shop. Las galerías no cambian.</small>
 <button disabled={!ready||busy||pricing} onClick={()=>{copy(displayCopy());edit(true)}}>Cambiar solo la imagen de una ficha existente</button>
 <small>Para cambiar la impresión de un producto existente, descarga el PNG y sustituye el diseño en Gelato. Revisa cada tamaño.</small>
 <div className="fnNext"><button onClick={()=>go("design")}>← Diseño</button><button onClick={()=>go("publish")}>Fabricar y publicar →</button></div> </div><div hidden={page!=="publish"} className="studioPanel"><h2>Fabricación y publicación</h2><label>Fabricar con<select value={provider} disabled={busy||supplierBusy} onChange={e=>connect(e.target.value)}><option>Gelato</option><option>Printify</option></select></label>
 {fullBleed&&<div className="studioPublishChecklist"><h3>Full bleed · Publicar en una ficha</h3><label>Fotografía completa de<select value={fullBleedOf} disabled={busy||pricing} onChange={e=>setFullBleedOf(e.target.value)}><option value="">Selecciona la ficha</option>{availableParents.map(p=><option key={p.id} value={p.id}>{designCatalog.cards[p.id].title}</option>)}<option value="new">Crear ficha independiente</option></select></label><small>La lámina y el marco se fabrican con esta imagen sin márgenes. Si eliges una ficha existente, Shop mostrará Field Notes y Full bleed en un solo producto.</small><button type="button" disabled={busy||pricing} onClick={refreshDesignCatalog}>Actualizar fichas</button>{designCatalogError&&<small role="status">{designCatalogError}</small>}</div>}
 {!external&&paper&&<div className='studioPublishChecklist'><h3>Acabados para Shop</h3><div className='studioActions'><button aria-pressed={!combo} disabled={busy||pricing||!combo} onClick={()=>{setBoth(false);setGelatoSelection(null);setPreviewArea(null)}}>Un acabado</button><button aria-pressed={combo} disabled={busy||pricing||combo} onClick={()=>{setBoth(true);setGelatoSelection(null);setPreviewArea(null)}}>Print + Print con marco</button></div><small>{combo?'Dos plantillas, una única ficha con opciones de tamaño y color.':'Selecciona la lámina o el marco.'}</small>{requiresSmallDesign(selections)&&!smallDesign&&<button onClick={()=>go('design')}>Preparar diseño 5 × 7″</button>}</div>}
 {!external&&<GelatoSetup key={combo?'print':'single'} scope={combo?'Print':undefined} metricsForArea={metricsForArea} request={request} active={page==='publish'} disabled={busy||pricing} defaultKind={kind} selection={gelatoSelection} onChange={setGelatoSelection} onArea={setPreviewArea} {...{sourcePixels,format,vertical,zoom,quality,metricsOptions}}/>}
 {combo&&<GelatoSetup key='frame' scope='Frame' metricsForArea={metricsForArea} request={request} active={page==='publish'} disabled={busy||pricing} defaultKind={kind} selection={frameSelection} onChange={setFrameSelection} onArea={setPreviewArea} {...{sourcePixels,format,vertical,zoom,quality,metricsOptions}}/>}
 {external&&<div className="supplierSetup">
 {provider==="Printify"&&<label>Tienda de Printify<select disabled={busy||supplierBusy} value={shop} onChange={e=>connect(provider,e.target.value)}><option value="">Selecciona tienda</option>{shops.map(s=><option key={s.id} value={String(s.id)}>{s.name}</option>)}</select></label>}
 <label>Producto base<select disabled={busy||supplierBusy||provider==="Printify"&&!shop||!models.length} value={model} onChange={e=>chooseModel(e.target.value)}><option value="">Selecciona modelo</option>{models.map(m=><option key={m.id} value={String(m.id)}>{m.name}</option>)}</select></label>
 {provider==="Printify"&&modelCheck?.ok&&<><details><summary>Variantes y medidas de impresión reales · {modelCheck.variants}</summary>{modelCheck.measurements?.length?<div className="gelatoVariants">{modelCheck.measurements.map(v=><div className="gelatoVariant" key={v.id}><strong>{v.title}</strong>{v.areas.length?v.areas.map(a=><small key={a.position+"-"+a.width+"-"+a.height}>{printPositionLabel(a.position)} · {a.width} × {a.height} px de área</small>):<small>Medidas no disponibles.</small>}</div>)}</div>:<p>Printify no confirmó las medidas en píxeles. Comprueba el área en el editor de Printify.</p>}<small>Se copian las variantes activas del producto base y se conserva la posición del diseño del modelo. Si sus áreas tienen distintas proporciones revisa el resultado en Printify; estos píxeles no equivalen a dimensiones físicas confirmadas.</small></details><fieldset className="printPositionSelect" disabled={busy||supplierBusy}><legend>¿Dónde quieres imprimir el diseño?</legend>
 {modelCheck.positions.map(p=><label key={p.id} className="printPositionChoice"><input type="checkbox" checked={printPositions.includes(p.id)} onChange={e=>setPrintPositions(prev=>e.target.checked?[...prev,p.id]:prev.filter(id=>id!==p.id))}/><span><strong>{printPositionLabel(p.id)}</strong>{p.variants!==modelCheck.variants&&<small> · {p.variants}/{modelCheck.variants} variantes</small>}</span></label>)}
 <small>Marca delante, detrás o ambas si están disponibles. Se usará el mismo diseño en las caras elegidas; las demás quedarán sin el diseño anterior. Si la zona tiene varias imágenes, se sustituirán por tu diseño centrado. Revisa el encuadre y el coste en Printify antes de publicar; imprimir dos caras puede cambiar el coste.</small>
 </fieldset></>}
 <small>Elige un producto del mismo formato que estás diseñando: funda, tote o lámina. Se copiarán sus variantes y precios en un borrador independiente. Al crearlo en Printify se añadirá a Shop con precios automáticos cuando haya tarifas, inicialmente sin venta activa. No se publicará en el canal conectado a esa tienda.</small>
 <button type="button" disabled={busy||supplierBusy} onClick={()=>connect(provider,shop,model)}>{supplierBusy?"Consultando Printify…":"Actualizar tiendas y productos"}</button>
 <p role="status" className="supplierStatus">{supplierNote}</p>
 {provider==="Printify"&&<div className="studioPublishChecklist"><h3>Producto ya creado en Printify</h3><p>Selecciona arriba la tote u otro producto que quieras mostrar en este portfolio, aunque no tengas cargado su diseño.</p><button disabled={busy||supplierBusy||pricing||!shop||!model} onClick={importExistingPrintify}>Añadir o actualizar en Shop</button><small>Los productos importados por primera vez quedan visibles sin cobrar hasta que actives la venta. No se publica nada en la tienda externa.</small></div>}
 <a href="https://printify.com/app/" target="_blank" rel="noreferrer">Abrir Printify para crear o revisar un producto base ↗</a></div>}
 <div className="studioPublishChecklist"><h3>Antes de publicar</h3>
 <label>Resolución de fabricación<select value={productionQuality} disabled={busy} onChange={e=>setProductionQuality(e.target.value)}><option value="300">300 ppp · recomendado, menos espacio</option><option value="native">Máxima · conserva los píxeles del recorte</option></select></label>
 <small>Los PNG de fabricación se ajustan a las medidas reales. 300 ppp mantiene una alta calidad de impresión si el original tiene suficiente detalle. No cambia el JPG original ni la resolución de tus descargas y exportaciones.</small>
 {requirements.length?<ul>{requirements.map(message=><li key={message}>{message}</li>)}</ul>:<p className="supplierReady">Todo listo para crear el producto.</p>}
 {!external&&gelatoSelection?.variants?.length>0&&<div><strong>Precio de venta previsto · España (envío incluido)</strong>{selections.filter(Boolean).flatMap(sel=>sel.variants.map(v=>{const q=sel.quotes?.[v.id],price=q&&recommendedPrice(q,"ES",600,undefined,Object.values(sel.quotes||{}));return <p key={sel.id+v.id}>{sel.finish} · {v.title} · <strong>{price?(price/100).toFixed(2)+" €":"Sin tarifa verificada — no se podrá comprar todavía"}</strong></p>}))}<small>Los importes se vuelven a verificar con las variantes reales del producto creado. El precio se publica automáticamente cuando Gelato confirma la fabricación. No se inventan tarifas ni se habilitan compras sin precio.</small></div>}
 {!original.current&&<button type="button" disabled={busy||supplierBusy} onClick={()=>fileInput.current.click()}>Cargar JPG original</button>}
 </div>
 <button disabled={busy||pricing||supplierBusy||requirements.length>0} onClick={publish}>{busy?"Preparando producto…":external?"Crear borrador en "+provider:combo?"Publicar lámina + marco en una ficha":"Publicar en Gelato y Shop"}</button>
 <small>{external?"Se usa el producto base real de Printify, sus variantes y zonas. Revisa el encuadre en el proveedor.":"Se renderiza un PNG desde el original para cada área de impresión distinta de las variantes seleccionadas. Al activarse el producto, se calculan precios verificados para los 12 países. Los productos pendientes se procesan en cola; puedes crear otro."}</small>
 {(pending||pricing||priceNote)&&<div className="studioPublishChecklist">
 {progress&&<><progress max={progress.total} value={progress.step}/><small>{progress.step}/{progress.total} · {progress.title} · {progress.country}</small></>}
 {pending&&<><small>{pendingIds.length} producto(s) de Gelato pendientes de consultar. Las variantes con precios verificados se pueden vender aunque queden otros países pendientes.</small>{pendingIds.map(id=><small key={id}>{pendingNotes[id]||`Producto ${id.slice(0,8)} · pendiente de comprobar`}</small>)}<button disabled={busy||pricing} onClick={()=>{setPendingNotes({});setRetryPending(n=>n+1)}}>Reintentar precios pendientes</button><button disabled={busy||pricing} onClick={()=>{if(confirm("¿Dejar de comprobar el primer producto de la lista? No se elimina el producto. Puedes calcular sus precios más tarde."))track(pending,true)}}>Dejar pendiente para más tarde</button></>}
 <p role="status">{priceNote}</p></div>}
 <p role="status">{notice}</p><p><strong>Vinculación manual (opcional).</strong> En Editar tienda → Proveedores puedes sustituir un acabado por otro de Gelato o Printify.</p><a style={{color:"inherit"}} href="https://dashboard.gelato.com/stores/aa587d2f-1a07-43ad-98cd-bcd5e38bb787/products/list" target="_blank" rel="noreferrer">Ver productos en Gelato</a></div></section></main></div>{editing&&<StoreEditor gallery={gallery} webCopy={webCopy} request={request} close={()=>{copy(null);edit(false)}}/>}</>
}

function FrameOrders({request}){
 const [orders,setOrders]=useState([]),[busy,setBusy]=useState(false),[note,setNote]=useState("")
 async function run(order,file){
  if(order&&(!file||!confirm("¿Enviar el PNG y los datos de envío a Gelato para crear solo un borrador de "+order.title+" · "+order.size+" · "+order.frame+"?")))return
  setBusy(true);setNote("Consultando…")
  try{
   if(!order){
    const data=await request({action:"paidFrames"})
    setOrders(data.orders)
    setNote(data.orders.length?"Comprueba en Stripe que no haya reembolso. Selecciona el PNG listo para imprimir.":"No hay pedidos con marco de Gelato pendientes entre los ultimos 100 pagos completos. Si todavia nadie ha comprado, es normal.")
    return
   }
   const data=await request({action:"frameToken",size:file.size})
   const {pathname}=data
   await uploadPrivate(data,file,"image/png")
   await request({action:"frameDraft",id:order.id,line:order.line,pathname})
   setOrders(list=>list.filter(o=>o.ref!==order.ref))
   setNote("Borrador "+order.ref+" verificado. Revisa el encuadre y apruébalo en Gelato.")
  }catch(e){setNote(e.message||"Revisa el pedido en Gelato.")}
  finally{setBusy(false)}
 }
 return <details><summary>Pedidos pagados con marco</summary>
 <p>Este apartado sirve para preparar la impresion de pedidos con marco que un cliente ya haya pagado. No muestra productos de la tienda y no realiza cobros.</p>
 <button disabled={busy} onClick={()=>run()}>Buscar pedidos con marco pagados</button>
 <p role="status">{note}</p>
 {orders.map(o=><label key={o.ref}>{o.title} · {o.size} · {o.frame} · {o.country} · {o.quantity||1} ud. · {(o.amount/100).toFixed(2)} €<br/>{o.ref}<br/>Crear borrador con PNG
 <input disabled={busy} type="file" accept="image/png" onChange={e=>{run(o,e.target.files[0]);e.target.value=""}}/></label>)}
 </details>
}
