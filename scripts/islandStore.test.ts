import { mkdtemp, rm } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { islandStore } from './islandStore'

let directory: string
let middleware: ReturnType<typeof islandStore>
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64')

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'island-revisions-'))
  middleware = islandStore(directory)
})
afterEach(() => rm(directory, { recursive: true, force: true }))

async function request(key: string, method = 'GET', value?: unknown, contentType = 'application/json') {
  let body = ''
  const req = Object.assign(Readable.from(value === undefined ? [] : [JSON.stringify(value)]), {
    url: `/${key}`, method, headers: { 'content-type': contentType },
  }) as IncomingMessage
  const res = {
    statusCode: 200,
    setHeader() {},
    end(chunk?: Buffer | string) { body = chunk?.toString() ?? '' },
  } as unknown as ServerResponse
  await middleware(req, res)
  return { status: res.statusCode, body }
}

describe('revision transactions in dev storage', () => {
  it('rejects cross-origin form posts and reserves the mutation endpoint for islands', async () => {
    expect((await request('island:injected', 'POST', { expected: null, value: { revision: 1 } }, 'text/plain')).status).toBe(415)
    expect((await request('island:injected')).status).toBe(404)
    expect((await request('currentIsland', 'POST', {})).status).toBe(405)
  })

  it('serializes concurrent compare-and-write operations across async file IO', async () => {
    await request('island:a', 'PUT', { name: 'Original', revision: 1 })
    const results = await Promise.all([
      request('island:a', 'POST', { expected: 1, value: { name: 'First', revision: 2 } }),
      request('island:a', 'POST', { expected: 1, value: { name: 'Second', revision: 2 } }),
    ])
    expect(results.map((result) => result.status)).toEqual([204, 409])
    expect(JSON.parse((await request('island:a')).body)).toEqual({ name: 'First', revision: 2 })
  })

  it('rejects stale replacements and deletes without changing the reference', async () => {
    await request('island:a', 'POST', { expected: null, value: { revision: 1 }, overlay: png })
    expect((await request('island:a', 'POST', { expected: 0, value: { revision: 1 }, overlay: null })).status).toBe(409)
    expect((await request('island:a', 'POST', { expected: 0, value: null })).status).toBe(409)
    expect((await request('overlay:a')).status).toBe(200)
    expect(JSON.parse((await request('island:a')).body).revision).toBe(1)
  })

  it('deletes both files and rejects all late saves', async () => {
    await request('island:a', 'POST', { expected: null, value: { revision: 1 }, overlay: png })
    expect((await request('island:a', 'POST', { expected: 1, value: null })).status).toBe(204)
    expect((await request('island:a', 'POST', { expected: 1, value: { revision: 2 } })).status).toBe(409)
    expect((await request('island:a')).status).toBe(404)
    expect((await request('overlay:a')).status).toBe(404)
  })

  it('keeps different islands independent and validates revision requests', async () => {
    const created = await Promise.all(['a', 'b'].map((id) => request(`island:${id}`, 'POST', { expected: null, value: { revision: 1 } })))
    expect(created.map((result) => result.status)).toEqual([204, 204])
    expect((await request('island:a', 'POST', { expected: 1, value: { revision: 99 } })).status).toBe(400)
    expect((await request('island:a', 'POST', { expected: 1, value: { revision: 2 }, overlay: 'bad' })).status).toBe(400)
    expect((await request('island:a', 'POST', { expected: null, value: { revision: 1 } })).status).toBe(409)
    expect((await request('island:../outside', 'POST', {})).status).toBe(404)
  })
})
