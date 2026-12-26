import test from 'node:test'
import assert from 'node:assert/strict'
import { projects } from '../src/data.js'
import { namedOriginals } from '../server/_private/named-originals.js'
import { signed } from '../server/_private/r2.js'
import { manageOriginal, delivery, master } from '../server/_private/originals.js'
import { createHash } from 'node:crypto'

test('all public photographs have exactly one verified original mapping', () => {
  assert.equal(Object.keys(namedOriginals).length, projects.length)
  assert.equal(new Set(Object.values(namedOriginals).map(x => x.path)).size, projects.length)
  for (const p of projects) {
    const entry = namedOriginals[p.id]
    assert.ok(entry.path.startsWith('Porfolio og/Porfolio Originals/'))
    assert.match(entry.sha256, /^[0-9a-f]{64}$/)
    assert.ok(entry.size >= 10000 && entry.size <= 100000000)
  }
})

test('links consecutive originals without allocating copies, verifies downloads and preserves existing versions', async t => {
  const env = { R2_ACCOUNT_ID: 'a'.repeat(32), R2_ACCESS_KEY_ID: 'test-key', R2_SECRET_ACCESS_KEY: 'test-secret', R2_BUCKET: 'test-bucket', PRINT_SALES:'live', STRIPE_PUBLIC_KEY:'pk_live_test', STRIPE_SECRET_KEY:'rk_live_test' }
  const before = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]))
  Object.assign(process.env, env)
  const source = new Map(), records = new Map(), originalFetch = globalThis.fetch
  const tag = '"' + 'a'.repeat(32) + '"'
  for (const id of [2,3]) {
    const entry = namedOriginals[id], prior = {...entry}, bytes = Buffer.alloc(12000,id)
    bytes[0]=255; bytes[1]=216
    entry.size=bytes.length; entry.sha256=createHash('sha256').update(bytes).digest('hex')
    source.set(entry.path,{bytes,tag})
    t.after(()=>Object.assign(entry,prior))
  }
  t.after(()=>{globalThis.fetch=originalFetch; for(const [key,value] of Object.entries(before)){if(value===undefined)delete process.env[key];else process.env[key]=value}})
  const oldVersion='12345678-1234-1234-1234-123456789012'
  records.set('gallery/licenses/1.json',{version:oldVersion,active:false})
  globalThis.fetch=async (url,options={})=>{
    const parsed=new URL(url)
    if(!parsed.hostname.endsWith('.r2.cloudflarestorage.com'))throw Error('Legacy blocked')
    const path=decodeURIComponent(parsed.pathname.slice('/test-bucket/'.length)), method=options.method
    assert.ok(!path.includes('quota.json'),'named linking must not touch the reservation ledger')
    if(path==='gallery/masters/1/'+oldVersion+'.jpg'&&method==='HEAD')return new Response(null,{headers:{'content-type':'image/jpeg','content-length':'12000'}})
    if(source.has(path)){
      assert.ok(['GET','HEAD'].includes(method))
      const {bytes,tag}=source.get(path)
      return new Response(method==='HEAD'?null:bytes,{headers:{'content-type':'image/jpeg','content-length':String(bytes.length),etag:tag}})
    }
    if(method==='PUT'){
      assert.ok(path.startsWith('gallery/named/')||path.startsWith('gallery/licenses/'))
      if(records.has(path)&&options.headers['if-none-match']==='*')return new Response(null,{status:412})
      records.set(path,JSON.parse(options.body));return new Response(null)
    }
    return records.has(path)?Response.json(records.get(path)):new Response(null,{status:404})
  }
  assert.equal((await manageOriginal({id:1,action:'originalLinkNamed'})).state,'existing')
  assert.equal((await manageOriginal({id:1,action:'originalVerifyDelivery'})).size,12000)
  for(const id of [2,3]){
    assert.deepEqual(await manageOriginal({id,action:'originalLinkNamed'}),{state:'copied',active:false})
    assert.equal((await manageOriginal({id,action:'originalLinkNamed'})).state,'existing')
    const record=records.get('gallery/licenses/'+id+'.json')
    assert.equal(record.named,true)
    assert.equal((await manageOriginal({id,action:'originalSetVerifiedSale',active:true})).active,true)
    const session={payment_status:'paid',mode:'payment',amount_total:995,currency:'eur',created:Date.now()/1000,metadata:{kind:'personal-jpeg',photo:String(id),version:record.version}}
    const download=await delivery(session)
    assert.equal(download.headers['if-match'],tag)
    assert.equal(download.sha256,namedOriginals[id].sha256)
    const preview=await manageOriginal({id,action:'originalVerifyDelivery'})
    assert.deepEqual(preview.headers,download.headers)
    assert.equal(preview.sha256,download.sha256)
    assert.equal(new URL(preview.url).pathname,new URL(download.url).pathname)
    assert.equal(new URL(download.url).searchParams.get('X-Amz-SignedHeaders'),'host;if-match')
    await assert.rejects(delivery({...session,payment_status:'unpaid'}))
    assert.equal((await manageOriginal({id,action:'originalSetVerifiedSale',active:false})).active,false)
    assert.equal((await delivery(session)).sha256,download.sha256)
    source.get(namedOriginals[id].path).tag='"'+'b'.repeat(32)+'"'
    await assert.rejects(master(id),/R2_CHANGED/)
    await assert.rejects(delivery(session),/R2_CHANGED/)
  }
  assert.equal(records.size,5)
})

test('R2 signing permits only verified named originals with correctly encoded paths', async t => {
  const env = { R2_ACCOUNT_ID: 'a'.repeat(32), R2_ACCESS_KEY_ID: 'test-key', R2_SECRET_ACCESS_KEY: 'test-secret', R2_BUCKET: 'test-bucket' }
  const before = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]))
  Object.assign(process.env, env)
  t.after(() => { for (const [key, value] of Object.entries(before)) { if (value === undefined) delete process.env[key]; else process.env[key] = value } })
  const source = namedOriginals[3].path
  assert.ok(new URL(signed('GET', source)).pathname.includes('grant%27s%20gazelle.jpg'))
  assert.ok(new URL(signed('HEAD', namedOriginals[4].path)).pathname.includes('giraffe%20%26%20birds.jpg'))
  assert.throws(() => signed('PUT', source))
  assert.throws(() => signed('GET', 'Porfolio og/Porfolio Originals/unknown.jpg'))
  assert.throws(() => signed('GET', '../secret'))

  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push(options.method)
    if (new URL(url).pathname.includes('/licenses/') || new URL(url).pathname.endsWith('/gallery/catalog.json')) return new Response(null, {status: 404})
    return new Response('incorrect content', {headers: {'content-type': 'image/jpeg', 'content-length': String(namedOriginals[3].size)}})
  }
  t.after(() => { globalThis.fetch = originalFetch })
  await assert.rejects(manageOriginal({action:'originalLinkNamed',id:3}))
  assert.deepEqual(calls, ['GET', 'GET', 'GET'])
})
