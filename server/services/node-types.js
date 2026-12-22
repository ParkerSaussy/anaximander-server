'use strict';

const { getDatabase } = require('../db');

async function getNodeTypes() {
    const { NodeType } = getDatabase().models;
    return NodeType.findAll({ raw: true });
}

module.exports = { getNodeTypes };
