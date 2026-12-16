"use strict";

const express = require('express');

const app = express();

app.use(express.json());

app.get('/', (req, res) => {
    res.send('Anaximander server is running');
});

app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
});

app.get('/api/test', (req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.json({ status: 'ok', message: 'Hello from Anaximander server' });
});

module.exports = app;
