'use strict';

const system = require('./system');
const contexts = require('./contexts');
const views = require('./views');
const nodeTypes = require('./node-types');

module.exports = [...system, ...contexts, ...views, ...nodeTypes];
