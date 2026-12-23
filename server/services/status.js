'use strict';

const { getOfflineSnapshot } = require('../offline');

function getServiceStatus() {
    const snapshot = getOfflineSnapshot();
    if (snapshot) return snapshot.responses['/health'];
    return { status: 'ok' };
}

module.exports = { getServiceStatus };
