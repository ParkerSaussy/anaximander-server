'use strict';

let snapshot;

function setOfflineSnapshot(value) {
    if (value !== undefined) {
        if (value.version !== 1 || !Number.isFinite(Date.parse(value.exportedAt))
            || value.responses?.['/health']?.data_source !== 'snapshot'
            || value.responses?.['/health']?.snapshot_exported_at !== value.exportedAt
            || !Array.isArray(value.responses?.['/api/contexts']?.contexts)
            || !Array.isArray(value.responses?.['/api/node-types']?.node_types)) {
            throw new Error('Invalid offline snapshot');
        }
        for (const context of value.responses['/api/contexts'].contexts) {
            for (const view of context.views) {
                const response = value.responses[`/api/contexts/${context.id}/views/${view.id}/instances`];
                if (!Array.isArray(response?.layer_instances) || !Array.isArray(response?.node_instances)
                    || (response.direct_node_instance_ids !== undefined
                        && (!Array.isArray(response.direct_node_instance_ids)
                            || response.direct_node_instance_ids.some((id) => typeof id !== 'string' || !id)))) {
                    throw new Error(`Offline snapshot is missing view ${view.id}`);
                }
            }
        }
    }
    snapshot = value;
}

function getOfflineSnapshot() {
    return snapshot;
}

module.exports = { setOfflineSnapshot, getOfflineSnapshot };
