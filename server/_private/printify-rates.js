import {getPrintifyProduct} from "./suppliers.js"
import {countries} from "../../src/countries.js"
import {validPrintifySnapshot,printifyCardId} from "../../src/printifyCatalog.js"

const supported=["USD","EUR","GBP","CAD","AUD"]
const cents=n=>Number.isSafeInteger(n)&&n>=0&&n<=10000000
export function parseReferenceRates(xml,now=Date.now()){
 const date=xml.match(/<Cube\s+time=['"](\d{4}-\d{2}-\d{2})['"]/i)?.[1]
 const age=now-Date.parse(date)
 if(!date||!Number.isFinite(age)||age < -86400000||age > 10*86400000)throw Error("Cambio de divisa no disponible o antiguo")
 const rates={EUR:1}
 for(const m of xml.matchAll(/<Cube\s+currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)){
  const rate=Number(m[2]);if(supported.includes(m[1])&&Number.isFinite(rate)&&rate>0)rates[m[1]]=rate
 }
 if(!rates.USD)throw Error("Cambio USD/EUR no disponible")
 return {date,rates}
}
function eur(amount,currency,fx){
 const rate=fx.rates[currency]
 if(!cents(amount)||!supported.includes(currency)||!Number.isFinite(rate)||rate<=0)return null
 return Math.ceil(amount/rate)
}
// Printify product fulfillment cost and standard first-item shipping tariffs.
// The API's unlabeled product cost is in USD; explicit currency takes precedence.
// Exact country profiles take precedence over the documented rest-of-world rate.
export function normalizePrintifyRates(snapshot,product,shipping,fx){
 const rates={}
 const profiles=Array.isArray(shipping?.profiles)?shipping.profiles:[]
 for(const country of Object.keys(countries)){
  const quotes={}
  for(const item of snapshot.variants){
   const variant=product.variants?.find(v=>String(v.id)===item.id&&v.is_enabled&&v.is_available!==false)
   if(!variant||!cents(variant.cost)||variant.cost<=0)continue
   const currency=variant.cost_currency||product.cost_currency||"USD"
   const base=eur(variant.cost,currency,fx)
   if(!base)continue
   const applicable=profiles.filter(s=>Array.isArray(s.variant_ids)&&s.variant_ids.some(id=>String(id)===item.id)&&Array.isArray(s.countries))
   const exact=applicable.filter(s=>s.countries.includes(country))
   const candidates=(exact.length?exact:applicable.filter(s=>s.countries.includes("REST_OF_THE_WORLD")))
   const priced=candidates.map(s=>({raw:s.first_item,eur:eur(s.first_item?.cost,s.first_item?.currency,fx)})).filter(s=>s.eur!==null)
   if(!priced.length)continue
   // If the supplier returns overlapping profiles, keep the higher tariff.
   const highest=priced.reduce((a,b)=>a.eur>=b.eur?a:b)
   quotes[item.id]={base,shipping:highest.eur,provider:"Printify",fxDate:fx.date,baseOriginal:{amount:variant.cost,currency},shippingOriginal:{amount:highest.raw.cost,currency:highest.raw.currency}}
  }
  rates[country]=quotes
 }
 return rates
}
export async function fetchPrintifyRates(snapshot){
 if(!validPrintifySnapshot(snapshot,printifyCardId(snapshot?.shop,snapshot?.product)))throw Error("Producto no verificado")
 const product=await getPrintifyProduct(snapshot.shop,snapshot.product)
 const blueprint=product.blueprint_id,provider=product.print_provider_id
 if(!Number.isSafeInteger(blueprint)||blueprint<=0||!Number.isSafeInteger(provider)||provider<=0)throw Error("Printify no indica el fabricante")
 const [shippingResponse,fxResponse]=await Promise.all([
  fetch("https://api.printify.com/v1/catalog/blueprints/"+blueprint+"/print_providers/"+provider+"/shipping.json",{headers:{Authorization:"Bearer "+process.env.PRINTIFY_API_TOKEN,"User-Agent":"AlanPortfolio/1.0"},redirect:"error",signal:AbortSignal.timeout(8500)}),
  fetch("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml",{redirect:"error",signal:AbortSignal.timeout(6500)})
 ])
 if(!shippingResponse.ok)throw Error("Printify no devolvió tarifas de envío")
 if(!fxResponse.ok)throw Error("El BCE no devolvió el cambio de divisa")
 const [shipping,xml]=await Promise.all([shippingResponse.json(),fxResponse.text()])
 const fx=parseReferenceRates(xml)
 const rates=normalizePrintifyRates(snapshot,product,shipping,fx)
 if(!Object.values(rates).some(q=>Object.keys(q).length))throw Error("Sin tarifas de fabricación o envío disponibles")
 return {rates,fxDate:fx.date}
}
