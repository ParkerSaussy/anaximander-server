const assert = require('node:assert/strict');
const test = require('node:test');
const app = require('../app');
const { setDatabase } = require('../server/db');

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

test('contexts endpoint returns context fields and only associated view IDs', async (t) => {
  const timestamp = '2024-01-02T03:04:05.000Z';
  const makeContext = (values) => ({ get: () => values });
  let options;
  const contextModel = {
    findAll: async (query) => {
      options = query;
      return [
        makeContext({
          id: 'context-1', name: 'Japan', slug: 'japan', time_range: '1467',
          description_long: 'A period', center_lat: 38, center_lng: 137, zoom: 5,
          createdAt: timestamp, updatedAt: timestamp, context_type_id: 'private-association',
          Views: [{ id: 'view-1', name: 'Not returned' }, { id: 'view-2', layers: [] }],
        }),
        makeContext({
          id: 'context-2', name: 'Empty', slug: 'empty', time_range: null,
          description_long: null, center_lat: null, center_lng: null, zoom: null,
          createdAt: timestamp, updatedAt: timestamp, Views: [],
        }),
      ];
    },
  };
  setDatabase({ models: { Context: contextModel } });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve())));
  await new Promise((resolve) => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/contexts`;

  const response = await fetch(url, { headers: { Origin: 'http://localhost:5173' } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  assert.deepEqual(await response.json(), {
    contexts: [
      {
        id: 'context-1', name: 'Japan', slug: 'japan', time_range: '1467',
        description_long: 'A period', center_lat: 38, center_lng: 137, zoom: 5,
        createdAt: timestamp, updatedAt: timestamp, views: [{ id: 'view-1' }, { id: 'view-2' }],
      },
      {
        id: 'context-2', name: 'Empty', slug: 'empty', time_range: null,
        description_long: null, center_lat: null, center_lng: null, zoom: null,
        createdAt: timestamp, updatedAt: timestamp, views: [],
      },
    ],
  });
  assert.deepEqual(options.include, [{ association: 'Views', attributes: ['id'], required: false }]);
  assert.ok(!options.attributes.includes('context_type_id'));

  contextModel.findAll = async () => [];
  assert.deepEqual(await (await fetch(url)).json(), { contexts: [] });

  const failure = new Error('database connection failure');
  contextModel.findAll = async () => { throw failure; };
  const log = t.mock.method(console, 'error', () => {});
  const errorResponse = await fetch(url);
  assert.equal(errorResponse.status, 500);
  assert.deepEqual(await errorResponse.json(), { error: 'Failed to load contexts' });
  assert.equal(log.mock.calls.length, 1);
  assert.equal(log.mock.calls[0].arguments[1], failure);
});
