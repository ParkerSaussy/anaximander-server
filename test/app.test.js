const assert = require('node:assert/strict');
const test = require('node:test');
const app = require('../app');

test('test endpoint can be read by a browser on another origin', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve())));
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  const response = await fetch(`${base}/api/test`, {
    headers: { Origin: 'http://localhost:5173' },
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.deepEqual(await response.json(), {
    status: 'ok',
    message: 'Hello from Anaximander server',
  });

  const health = await fetch(`${base}/health`, {
    headers: { Origin: 'http://localhost:5173' },
  });
  assert.equal(health.status, 200);
  assert.equal(health.headers.get('access-control-allow-origin'), null);
  assert.deepEqual(await health.json(), { status: 'ok' });

  const root = await fetch(base);
  assert.equal(await root.text(), 'Anaximander server is running');
});
