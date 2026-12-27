import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {editShop,publicShop} from '../server/lib/showcase.js'
import {signed} from '../server/_private/r2.js'

function response(){return {code:200,headers:{},status(n){this.code=n;return this},setHeader(k,v){this.headers[k]=v},json(value){this.data=value;return this},end(value){this.bytes=value;return this}}}

test('transparent shop mockups can be uploaded to private R2 and served unchanged',async t=>{
 const env={R2_ACCOUNT_ID:'a'.repeat(32),R2_ACCESS_KEY_ID:'test-key',R2_SECRET_ACCESS_KEY:'test-secret',R2_BUCKET:'test-bucket'}
 const prior=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]))
 const old=globalThis.fetch,files=new Map()
 Object.assign(process.env,env)
 t.after(()=>{globalThis.fetch=old;for(const [key,value] of Object.entries(prior))if(value===undefined)delete process.env[key];else process.env[key]=value})
 globalThis.fetch=async (url,options={})=>{
  const path=decodeURIComponent(new URL(url).pathname.slice('/test-bucket/'.length)),method=options.method||'GET'
  if(!path){const contents=[...files].map(([key,{body}])=>`<Contents><Key>${key}</Key><Size>${body.length}</Size></Contents>`).join('');return new Response(`<ListBucketResult><KeyCount>${files.size}</KeyCount>${contents}<IsTruncated>false</IsTruncated></ListBucketResult>`)}
  const stored=files.get(path)
  if(method==='PUT'){
   if(options.headers['if-none-match']==='*'&&stored)return new Response(null,{status:412})
   assert.ok(options.headers['if-none-match']==='*'||options.headers['if-match'])
   files.set(path,{body:Buffer.from(options.body),type:options.headers['content-type']})
   return new Response(null)
  }
  return stored?new Response(method==='HEAD'?null:stored.body,{headers:{'content-type':stored.type,etag:'"'+createHash('md5').update(stored.body).digest('hex')+'"'}}):new Response(null,{status:404})
 }
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==','base64')
 assert.equal(png[25],6) // RGBA, not a flattened RGB/JPEG
 const result=response()
 await editShop({action:'shopPhoto',format:'png',data:png.toString('base64')},result)
 assert.equal(result.code,200,JSON.stringify(result.data))
 assert.match(result.data.source,/^png:[a-f0-9-]{36}$/)
 const id=result.data.source.slice(4),key='showcase/photos/'+id+'.png'
 assert.deepEqual(files.get(key),{body:png,type:'image/png'})
 assert.equal(JSON.parse(files.get('gallery/quota.json').body).pending[key],10000)
 const read=response()
 await publicShop({query:{image:id,format:'png'}},read)
 assert.equal(read.code,200);assert.equal(read.headers['Content-Type'],'image/png');assert.equal(read.headers['X-Content-Type-Options'],'nosniff');assert.deepEqual(read.bytes,png)
 for(const method of ['GET','HEAD','PUT']){assert.doesNotThrow(()=>signed(method,key));assert.doesNotThrow(()=>signed(method,key.replace(/\.png$/,'.jpg')))}
 for(const path of ['showcase/photos/test.png','showcase/photos/'+id+'.svg','showcase/photos/'+id+'.webp','showcase/photos/../'+id+'.png','gallery/masters/1/'+id+'.png'])assert.throws(()=>signed('PUT',path))
 assert.throws(()=>signed('DELETE',key))
 const bad=response(),size=files.size
 await editShop({action:'shopPhoto',format:'png',data:Buffer.from('invalid').toString('base64')},bad)
 assert.ok(bad.code>=400);assert.equal(files.size,size)
})
