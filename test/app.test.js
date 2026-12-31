const assert = require('node:assert/strict');
const test = require('node:test');
const app = require('../app');
const { setDatabase } = require('../server/db');

test('all endpoints permit cross-origin requests and preflights', async (t) => {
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
  assert.equal(health.headers.get('access-control-allow-origin'), '*');
  assert.deepEqual(await health.json(), { status: 'ok' });

  const root = await fetch(base, { headers: { Origin: 'https://other.example' } });
  assert.equal(root.headers.get('access-control-allow-origin'), '*');
  assert.equal(await root.text(), 'Anaximander server is running');

  const preflight = await fetch(`${base}/api/contexts`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'http://localhost:5173',
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'authorization,content-type',
    },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), '*');
  assert.ok(preflight.headers.get('access-control-allow-methods').split(', ').includes('GET'));
  assert.equal(preflight.headers.get('access-control-allow-headers'), 'authorization,content-type');
  assert.match(preflight.headers.get('vary'), /Access-Control-Request-Headers/i);
  assert.equal(preflight.headers.get('access-control-allow-credentials'), null);
  assert.equal(await preflight.text(), '');

  const options = await fetch(`${base}/api/test`, { method: 'OPTIONS' });
  assert.equal(options.status, 200);
  assert.match(options.headers.get('allow'), /GET/);

  const notFound = await fetch(`${base}/not-found`, { headers: { Origin: 'https://other.example' } });
  assert.equal(notFound.status, 404);
  assert.equal(notFound.headers.get('access-control-allow-origin'), '*');
});

test('contexts endpoint returns context fields and associated view summaries', async (t) => {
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
          detail_url: 'https://example.com/context',
          createdAt: timestamp, updatedAt: timestamp, context_type_id: 'private-association',
          Views: [
            { id: 'view-1', name: 'First', index: 0, timeframe: '1467 CE', description_long: 'First view', detail_url: 'https://example.com/view', slug: 'not-returned' },
            { id: 'view-2', name: 'Second', index: null, timeframe: null, description_long: null, detail_url: null, layers: [] },
          ],
        }),
        makeContext({
          id: 'context-2', name: 'Empty', slug: 'empty', time_range: null,
          description_long: null, detail_url: null, center_lat: null, center_lng: null, zoom: null,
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
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.deepEqual(await response.json(), {
    contexts: [
      {
        id: 'context-1', name: 'Japan', slug: 'japan', time_range: '1467',
        description_long: 'A period', center_lat: 38, center_lng: 137, zoom: 5,
        detail_url: 'https://example.com/context',
        createdAt: timestamp, updatedAt: timestamp,
        views: [
          { id: 'view-1', name: 'First', index: 0, timeframe: '1467 CE', description_long: 'First view', detail_url: 'https://example.com/view' },
          { id: 'view-2', name: 'Second', index: null, timeframe: null, description_long: null, detail_url: null },
        ],
      },
      {
        id: 'context-2', name: 'Empty', slug: 'empty', time_range: null,
        description_long: null, detail_url: null, center_lat: null, center_lng: null, zoom: null,
        createdAt: timestamp, updatedAt: timestamp, views: [],
      },
    ],
  });
  assert.deepEqual(options.include, [{
    association: 'Views',
    attributes: ['id', 'name', 'index', 'timeframe', 'description_long', 'detail_url'],
    required: false,
  }]);
  assert.ok(!options.attributes.includes('context_type_id'));

  contextModel.findAll = async () => [];
  assert.deepEqual(await (await fetch(url)).json(), { contexts: [] });

  const failure = new Error('database connection failure');
  contextModel.findAll = async () => { throw failure; };
  const log = t.mock.method(console, 'error', () => {});
  const errorResponse = await fetch(url, { headers: { Origin: 'http://localhost:5173' } });
  assert.equal(errorResponse.status, 500);
  assert.equal(errorResponse.headers.get('access-control-allow-origin'), '*');
  assert.deepEqual(await errorResponse.json(), { error: 'Failed to load contexts' });
  assert.equal(log.mock.calls.length, 1);
  assert.equal(log.mock.calls[0].arguments[1], failure);
});

test('node types endpoint returns all attributes and handles empty results and failures', async (t) => {
  const nodeTypes = [
    {
      id: 'type-1', slug: 'battle', name: 'Battle', description: 'A battle',
      icon_name: 'swords', createdAt: '2024-01-02T03:04:05.000Z', updatedAt: '2024-01-03T03:04:05.000Z',
    },
    {
      id: 'type-2', slug: 'other', name: 'Other', description: null,
      icon_name: null, createdAt: '2024-01-02T03:04:05.000Z', updatedAt: '2024-01-03T03:04:05.000Z',
    },
  ];
  let options;
  const nodeTypeModel = {
    findAll: async (query) => {
      options = query;
      return nodeTypes;
    },
  };
  setDatabase({ models: { NodeType: nodeTypeModel } });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve())));
  await new Promise((resolve) => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/node-types`;

  const response = await fetch(url, { headers: { Origin: 'http://localhost:5173' } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.deepEqual(await response.json(), { node_types: nodeTypes });
  assert.deepEqual(options, { raw: true });

  nodeTypeModel.findAll = async () => [];
  assert.deepEqual(await (await fetch(url)).json(), { node_types: [] });

  const failure = new Error('database connection failure');
  nodeTypeModel.findAll = async () => { throw failure; };
  const log = t.mock.method(console, 'error', () => {});
  const errorResponse = await fetch(url);
  assert.equal(errorResponse.status, 500);
  assert.deepEqual(await errorResponse.json(), { error: 'Failed to load node types' });
  assert.equal(log.mock.calls.length, 1);
  assert.equal(log.mock.calls[0].arguments[1], failure);
});

test('view instances are scoped to a context and retain layer-node links', async (t) => {
  const contextId = '00000000-0000-0000-0000-000000000001';
  const viewId = '00000000-0000-0000-0000-000000000002';
  const otherContextId = '00000000-0000-0000-0000-000000000003';
  const nodeType = { id: 'type-a', name: 'Fortification', icon_name: 'castle' };
  const nodeA = { id: 'node-a', name: 'A', node_id: 'base-a', Node: { id: 'base-a', lat: 38, long: 137, size: 2, NodeType: nodeType } };
  const nodeB = { id: 'node-b', name: 'B', node_id: 'base-b', Node: null };
  const nodeC = { id: 'node-c', name: 'C', node_id: 'base-c', Node: { id: 'base-c', lat: 39, long: 138, size: 1, NodeType: null } };
  const nodeD = { id: 'node-d', name: 'D', node_id: 'base-d', Node: { id: 'base-d', lat: 40, long: 139, size: 1, NodeType: null } };
  const baseLayer = { id: 'base-layer', label_icon_url: 'https://example.com/base.svg', geojson: { type: 'FeatureCollection', features: [] } };
  let queries = [];
  let directNodes = [nodeA, nodeD];
  let layers = [
    { id: 'layer-a', view_id: viewId, color: '#123456', label_icon_url: 'https://example.com/instance.svg', Layer: baseLayer, NodeInstances: [nodeA, nodeB, nodeC] },
    { id: 'layer-b', view_id: viewId, Layer: null, NodeInstances: [nodeA] },
    { id: 'layer-empty', view_id: viewId, Layer: null, NodeInstances: [] },
  ];
  const viewModel = {
    findOne: async (query) => {
      queries.push(query);
      if (query.where.id !== viewId || query.where.context_id !== contextId) return null;
      return {
        get: () => ({ LayerInstances: layers }),
        getNodeInstances: async () => directNodes.map((node) => ({ get: () => node })),
      };
    },
  };
  setDatabase({ models: { View: viewModel } });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve())));
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/contexts`;
  const url = `${base}/${contextId}/views/${viewId}/instances`;

  const response = await fetch(url, { headers: { Origin: 'http://localhost:5173' } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.deepEqual(await response.json(), {
    layer_instances: [
      { id: 'layer-a', view_id: viewId, color: '#123456', label_icon_url: 'https://example.com/instance.svg', layer: baseLayer, node_instance_ids: ['node-a', 'node-b', 'node-c'] },
      { id: 'layer-b', view_id: viewId, layer: null, node_instance_ids: ['node-a'] },
      { id: 'layer-empty', view_id: viewId, layer: null, node_instance_ids: [] },
    ],
    node_instances: [
      { id: 'node-a', name: 'A', node_id: 'base-a', node: { id: 'base-a', lat: 38, long: 137, size: 2, node_type: nodeType } },
      { id: 'node-b', name: 'B', node_id: 'base-b', node: null },
      { id: 'node-c', name: 'C', node_id: 'base-c', node: { id: 'base-c', lat: 39, long: 138, size: 1, node_type: null } },
      { id: 'node-d', name: 'D', node_id: 'base-d', node: { id: 'base-d', lat: 40, long: 139, size: 1, node_type: null } },
    ],
    direct_node_instance_ids: ['node-a', 'node-d'],
  });
  assert.deepEqual(queries[0], {
    attributes: ['id'],
    where: { id: viewId, context_id: contextId },
    include: [{
      association: 'LayerInstances',
      required: false,
      include: [
        { association: 'Layer', required: false },
        { association: 'NodeInstances', required: false, through: { attributes: [] }, include: [{ association: 'Node', required: false, include: [{ association: 'NodeType', required: false }] }] },
      ],
    }],
  });

  layers = [];
  const directOnly = await (await fetch(url)).json();
  assert.deepEqual(directOnly.layer_instances, []);
  assert.deepEqual(directOnly.node_instances.map((node) => node.id), ['node-a', 'node-d']);
  assert.deepEqual(directOnly.direct_node_instance_ids, ['node-a', 'node-d']);
  directNodes = [];
  assert.deepEqual(await (await fetch(url)).json(), { layer_instances: [], node_instances: [], direct_node_instance_ids: [] });
  const notFound = await fetch(`${base}/${otherContextId}/views/${viewId}/instances`);
  assert.equal(notFound.status, 404);
  assert.deepEqual(await notFound.json(), { error: 'View not found in context' });

  const count = queries.length;
  for (const invalidUrl of [`${base}/invalid/views/${viewId}/instances`, `${base}/${contextId}/views/invalid/instances`]) {
    const invalid = await fetch(invalidUrl);
    assert.equal(invalid.status, 400);
    assert.deepEqual(await invalid.json(), { error: 'Context and view IDs must be UUIDs' });
  }
  assert.equal(queries.length, count);

  const failure = new Error('database connection failure');
  viewModel.findOne = async () => { throw failure; };
  const log = t.mock.method(console, 'error', () => {});
  const errorResponse = await fetch(url);
  assert.equal(errorResponse.status, 500);
  assert.deepEqual(await errorResponse.json(), { error: 'Failed to load view instances' });
  assert.equal(log.mock.calls.length, 1);
  assert.equal(log.mock.calls[0].arguments[1], failure);
});
