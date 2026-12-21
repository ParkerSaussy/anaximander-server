'use strict';

let database;

function setDatabase(value) {
    if (!value || typeof value !== 'object' || !value.models || typeof value.models !== 'object') {
        throw new TypeError('Database must provide models');
    }
    database = value;
}

function getDatabase() {
    if (!database) {
        throw new Error('Database has not been initialized');
    }
    return database;
}

module.exports = { setDatabase, getDatabase };
