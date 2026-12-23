'use strict';

const { getDatabase } = require('../db');
const { getOfflineSnapshot } = require('../offline');

async function getNodeTypes(db, transaction) {
    const snapshot = getOfflineSnapshot();
    if (snapshot) return snapshot.responses['/api/node-types'].node_types;
    const { NodeType } = (db || getDatabase()).models;
    return NodeType.findAll({ raw: true, ...(transaction && { transaction }) });
}

module.exports = { getNodeTypes };
