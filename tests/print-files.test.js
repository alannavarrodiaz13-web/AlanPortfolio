import test from 'node:test'
import assert from 'node:assert/strict'
import {printUpload,printFileUrl} from '../server/_private/print-files.js'
import {verifiedDownload} from '../src/privateFiles.js'
import {createHash} from 'node:crypto'

test('new print PNGs reserve R2 quota and get private signed URLs, without Blob',async t=>{
 const env={R2_ACCOUNT_ID:'a'.repeat(32),R2_ACCESS_KEY_ID:'test-key',R2_SECRET_ACCESS_KEY:'test-secret',R2_BUCKET:'test-bucket'}
 const before=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]])),oldFetch=globalThis.fetch
 Object.assign(process.env,env)
 t.after(()=>{globalThis.fetch=oldFetch;for(const [key,value] of Object.entries(before)){if(value===undefined)delete process.env[key];else process.env[key]=value}})
 const field='field/12345678-1234-1234-1234-123456789012.png',frame='frames/12345678-1234-1234-1234-123456789012.png'
 let ledger={pending:{}},etag='a'.repeat(32),used=1380000000,puts=0
 globalThis.fetch=async (url,options={})=>{
  const parsed=new URL(url),path=parsed.pathname.slice('/test-bucket/'.length),method=options.method||'GET'
  assert.ok(parsed.hostname.endsWith('.r2.cloudflarestorage.com'))
  if(!path)return new Response('<ListBucketResult><KeyCount>1</KeyCount><Contents><Key>existing</Key><Size>'+used+'</Size></Contents><IsTruncated>false</IsTruncated></ListBucketResult>')
  if(path==='gallery/quota.json'&&method==='GET')return Response.json(ledger,{headers:{etag:'"'+etag+'"'}})
  if(path==='gallery/quota.json'&&method==='PUT'){
   // Simulate an S3-compatible service accepting the exact raw tag only.
   if(options.headers['if-match']!==etag)return new Response(null,{status:412})
   ledger=JSON.parse(options.body);puts++;etag='b'.repeat(32)
   return new Response(null)
  }
  if(path===field&&method==='HEAD')return new Response(null,{headers:{'content-type':'image/png','content-length':'100000000'}})
  throw Error('Unexpected request '+method+' '+path)
 }
 const upload=await printUpload(field,120000000)
 assert.equal(upload.pathname,field)
 assert.match(new URL(upload.uploadUrl).searchParams.get('X-Amz-SignedHeaders'),/content-length;content-type;host;if-none-match/)
 await printUpload(frame,110000000)
 assert.equal(puts,2)
 assert.deepEqual(ledger.pending,{[field]:120000000,[frame]:110000000})
 assert.equal(new URL(await printFileUrl(field)).searchParams.get('X-Amz-Expires'),'86400')
 await assert.rejects(printUpload('gallery/1.png',12000))
 await assert.rejects(printUpload(field,150000001))
 used=8990000000
 await assert.rejects(printUpload('field/22345678-1234-1234-1234-123456789012.png',10000000),/R2_LIMIT/)
})

test('browser delivery validates SHA-256 and size before returning a photo',async t=>{
 const prior=globalThis.fetch
 t.after(()=>globalThis.fetch=prior)
 const bytes=Buffer.from([255,216,255,1,2,3]),sha256=createHash('sha256').update(bytes).digest('hex')
 const headers={'if-match':'"'+ 'a'.repeat(32)+'"'}
 globalThis.fetch=async (url,options)=>{
  assert.equal(options.headers,headers)
  assert.equal(options.redirect,'error')
  return new Response(bytes,{headers:{'content-type':'image/jpeg'}})
 }
 const data={url:'https://example.com/signed',headers,size:bytes.length,sha256}
 assert.equal((await verifiedDownload(data)).size,bytes.length)
 await assert.rejects(verifiedDownload({...data,size:bytes.length+1}))
 await assert.rejects(verifiedDownload({...data,sha256:'b'.repeat(64)}))
})
