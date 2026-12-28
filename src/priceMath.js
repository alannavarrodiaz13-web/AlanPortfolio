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

const paperPrices={ '130x180-mm-5r':1790,'a4-8x12-inch':1990,a4:1990,a3:3190,a2:3490 };
const framePrices={ '130x180-mm-5r':3290,'a4-8x12-inch':3690,a4:3690,a3:4290,a2:6490 };

// Only the exact supplier material and format qualify for the standard Spanish prices.
export function standardGelatoKey(q){
 if(!q||q.provider&&q.provider!=="Gelato"||q.manual||typeof q.uid!=="string")return null;
 const uid=q.uid.toLowerCase();
 if(uid==="bag_product_bsc_tote-bag_bqa_clc_bsi_std-t_bco_natural_bpr_4-0")return "tote";
 if(uid==="phonecase_apple_iphone-16promax_tough_white_glossy")return "case";
 const size=uid.match(/(?:^|_)(130x180-mm-5r|a4-8x12-inch|a4|a3|a2)_170-gsm-65lb-coated-silk_4-0_(?:hor|ver)$/)?.[1];
 if(!size)return null;
 const normalized=size==="a4-8x12-inch"?"a4":size;
 if(uid.startsWith("flat_"))return "print:"+normalized;
 if(uid.startsWith("framed_poster_mounted_")&&/_wood_/.test(uid))return "frame:"+normalized;
 return null;
}
const isRate=q=>q&&Number.isSafeInteger(q.base)&&q.base>0&&Number.isSafeInteger(q.shipping)&&q.shipping>=0;
export function recommendedPrice(q,country,profit=600,fees=estimates,peers=[]){
 if(!isRate(q))return null;
 const minimum=targetPrice(q.base,q.shipping,profit,fees);
 if(minimum===null)return null;
 const key=standardGelatoKey(q);
 if(country!=="ES"||profit!==600||fees.vat!==estimates.vat||fees.stripe!==estimates.stripe||fees.fee!==estimates.fee||!key)return minimum;
 const [kind,size]=key.split(":");
 const standard=kind==="print"?paperPrices[size]:kind==="frame"?framePrices[size]:kind==="tote"?2990:3190;
 let floor=minimum;
 // When a colour is more expensive, use the highest verified minimum across the group.
 for(const peer of peers){
  if(standardGelatoKey(peer)!==key||!isRate(peer))continue;
  const price=targetPrice(peer.base,peer.shipping,profit,fees);
  if(price===null)return null;
  floor=Math.max(floor,price);
 }
 const price=Math.max(standard,Math.ceil((floor-90)/100)*100+90);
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
