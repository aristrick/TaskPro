import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { chatDariInitData } from '../../lib/telegramApp'

test('initData Mini App: tanda tangan sah diterima, palsu atau lama ditolak', () => {
  const d = `auth_date=1000\nuser={"id":7001}`
  const hash = createHmac('sha256', createHmac('sha256', 'WebAppData').update('T').digest()).update(d).digest('hex')
  const q = new URLSearchParams({ user: '{"id":7001}', auth_date: '1000', hash }).toString()
  assert.equal(chatDariInitData(q, 'T', 2000_000), 7001)
  assert.equal(chatDariInitData(q, 'lain', 2000_000), null)
  assert.equal(chatDariInitData(q.replace('7001', '7002'), 'T', 2000_000), null)
  assert.equal(chatDariInitData(q, 'T', 100_000_000), null)
})
