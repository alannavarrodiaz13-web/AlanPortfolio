import test from 'node:test'
import assert from 'node:assert/strict'
import { projects } from '../src/data.js'
import { namedOriginals } from '../server/_private/named-originals.js'
import { signed } from '../server/_private/r2.js'
import { manageOriginal } from '../server/_private/originals.js'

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
    if (new URL(url).pathname.includes('/licenses/')) return new Response(null, {status: 404})
    return new Response('incorrect content', {headers: {'content-type': 'image/jpeg', 'content-length': String(namedOriginals[3].size)}})
  }
  t.after(() => { globalThis.fetch = originalFetch })
  await assert.rejects(manageOriginal({action:'originalLinkNamed',id:3}))
  assert.deepEqual(calls, ['GET', 'GET'])
})
