'use strict';

const { createEndpoint } = require('./endpoint');

function registerEndpoints(app, endpoints) {
    if (!Array.isArray(endpoints)) {
        throw new TypeError('Endpoints must be an array');
    }

    const definitions = endpoints.map((endpoint) => createEndpoint(endpoint));
    const keys = new Set();
    for (const endpoint of definitions) {
        const key = `${endpoint.method} ${endpoint.route}`;
        if (keys.has(key)) {
            throw new Error(`Duplicate endpoint: ${key}`);
        }
        keys.add(key);
    }

    for (const endpoint of definitions) {
        app[endpoint.method](endpoint.route, ...endpoint.middlewares, endpoint.process);
    }
    return app;
}

module.exports = { registerEndpoints };
