// Verifie le comportement du client API du navigateur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from '../../public/js/services/api.js';

test('API client lets the browser set the multipart boundary for uploads', async (t) => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    calls.push({ path, options });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  });
  const body = new FormData();
  body.append('kind', 'image');
  await api('/api/admin/uploads', { method: 'POST', body });
  await api('/api/admin/content', { method: 'PUT', body: '{}' });
  assert.equal(calls[0].options.body, body);
  assert.equal(calls[0].options.headers.has('Content-Type'), false);
  assert.equal(calls[1].options.headers.get('Content-Type'), 'application/json');
});
