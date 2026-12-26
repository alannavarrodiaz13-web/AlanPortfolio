import test from "node:test"
import assert from "node:assert/strict"
import {jpegInfo} from "../src/jpeg.js"
import {publicPhoto,validPrice,manageGallery,serveGallery,gallery} from "../server/_private/gallery.js"
import {delivery} from "../server/_private/originals.js"
import {countries,countryPrice,validCountry} from "../src/countries.js"
import {suggested} from "../src/catalog.js"
function jpeg(w,h,n=100){
 const b=Buffer.alloc(n)
 Buffer.from([255,216,255,192,0,17,8,h>>8,h&255,w>>8,w&255,3,1,17,0,2,17,0,3,17,0,255,218]).copy(b)
 return b
}
test("JPEG dimensions, public metadata allowlist and pricing validation",()=>{
 const i=jpegInfo(jpeg(6000,4000))
 assert.equal(i.width,6000);assert.equal(i.height,4000);assert.equal(i.hasPrivateMetadata,false)
 const p=publicPhoto(1234567890,{title:"New",location:"Costa Brava",gps:"private",settings:{iso:"200",gps:"hidden"}})
 assert.equal(p.location,"Roses");assert.deepEqual(p.settings,{iso:"200"});assert.equal(p.gps,undefined)
 assert.equal(p.image,"/api/photograph?preview=1234567890")
 assert.throws(()=>publicPhoto(2,{title:"New",location:"Costa Brava"}))
 assert.equal(validPrice(995),true);assert.equal(validPrice(99),false)
 assert.equal(validCountry("FR"),true);assert.equal(validCountry("XX"),false)
 assert.equal(countryPrice({international:{FR:{x:1495}}},"FR","x"),1495)
 assert.equal(countryPrice({prices:{x:1000}},"FR","x"),undefined)
 assert.ok(suggested(1200,400,500)<suggested(1200,400,600))
})
test("publish private high resolution and public reduced JPEG; old paid price remains valid",async t=>{
 const env={R2_ACCOUNT_ID:"a".repeat(32),R2_ACCESS_KEY_ID:"test-key",R2_SECRET_ACCESS_KEY:"test-secret",R2_BUCKET:"test-bucket",PRINT_SALES:"live",STRIPE_PUBLIC_KEY:"pk_live_test",STRIPE_SECRET_KEY:"rk_live_test"}
 const before=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]))
 Object.assign(process.env,env)
 const old=globalThis.fetch,files=new Map(),tag='"'+"a".repeat(32)+'"'
 t.after(()=>{globalThis.fetch=old;for(const [k,v] of Object.entries(before))if(v===undefined)delete process.env[k];else process.env[k]=v})
 globalThis.fetch=async (u,o={})=>{
  const url=new URL(u),key=decodeURIComponent(url.pathname.slice("/test-bucket/".length)),method=o.method
  if(!key){const contents=[...files].map(([key,{body}])=>"<Contents><Key>"+key+"</Key><Size>"+body.length+"</Size></Contents>").join("");return new Response("<ListBucketResult><KeyCount>"+files.size+"</KeyCount>"+contents+"<IsTruncated>false</IsTruncated></ListBucketResult>")}
  if(method==="PUT"){if(o.headers["if-none-match"]==="*"&&files.has(key))return new Response(null,{status:412});files.set(key,{body:Buffer.from(o.body),type:o.headers["content-type"]});return new Response(null)}
  const f=files.get(key);return f?new Response(method==="HEAD"?null:f.body,{headers:{etag:tag,"content-length":String(f.body.length),"content-type":f.type}}):new Response(null,{status:404})
 }
 const token=await manageGallery({action:"galleryPrepare",size:12000})
 const key=decodeURIComponent(new URL(token.uploadUrl).pathname.slice("/test-bucket/".length))
 files.set(key,{body:jpeg(6000,4000,12000),type:"image/jpeg"})
 const body={action:"galleryPublish",id:token.id,version:token.version,price:1295,active:true,metadata:{title:"Test photo",location:"Serengeti"},preview:jpeg(1400,933,20000).toString("base64"),revision:""}
 await assert.rejects(manageGallery({...body,preview:jpeg(6000,4000).toString("base64")}),/Copia web/)
 const published=await manageGallery(body)
 assert.equal(published.photos.length,1);assert.equal(published.prices[token.id],1295)
 const res={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},end(b){this.bytes=b;return this},json(b){this.data=b;return this}}
 await serveGallery({query:{preview:String(token.id)}},res)
 assert.equal(jpegInfo(res.bytes).width,1400)
 assert.equal((await gallery()).photos[0].version,undefined)
 const session={payment_status:"paid",mode:"payment",amount_total:1295,currency:"eur",created:Date.now()/1000,metadata:{kind:"personal-jpeg",photo:String(token.id),version:token.version,price:"1295"}}
 const changed=await manageGallery({action:"galleryPrice",id:token.id,price:1495,revision:published.revision})
 assert.equal(changed.prices[token.id],1495)
 assert.equal((await delivery(session)).size,12000)
 await assert.rejects(delivery({...session,amount_total:1495}))
 await assert.rejects(manageGallery({action:"galleryPrice",id:token.id,price:1495,revision:""}),/cambió/)
})
