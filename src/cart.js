import {countries,validCountry,countryPrice} from './countries.js'
import {isLinkedPrint,basePrintHidden} from './linkedPrints.js'
export const cartKey='portfolio.bag.v1'
export const frames=['Black','White','Natural wood','Dark wood']
export const maxLines=8, maxQuantity=10
const validId=v=>typeof v==='string'&&/^[\w-]{1,100}$/.test(v)
export const lineKey=l=>JSON.stringify([l.productId,l.variantId,l.frame||''])
export function validLine(l){return !!(l&&validId(l.productId)&&validId(l.variantId)&&(l.frame===undefined||frames.includes(l.frame))&&Number.isInteger(l.quantity)&&l.quantity>=1&&l.quantity<=maxQuantity)}
export function validCart(lines){return Array.isArray(lines)&&lines.length>0&&lines.length<=maxLines&&lines.every(validLine)&&new Set(lines.map(lineKey)).size===lines.length}
export function readCart(){try{const c=JSON.parse(localStorage.getItem(cartKey));if(validCountry(c?.country)&&validCart(c.lines))return c}catch{}return {country:'ES',lines:[]}}
export function writeCart(c){try{localStorage.setItem(cartKey,JSON.stringify(c))}catch{}}
export function addLine(lines,line){
 const key=lineKey(line),old=lines.find(l=>lineKey(l)===key)
 if(!validLine(line))return lines
 if(old)return lines.map(l=>lineKey(l)===key?{...l,quantity:Math.min(maxQuantity,l.quantity+line.quantity)}:l)
 return lines.length<maxLines?[...lines,line]:lines
}
export function cartAmount(card,country,line,cards){
 if(!card?.sale||card.hidden||card.disabled?.includes(line.variantId)||line.frame&&card.hiddenFrames?.includes(line.frame))return undefined
 if(cards&&card.fullBleedOf&&cards[card.fullBleedOf]?.hidden)return undefined
 if(line.frame&&Array.isArray(card.views)&&!card.views.some(v=>v.kind==="Frame"))return undefined
 if(line.variantId==='manual-a5'&&!line.frame||card.printify&&line.frame)return undefined
 if(isLinkedPrint(line.variantId)&&(!card.printLinks?.[line.variantId]||line.frame))return undefined
 if(!isLinkedPrint(line.variantId)&&basePrintHidden(card,line.frame?'Frame':'Print',line.variantId))return undefined
 if(line.frame&&(!card.providers?.[line.variantId]||card.providers[line.variantId]==='Gelato')&&!card.frameRefs?.[line.variantId+'-'+line.frame])return undefined
 const n=countryPrice(card,country,line.variantId,line.frame)
 return Number.isSafeInteger(n)&&n>=100&&n<=100000?n:undefined
}
export function cartTotal(lines){return lines.every(l=>Number.isSafeInteger(l.amount))?lines.reduce((n,l)=>n+l.amount*l.quantity,0):null}
export function availableCountries(cards,lines){return Object.keys(countries).filter(c=>lines.every(l=>cartAmount(cards[l.productId],c,l,cards)!==undefined))}
