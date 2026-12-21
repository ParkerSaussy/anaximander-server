"use strict";

const express = require('express');
const { registerEndpoints } = require('./server/core');
const middlewares = require('./server/middlewares');
const endpoints = require('./server/endpoints');

const app = express();

app.use(...middlewares);
registerEndpoints(app, endpoints);

module.exports = app;
