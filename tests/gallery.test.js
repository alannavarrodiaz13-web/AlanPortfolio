import test from "node:test"
import {createHash} from "node:crypto"
import assert from "node:assert/strict"
import {jpegInfo} from "../src/jpeg.js"
import {publicPhoto,validPrice,manageGallery,serveGallery,gallery,findPhoto} from "../server/_private/gallery.js"
import {delivery,master,manageOriginal} from "../server/_private/originals.js"
import {countries,countryPrice,validCountry} from "../src/countries.js"
import {mergePhotos,galleryDestinations,featuredIds,featuredDescription} from "../src/galleryCollections.js"
import {projects as builtIn} from "../src/data.js"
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
 const old=globalThis.fetch,files=new Map()
 const tagOf=f=>'"'+createHash("md5").update(f.body).digest("hex")+'"'
 t.after(()=>{globalThis.fetch=old;for(const [k,v] of Object.entries(before))if(v===undefined)delete process.env[k];else process.env[k]=v})
 globalThis.fetch=async (u,o={})=>{
  const url=new URL(u),key=decodeURIComponent(url.pathname.slice("/test-bucket/".length)),method=o.method
  if(!key){const contents=[...files].map(([key,{body}])=>"<Contents><Key>"+key+"</Key><Size>"+body.length+"</Size></Contents>").join("");return new Response("<ListBucketResult><KeyCount>"+files.size+"</KeyCount>"+contents+"<IsTruncated>false</IsTruncated></ListBucketResult>")}
  if(method==="PUT"){if(o.headers["if-none-match"]==="*"&&files.has(key))return new Response(null,{status:412});if(o.headers["if-match"]&&(!files.has(key)||o.headers["if-match"]!==tagOf(files.get(key))))return new Response(null,{status:412});files.set(key,{body:Buffer.from(o.body),type:o.headers["content-type"]});return new Response(null)}
  const f=files.get(key);if(o.headers?.["if-match"]&&(!f||o.headers["if-match"]!==tagOf(f)))return new Response(null,{status:412});return f?new Response(method==="HEAD"?null:f.body,{headers:{...(method==="GET"&&key==="gallery/catalog.json"||key==="gallery/quota.json"?{}:{etag:tagOf(f)}),"content-length":String(f.body.length),"content-type":f.type}}):new Response(null,{status:404})
 }
 const token=await manageGallery({action:"galleryPrepare",size:12000})
 const key=decodeURIComponent(new URL(token.uploadUrl).pathname.slice("/test-bucket/".length))
 assert.equal((await manageGallery({action:"galleryUploadStatus",id:token.id,version:token.version,size:12000})).stored,false)
 files.set(key,{body:jpeg(6000,4000,12000),type:"image/jpeg"})
 assert.equal((await manageGallery({action:"galleryUploadStatus",id:token.id,version:token.version,size:12000})).stored,true)
 await assert.rejects(manageGallery({action:"galleryUploadStatus",id:token.id,version:token.version,size:12001}),/no coincide/)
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
 const folder=await manageGallery({action:"galleryCollection",parent:"Tanzania",name:"New wildlife",revision:changed.revision})
 assert.equal(galleryDestinations(folder)[0].folders.at(-1),"New wildlife")
 await assert.rejects(manageGallery({action:"galleryCollection",parent:"Catalunya",name:"new wildlife",revision:folder.revision}),/Ya existe/)
 await assert.rejects(manageGallery({action:"galleryCollection",parent:"Tanzania",name:"ALL",revision:folder.revision}),/Ya existe/)
 const edited=await manageGallery({action:"galleryEdit",id:1,price:995,revision:folder.revision,metadata:{title:"Edited built-in",location:"New wildlife",story:"Updated description",camera:"Sony",settings:{iso:"100"}}})
 assert.equal((await findPhoto(1)).title,"Edited built-in")
 assert.equal((await findPhoto(1)).location,"New wildlife")
 assert.equal((await findPhoto(1)).image,builtIn[0].image)
 assert.equal(mergePhotos(builtIn,edited.photos).length,50)
 assert.equal(mergePhotos(builtIn,edited.photos).find(p=>p.id===1).story,"Updated description")
 const replacement=await manageGallery({action:"galleryReplacePrepare",id:token.id,size:16000})
 const newKey=decodeURIComponent(new URL(replacement.uploadUrl).pathname.slice("/test-bucket/".length))
 files.set(newKey,{body:jpeg(6000,4000,16000),type:"image/jpeg"})
 const newPreview=jpeg(1100,733,20000).toString("base64")
 const replaced=await manageGallery({action:"galleryEdit",id:token.id,version:replacement.version,price:1495,revision:edited.revision,metadata:{title:"Retouched",location:"New wildlife",story:"New"},preview:newPreview})
 assert.equal(replaced.versions,undefined)
 assert.equal((await master(token.id)).version,replacement.version)
 assert.equal((await master(token.id)).active,true)
 assert.equal((await delivery(session)).size,12000)
 assert.equal((await delivery({...session,metadata:{...session.metadata,version:replacement.version}})).size,16000)
 const newPhoto=(await findPhoto(token.id)),v=new URL(newPhoto.image,"https://example.com").searchParams.get("v")
 assert.notEqual(v,replacement.version)
 await serveGallery({query:{preview:String(token.id),v}},res)
 assert.equal(jpegInfo(res.bytes).width,1100)
 assert.match(res.headers["Cache-Control"],/immutable/)
 await serveGallery({query:{gallery:"1"}},res)
 assert.equal(res.data.versions,undefined)
 assert.equal(res.data.photos.find(p=>p.id===token.id).version,undefined)
 const forbidden={...res,code:undefined}
 await serveGallery({query:{preview:String(token.id),v:replacement.version}},forbidden)
 assert.equal(forbidden.code,404)
 await assert.rejects(manageOriginal({action:"originalToken",id:token.id,size:16000}),/USE_GALLERY_EDITOR/)
 await manageOriginal({action:"originalSetVerifiedSale",id:token.id,active:false})
 assert.equal((await master(token.id)).version,replacement.version)
 assert.equal((await master(token.id)).active,false)
 assert.equal((await delivery(session)).size,12000)

 const restored=await manageGallery({action:"galleryEdit",id:token.id,reuseVersion:replacement.version,price:1495,revision:replaced.revision,metadata:{title:"Recovered",location:"New wildlife"},preview:jpeg(1200,800,20000).toString("base64")})
 assert.equal((await master(token.id)).version,replacement.version)
 assert.equal((await master(token.id)).active,false)
 assert.equal((await findPhoto(token.id)).title,"Recovered")
 const place=await manageGallery({action:"galleryDestination",name:"Costa Rica",lat:9.93,lon:-84.08,revision:restored.revision})
 assert.deepEqual(place.places,[{name:"Costa Rica",lat:9.93,lon:-84.08}])
 const checked=await manageGallery({action:"galleryCheck"});assert.equal(checked.ok,true);assert.equal(checked.revision,place.revision)
 assert.ok(galleryDestinations(place).find(d=>d.name==="Costa Rica").folders.includes("Costa Rica"))
 await assert.rejects(manageGallery({action:"galleryDestination",name:"Tanzania",lat:1,lon:2,revision:place.revision}),/Ya existe/)
 const sub=await manageGallery({action:"galleryCollection",parent:"Costa Rica",name:"Monteverde",revision:place.revision})
 const moved=await manageGallery({action:"galleryMovePin",name:"Costa Rica",lat:10,lon:-84,revision:sub.revision})
 assert.equal(moved.places[0].lat,10)
 const relocated=await manageGallery({action:"galleryEdit",id:token.id,price:1495,revision:moved.revision,metadata:{title:"Recovered",location:"Costa Rica"}})
 assert.equal((await findPhoto(token.id)).location,"Costa Rica")
 assert.deepEqual(galleryDestinations(relocated).at(-1).folders,["Costa Rica","Monteverde"])
 await serveGallery({query:{gallery:"1"}},res)
 assert.equal(res.data.places[0].name,"Costa Rica")
 assert.equal(res.data.versions,undefined)
 assert.equal((await delivery(session)).size,12000)
 const featured=await manageGallery({action:"galleryFeatured",ids:[token.id,1],descriptions:{[token.id]:"Short featured description",1:""},revision:relocated.revision})
 assert.deepEqual(featuredIds(featured),[token.id,1])
 assert.equal(featuredDescription(featured,await findPhoto(token.id)),"Short featured description")
 assert.equal(featuredDescription(featured,await findPhoto(1)),"")
 assert.equal((await findPhoto(1)).story,"Updated description")
 await assert.rejects(manageGallery({action:"galleryFeatured",ids:[1],descriptions:{[token.id]:"Not featured"},revision:featured.revision}))
 await assert.rejects(manageGallery({action:"galleryFeatured",ids:[1],descriptions:{1:"x".repeat(351)},revision:featured.revision}))
 await assert.rejects(manageGallery({action:"galleryFeatured",ids:[1,1],revision:featured.revision}),/selección/)
 await assert.rejects(manageGallery({action:"galleryFeatured",ids:[1999999999],revision:featured.revision}),/selección/)
 await assert.rejects(manageGallery({action:"galleryRemoveCollection",name:"Costa Rica",kind:"destination",revision:featured.revision}),/conservar/)
 const removed=await manageGallery({action:"galleryRemoveCollection",name:"Costa Rica",kind:"destination",moveTo:"Garraf",revision:featured.revision})
 assert.ok(!galleryDestinations(removed).some(d=>d.name==="Costa Rica"));assert.ok(!removed.collections.some(c=>c.parent==="Costa Rica"))
 assert.equal((await findPhoto(token.id)).location,"Garraf");assert.equal((await master(token.id)).version,replacement.version)
 assert.equal(removed.prices[token.id],1495);assert.deepEqual(removed.featured,[token.id,1]);assert.equal((await delivery(session)).size,12000)
 const removedBuiltIn=await manageGallery({action:"galleryRemoveCollection",name:"Garraf",kind:"folder",moveTo:"Barcelona",revision:removed.revision})
 assert.ok(!galleryDestinations(removedBuiltIn).flatMap(d=>d.folders).includes("Garraf"));assert.equal((await findPhoto(token.id)).location,"Barcelona")
 assert.equal(mergePhotos(builtIn,removedBuiltIn.photos).length,50)
 assert.equal((await delivery(session)).size,12000)
 const cleared=await manageGallery({action:"galleryFeatured",ids:[],revision:removedBuiltIn.revision});assert.deepEqual(featuredIds(cleared),[]);assert.deepEqual(cleared.featuredDescriptions,{})
 await serveGallery({query:{gallery:"1"}},res);assert.deepEqual(res.data.featured,[]);assert.ok(res.data.removedBuiltIn.includes("GARRAF"));assert.equal(res.data.versions,undefined)
})
