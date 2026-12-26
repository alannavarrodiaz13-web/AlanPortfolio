import {validCountry} from "./countries.js";

export const estimates={vat:21,stripe:1.5,fee:25};
export function priceBreakdown(price,base,shipping,fees=estimates){
 const vat=price-Math.round(price/(1+fees.vat/100));
 const payment=Math.round(price*fees.stripe/100)+fees.fee;
 const profit=price-base-shipping-vat-payment;
 return {vat,payment,profit,percent:price>0?100*profit/price:0,total:base+shipping+vat+payment};
}
export function targetPrice(base,shipping,profit,fees=estimates){
 const fraction=1/(1+fees.vat/100)-fees.stripe/100;
 if(fraction<=0)return null;
 let price=Math.max(100,Math.ceil((base+shipping+profit+fees.fee)/fraction));
 while(priceBreakdown(price,base,shipping,fees).profit<profit)price++;
 return price<=100000?price:null;
}
export function pricePatch(card,country,id,frame,price){
 if(!validCountry(country)||price!==null&&(!Number.isSafeInteger(price)||price<100||price>100000))throw Error("Precio fuera de rango");
 const key=frame?id+"-"+frame:id;
 const field=country==="ES"?(frame?"frameES":"prices"):country==="GB"?(frame?"frameUK":"uk"):(frame?"frameInternational":"international");
 const regional=country!=="ES"&&country!=="GB";
 const values={...(regional?card[field]?.[country]:card[field])};
 if(price===null)delete values[key];else values[key]=price;
 return {[field]:regional?{...card[field],[country]:values}:values};
}
