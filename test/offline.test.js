const assert = require('node:assert/strict');
const test = require('node:test');
const app = require('../app');
const { setDatabase } = require('../server/db');
const { setOfflineSnapshot } = require('../server/offline');
const { initializeData } = require('../server/initialize-data');
const snapshot = require('../offline/database.json');

test('offline snapshots accept optional direct IDs and reject malformed IDs', (t) => {
  t.after(() => setOfflineSnapshot(undefined));
  const copy = structuredClone(snapshot);
  const context = copy.responses['/api/contexts'].contexts[0];
  const route = `/api/contexts/${context.id}/views/${context.views[0].id}/instances`;
  copy.responses[route].direct_node_instance_ids = ['direct-node'];
  assert.doesNotThrow(() => setOfflineSnapshot(copy));
  copy.responses[route].direct_node_instance_ids = [null];
  assert.throws(() => setOfflineSnapshot(copy), /missing view/);
});

test('offline endpoints serve every exported route without touching the live database', async (t) => {
  const models = new Proxy({}, { get() { throw new Error('Offline requests must not access the database'); } });
  setDatabase({ models });
  const withDirectNode = structuredClone(snapshot);
  const firstContext = withDirectNode.responses['/api/contexts'].contexts[0];
  const directRoute = firstContext.views
    .map((view) => `/api/contexts/${firstContext.id}/views/${view.id}/instances`)
    .find((route) => withDirectNode.responses[route].node_instances.length);
  const firstNode = withDirectNode.responses[directRoute].node_instances[0];
  withDirectNode.responses[directRoute].direct_node_instance_ids = [firstNode.id];
  setOfflineSnapshot(withDirectNode);
  t.after(() => setOfflineSnapshot(undefined));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const [route, expected] of Object.entries(withDirectNode.responses)) {
    const response = await fetch(`${base}${route}`);
    assert.equal(response.status, 200, route);
    assert.deepEqual(typeof expected === 'string' ? await response.text() : await response.json(), expected, route);
  }
  const context = snapshot.responses['/api/contexts'].contexts[0];
  const outbreak = context.views.find((view) => view.name === 'Ōnin War - Outbreak');
  const outbreakRoute = `/api/contexts/${context.id}/views/${outbreak.id}/instances`;
  const outbreakData = await (await fetch(`${base}${outbreakRoute}`)).json();
  assert.ok(outbreakData.layer_instances.length);
  for (const layer of outbreakData.layer_instances) {
    // Clans without uploaded artwork have no icons at all.
    if (!layer.image_url && !layer.label_icon_url) continue;
    assert.ok(layer.label_icon_url, layer.name);
    assert.equal(layer.label_icon_url, layer.image_url.replace('/layers/', '/layers/no-background/'));
    assert.equal(layer.layer.label_icon_url, layer.layer.image_url.replace('/layers/', '/layers/no-background/'));
  }
  for (const [name, index] of [['Kaga Rebellion', 3], ['Meiō Incident', 4], ['Arrival of Firearms', 5]]) {
    const view = context.views.find((item) => item.name === name);
    assert.ok(view, name);
    assert.equal(view.index, index);
    const viewRoute = `/api/contexts/${context.id}/views/${view.id}/instances`;
    assert.deepEqual(await (await fetch(`${base}${viewRoute}`)).json(), {
      layer_instances: [], node_instances: [], direct_node_instance_ids: [],
    });
  }
  const route = `/api/contexts/${context.id}/views/${context.views[0].id}/instances`;
  const uppercaseRoute = `/api/contexts/${context.id.toUpperCase()}/views/${context.views[0].id.toUpperCase()}/instances`;
  assert.deepEqual(await (await fetch(`${base}${uppercaseRoute}`)).json(), withDirectNode.responses[route]);
  const missing = await fetch(`${base}/api/contexts/00000000-0000-0000-0000-000000000000/views/${context.views[0].id}/instances`);
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: 'View not found in context' });
  const invalid = await fetch(`${base}/api/contexts/invalid/views/invalid/instances`);
  assert.equal(invalid.status, 400);
  assert.deepEqual(await invalid.json(), { error: 'Context and view IDs must be UUIDs' });
});

test('startup checks the database, closes failed connections, and falls back explicitly', async (t) => {
  t.after(() => setOfflineSnapshot(undefined));
  const warnings = [];
  let closed = false;
  await initializeData({
    env: { DB_HOST: 'test', DB_PORT: '5432', DB_NAME: 'test', DB_USER: 'test', DB_KEY: 'test' },
    loadConfiguration: async () => {},
    createDatabase: () => ({
      ready: Promise.reject(new Error('Unavailable')),
      close: async () => { closed = true; },
    }),
    loadSnapshot: () => snapshot,
    log: { warn: (message) => warnings.push(message) },
  });
  assert.equal(closed, true);
  assert.equal(warnings.length, 2);
  assert.match(warnings[1], /Using offline database snapshot/);
  await initializeData({
    env: { ANAXIMANDER_OFFLINE: '1' },
    loadConfiguration: () => { throw new Error('Forced offline must not load credentials'); },
    loadSnapshot: () => snapshot,
    log: { warn() {} },
  });
  const fileEnv = {};
  let databaseCreated = false;
  await initializeData({
    env: fileEnv,
    loadConfiguration: async () => { fileEnv.ANAXIMANDER_OFFLINE = '1'; },
    createDatabase: () => { databaseCreated = true; throw new Error('Offline mode from .env must skip the database'); },
    loadSnapshot: () => snapshot,
    log: { warn() {} },
  });
  assert.equal(databaseCreated, false);
  await assert.rejects(initializeData({
    env: { ANAXIMANDER_OFFLINE: '1' }, loadSnapshot: () => ({}), log: { warn() {} },
  }), /Invalid offline snapshot/);
});

test('healthy startup uses live data instead of a previous offline selection', async (t) => {
  t.after(() => setOfflineSnapshot(undefined));
  setOfflineSnapshot(snapshot);
  await initializeData({
    env: { DB_HOST: 'test', DB_PORT: '5432', DB_NAME: 'test', DB_USER: 'test', DB_KEY: 'test' },
    loadConfiguration: async () => {},
    createDatabase: () => ({ ready: Promise.resolve(), models: {} }),
    loadSnapshot: () => { throw new Error('Healthy startup must not need the snapshot'); },
    log: { log() {} },
  });
  const { getServiceStatus } = require('../server/services/status');
  assert.deepEqual(getServiceStatus(), { status: 'ok' });
});
