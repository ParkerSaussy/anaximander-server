'use strict';

const { createEndpoint } = require('../core');
const { getServiceStatus } = require('../services/status');

const root = createEndpoint('get', '/', (req, res) => {
    res.send('Anaximander server is running');
});

const health = createEndpoint('get', '/health', (req, res) => {
    res.json(getServiceStatus());
});

const test = createEndpoint('get', '/api/test', (req, res) => {
    res.json({ ...getServiceStatus(), message: 'Hello from Anaximander server' });
});

module.exports = [root, health, test];
