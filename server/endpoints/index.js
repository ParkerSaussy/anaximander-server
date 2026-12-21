'use strict';

const system = require('./system');
const contexts = require('./contexts');
const views = require('./views');

module.exports = [...system, ...contexts, ...views];
