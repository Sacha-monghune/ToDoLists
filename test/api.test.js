const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const server = require('../server');

let base;
before(() => new Promise((r) => server.listen(0, () => { base = `http://localhost:${server.address().port}`; r(); })));
after(() => server.close());

test('GET /health returns ok', async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).status, 'ok');
});

test('todo lifecycle: create, list, toggle, delete', async () => {
  const created = await fetch(`${base}/todos`, { method: 'POST', body: JSON.stringify({ title: 'Buy milk' }) });
  assert.equal(created.status, 201);
  const { id } = await created.json();

  const list = await (await fetch(`${base}/todos`)).json();
  assert.ok(list.some((t) => t.id === id && t.title === 'Buy milk'));

  const toggled = await (await fetch(`${base}/todos/${id}`, { method: 'PATCH' })).json();
  assert.equal(toggled.done, true);

  assert.equal((await fetch(`${base}/todos/${id}`, { method: 'DELETE' })).status, 204);
  assert.equal((await fetch(`${base}/todos/${id}`, { method: 'DELETE' })).status, 404);
});

test('GET /metrics exposes Prometheus counters', async () => {
  const res = await fetch(`${base}/metrics`);
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.match(text, /http_requests_total\{method="GET",route="\/health",status="200"\} \d+/);
  assert.match(text, /todos_count \d+/);
});

test('POST /todos rejects missing title and bad JSON', async () => {
  assert.equal((await fetch(`${base}/todos`, { method: 'POST', body: '{}' })).status, 400);
  assert.equal((await fetch(`${base}/todos`, { method: 'POST', body: 'nope' })).status, 400);
});
