import test from "node:test";
import assert from "node:assert/strict";
import {parseRoute,routeHash,collectionBack} from "../src/routes.js";
import {countryPrice,deliveryPrices} from "../src/countries.js";
import {priceBreakdown,targetPrice,pricePatch} from "../src/priceMath.js";

test("URL preserves gallery, photo context, direct photos, shop and home",()=>{
 for(const raw of ["","#shop","#about","#contact","#works=SERENGETI","#works=COSTA+RICA","#works=R%C3%89UNION","#photo=1567747740","#photo=1567747740&from=works%3DGARRAF"]){const route=parseRoute(raw);assert.deepEqual(parseRoute(routeHash(route)),route);}
 assert.equal(parseRoute("#photo=1567747740&from=works%3DGARRAF").category,"GARRAF");
 assert.equal(parseRoute("#photo=1567747740").photoId,1567747740);
 assert.equal(parseRoute("#works=FEATURED").landing,false);
 assert.equal(parseRoute("").landing,true);
});
test("new and built-in destinations go home; subcollections go to the right parent",()=>{
 const destinations=[{name:"Catalunya",folders:["Costa Brava","Garraf"]},{name:"Costa rica",folders:["Costa rica","Pacific"]}];
 assert.equal(collectionBack(destinations,"COSTA RICA"),null);
 assert.equal(collectionBack(destinations,"CATALUNYA"),null);
 assert.equal(collectionBack(destinations,"PACIFIC"),"Costa rica");
 assert.equal(collectionBack(destinations,"GARRAF"),"Catalunya");
});
test("estimated profit accounts for shipping, payment fee and tax, and target rounds up",()=>{
 const b=priceBreakdown(2000,500,300);assert.deepEqual(b,{vat:347,payment:55,profit:798,percent:39.9,total:1202});
 const price=targetPrice(1200,650,500);assert.ok(priceBreakdown(price,1200,650).profit>=500);
 assert.equal(targetPrice(500000,0,500),null);
});
test("editing a country or frame preserves all other prices and never mutates card",()=>{
 const card={prices:{v:2000},uk:{v:2300},international:{FR:{v:2600},DE:{v:2800}},frameInternational:{FR:{"v-Black":3900}},frameRefs:{"v-Black":"uid"}};
 const next={...card,...pricePatch(card,"FR","v","",2500)};
 assert.equal(countryPrice(next,"FR","v"),2500);assert.equal(countryPrice(next,"DE","v"),2800);assert.equal(countryPrice(next,"ES","v"),2000);assert.equal(countryPrice(card,"FR","v"),2600);
 const framed={...next,...pricePatch(next,"FR","v","Black",null)};assert.equal(countryPrice(framed,"FR","v","Black"),undefined);assert.equal(countryPrice(framed,"FR","v"),2500);assert.equal(framed.frameRefs["v-Black"],"uid");
 assert.throws(()=>pricePatch(card,"ES","v","",NaN));assert.throws(()=>pricePatch(card,"ES","v","",0));
});
test("international shop price choices include only configured, valid destinations",()=>{
 const card={prices:{v:3332},uk:{v:3500},international:{FR:{v:3200},DE:{v:0},US:{v:4000}},frameES:{"v-Black":5100}};
 assert.deepEqual(deliveryPrices(card,"v").map(x=>x.country),["ES","GB","FR","US"]);
 assert.equal(Math.min(...deliveryPrices(card,"v").map(x=>x.amount)),3200);
 assert.deepEqual(deliveryPrices(card,"v","Black"),[{country:"ES",amount:5100}]);
 assert.deepEqual(deliveryPrices(card,"missing"),[]);
});
