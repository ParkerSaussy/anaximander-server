'use strict';

const express = require('express');

function allowCrossOrigin(req, res, next) {
    res.set('Access-Control-Allow-Origin', '*');

    if (req.method === 'OPTIONS' && req.get('Origin') && req.get('Access-Control-Request-Method')) {
        res.set('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS');
        res.vary('Access-Control-Request-Headers');
        const headers = req.get('Access-Control-Request-Headers');
        if (headers) res.set('Access-Control-Allow-Headers', headers);
        return res.sendStatus(204);
    }

    return next();
}

module.exports = [allowCrossOrigin, express.json()];
