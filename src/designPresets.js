import {printSizes,isPaperFormat,validCustomFormat} from './printResolution.js'
const key='studio.designPresets.v2',gelatoKey='studio.gelatoTemplates.v1'
function read(key){try{const data=JSON.parse(localStorage.getItem(key));return Array.isArray(data)?data:[]}catch{return []}}
function write(key,items){try{localStorage.setItem(key,JSON.stringify(items));return true}catch{return false}}
export function validLayout(p){return !!p&&(p.format==='Custom'?validCustomFormat(p.custom):Object.hasOwn(printSizes,p.format))&&typeof p.vertical==='boolean'&&typeof p.showFooter==='boolean'&&['default','custom','full'].includes(p.layoutMode)&&[p.marginSide,p.marginTop,p.marginBottom].every(n=>Number.isFinite(n)&&n>=0&&n<=35)&&p.marginTop+p.marginBottom<95}
export const readPresets=()=>read(key).filter(p=>typeof p?.id==='string'&&typeof p.name==='string'&&validLayout(p)).slice(0,40)
export function savePresets(items){return write(key,items.slice(0,40))}
export const readGelatoTemplates=()=>read(gelatoKey).filter(p=>typeof p?.id==='string'&&typeof p.name==='string').slice(0,30)
export const saveGelatoTemplates=items=>write(gelatoKey,items.slice(0,30))
export function presetTitle(format,custom){return format==='Custom'?(isPaperFormat(format,custom)?'Lámina ':'Área de impresión ')+custom.width+' × '+custom.height+' mm':format}
