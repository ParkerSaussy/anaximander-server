'use strict';

const system = require('./system');
const contexts = require('./contexts');

module.exports = [...system, ...contexts];
