const assert = require('node:assert/strict');
const test = require('node:test');
const express = require('express');
const { createEndpoint, registerEndpoints } = require('../server/core');
const { getDatabase, setDatabase } = require('../server/db');

test('registers endpoint definitions with ordered middleware and JSON parsing', async (t) => {
    const app = express();
    app.use(...require('../server/middlewares'));

    const positional = createEndpoint('POST', '/items',
        (req, res, next) => {
            req.steps = ['first'];
            next();
        },
        (req, res, next) => {
            req.steps.push('second');
            next();
        },
        (req, res) => res.json({ steps: req.steps, body: req.body }),
    );
    const options = createEndpoint({
        method: 'GET',
        route: '/items',
        middlewares: [(req, res, next) => {
            res.set('X-Endpoint-Middleware', 'applied');
            next();
        }],
        process: (req, res) => res.send('items'),
    });
    registerEndpoints(app, [positional, options]);

    const server = app.listen(0, '127.0.0.1');
    t.after(() => new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve())));
    await new Promise((resolve) => server.once('listening', resolve));
    const url = `http://127.0.0.1:${server.address().port}/items`;
    const preflight = await fetch(url, {
        method: 'OPTIONS',
        headers: {
            Origin: 'http://localhost:5173',
            'Access-Control-Request-Method': 'POST',
            'Access-Control-Request-Headers': 'content-type',
        },
    });
    assert.equal(preflight.status, 204);
    assert.ok(preflight.headers.get('access-control-allow-methods').split(', ').includes('POST'));
    assert.equal(preflight.headers.get('access-control-allow-headers'), 'content-type');
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
        body: JSON.stringify({ name: 'Kyoto' }),
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('access-control-allow-origin'), '*');
    assert.deepEqual(await response.json(), {
        steps: ['first', 'second'],
        body: { name: 'Kyoto' },
    });
    const getResponse = await fetch(url);
    assert.equal(getResponse.headers.get('x-endpoint-middleware'), 'applied');
    assert.equal(await getResponse.text(), 'items');
});

test('rejects invalid endpoints and duplicates before registering any routes', () => {
    const handler = (req, res) => res.send('ok');
    assert.throws(() => createEndpoint('invalid', '/path', handler), /method/);
    assert.throws(() => createEndpoint('get', 'path', handler), /route/);
    assert.throws(() => createEndpoint({ method: 'get', route: '/path' }), /handler/);
    assert.throws(() => createEndpoint({ method: 'get', route: '/path', middlewares: [null], process: handler }), /middlewares/);

    const app = express();
    const endpoint = createEndpoint('get', '/path', handler);
    assert.throws(() => registerEndpoints(app, [endpoint, endpoint]), /Duplicate endpoint/);
    assert.throws(() => registerEndpoints(app, [endpoint, { method: 'invalid' }]), /method/);
    assert.equal(app.router.stack.length, 0);
});

test('database accessor requires initialization and exposes the configured database', () => {
    assert.throws(() => getDatabase(), /not been initialized/);
    assert.throws(() => setDatabase({}), /provide models/);
    const database = { models: {} };
    setDatabase(database);
    assert.equal(getDatabase(), database);
});
