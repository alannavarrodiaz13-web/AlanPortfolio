import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import checkout from '../api/checkout.js'
import photograph from '../api/photograph.js'
import studio from '../api/studio.js'
import health from '../api/gelato/health.js'
import products from '../api/gelato/products.js'
import template from '../api/gelato/template.js'

async function request(handler, options) {
  const res = {
    code: 200, headers: {},
    setHeader(name, value) { this.headers[name] = value },
    status(code) { this.code = code; return this },
    json(value) { this.body = value; return this },
    end() { return this }
  }
  await handler({ headers: {}, query: {}, ...options }, res)
  return res
}

test('only six API entry points remain', () => {
  const paths = readdirSync(new URL('../api/', import.meta.url), { recursive: true })
    .filter(path => path.endsWith('.js')).map(path => path.replaceAll('\\', '/')).sort()
  assert.deepEqual(paths, ['checkout.js', 'gelato/health.js', 'gelato/products.js', 'gelato/template.js', 'photograph.js', 'studio.js'])
})

test('Studio blocks unauthorized write actions', async () => {
  for (const action of ['open', 'publish', 'upload', 'originalMigrate', 'originalLinkNamed', 'originalToken', 'originalVerifyDelivery', 'originalSetVerifiedSale', 'frameToken', 'shopSave', 'shopOrder', 'gelatoTemplateInfo', 'gelatoTemplateRates', 'gelatoTemplateLibrary', 'gelatoRegisterTemplate', 'galleryOrder', 'paidOrders', 'saveTracking', 'printifyImport', 'printifyRates', 'galleryPrepare', 'galleryPublish', 'galleryPrice', 'galleryCollection', 'galleryEdit', 'galleryReplacePrepare', 'galleryDestination', 'galleryMovePin', 'galleryUploadStatus', 'galleryCheck']) {
    const res = await request(studio, { method: 'POST', body: { action } })
    assert.equal(res.code, 401)
    assert.equal(res.headers['Cache-Control'], 'private, no-store')
  }
  assert.equal((await request(studio, { method: 'DELETE' })).code, 405)
})

test('private Gelato template still rejects unauthenticated access', async () => {
  assert.equal((await request(template, { method: 'GET', query: { templateId: '00000000-0000-0000-0000-000000000000' } })).code, 401)
})

test('public Gelato routes reject unsupported methods', async () => {
  for (const handler of [health, products]) assert.equal((await request(handler, { method: 'POST' })).code, 405)
})

test('checkout rejects unsupported methods and does not expose a secret', async () => {
  assert.equal((await request(checkout, { method: 'DELETE' })).code, 405)
  const res = await request(checkout, { method: 'GET' })
  assert.equal(res.code, 200)
  assert.ok(['off', 'live', 'test'].includes(res.body.mode))
  assert.ok(Object.keys(res.body).every(key => ['mode', 'pub'].includes(key)))
})

test('photo API rejects invalid ids and malformed payment sessions', async () => {
  assert.equal((await request(photograph, { method: 'GET', query: { id: 'invalid' } })).code, 404)
  assert.equal((await request(photograph, { method: 'POST', body: { session: 'invalid' } })).code, 403)
})
