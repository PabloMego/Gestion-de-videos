const { test } = require('node:test')
const assert = require('node:assert/strict')
const { clickPackSlot, resizePack, syncPackApprovals, MAX_PACK_SIZE } = require('../src/lib/packProgress.ts')

const savedPack = { total: 4, completed: 3, paid: true }

test('a legacy pack immediately keeps its manual count and payment', () => {
  const reopened = JSON.parse(JSON.stringify(savedPack))
  assert.equal(reopened.completed, 3)
  assert.deepEqual(clickPackSlot(reopened, 4), { total: 4, completed: 4, paid: true })
  assert.deepEqual(reopened, savedPack)
})

test('clicking the last delivered slot undoes one; earlier or later slots set the count', () => {
  assert.deepEqual(clickPackSlot(savedPack, 3), { total: 4, completed: 2, paid: true })
  assert.deepEqual(clickPackSlot(savedPack, 1), { total: 4, completed: 1, paid: true })
  assert.deepEqual(clickPackSlot({ total: 4, completed: 1, paid: false }, 1), { total: 4, completed: 0, paid: false })
  assert.deepEqual(clickPackSlot(savedPack, 0), savedPack)
  assert.deepEqual(clickPackSlot(savedPack, 5), savedPack)
})

test('resizing never silently discards deliveries or changes payment', () => {
  assert.deepEqual(resizePack(savedPack, 5), { total: 5, completed: 3, paid: true })
  assert.deepEqual(resizePack(savedPack, 3), { total: 3, completed: 3, paid: true })
  assert.deepEqual(resizePack(savedPack, 2), savedPack)
  assert.deepEqual(resizePack(savedPack, MAX_PACK_SIZE + 1), savedPack)
})

test('linked project approvals do not get added to manual deliveries', () => {
  assert.deepEqual(syncPackApprovals(savedPack, 3), savedPack)
  assert.deepEqual(syncPackApprovals(savedPack, 4), { total: 4, completed: 4, paid: true })
  assert.deepEqual(syncPackApprovals(savedPack, 5), savedPack)
})
