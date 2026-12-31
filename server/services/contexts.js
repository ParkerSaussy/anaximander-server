'use strict';

const { getDatabase } = require('../db');
const { getOfflineSnapshot } = require('../offline');

const contextFields = [
    'id', 'name', 'slug', 'time_range', 'description_long', 'detail_url',
    'center_lat', 'center_lng', 'zoom', 'createdAt', 'updatedAt',
];
const viewFields = ['id', 'name', 'index', 'timeframe', 'description_long', 'detail_url'];

async function getContexts(db, transaction) {
    const snapshot = getOfflineSnapshot();
    if (snapshot) return snapshot.responses['/api/contexts'].contexts;
    const { Context } = (db || getDatabase()).models;
    const contexts = await Context.findAll({
        attributes: contextFields,
        include: [{
            association: 'Views',
            attributes: viewFields,
            required: false,
        }],
        ...(transaction && { transaction }),
    });

    return contexts.map((context) => {
        const plain = context.get({ plain: true });
        return {
            ...Object.fromEntries(contextFields.map((field) => [field, plain[field]])),
            views: plain.Views.map((view) => Object.fromEntries(viewFields.map((field) => [field, view[field]]))),
        };
    });
}

module.exports = { getContexts };
