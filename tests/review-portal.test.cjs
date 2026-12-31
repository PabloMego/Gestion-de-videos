const { test } = require('node:test')
const assert = require('node:assert/strict')
const { REVIEW_PORTAL_URL, openReviewPortal } = require('../src/lib/reviewPortal.ts')

test('opens only the official HTTPS administration route, no client data or token', async () => {
  const calls = []
  await openReviewPortal(async url => { calls.push(url) })
  assert.deepEqual(calls, ['https://konostudio.vercel.app/admin/revisiones'])
  const url = new URL(REVIEW_PORTAL_URL)
  assert.equal(url.search, '')
  assert.equal(url.hash, '')
  assert.equal(url.username, '')
  assert.equal(url.password, '')
})

test('propagates failure to the UI without retries or unintended external navigation', async () => {
  let calls = 0
  await assert.rejects(openReviewPortal(async () => { calls++; throw new Error('test failure') }), /test failure/)
  assert.equal(calls, 1)
})
