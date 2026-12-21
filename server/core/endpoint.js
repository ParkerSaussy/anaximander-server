'use strict';

const METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options']);

function createEndpoint(methodOrOptions, route, ...handlers) {
    let method = methodOrOptions;
    let middlewares;
    let process;
    let name;
    let description;

    if (methodOrOptions && typeof methodOrOptions === 'object') {
        ({ method, route, middlewares = [], process, name, description } = methodOrOptions);
    } else {
        process = handlers.pop();
        middlewares = handlers;
    }

    if (typeof method !== 'string' || !METHODS.has(method.toLowerCase())) {
        throw new TypeError(`Invalid endpoint method: ${method}`);
    }
    if (typeof route !== 'string' || !route.startsWith('/')) {
        throw new TypeError('Endpoint route must be an absolute path');
    }
    if (!Array.isArray(middlewares) || middlewares.some((middleware) => typeof middleware !== 'function')) {
        throw new TypeError('Endpoint middlewares must be an array of functions');
    }
    if (typeof process !== 'function') {
        throw new TypeError('Endpoint handler must be a function');
    }

    return Object.freeze({
        method: method.toLowerCase(),
        route,
        name,
        description,
        middlewares: Object.freeze([...middlewares]),
        process,
    });
}

module.exports = { createEndpoint };
