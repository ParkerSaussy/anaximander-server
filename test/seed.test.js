'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { Op } = require('sequelize');
const { SeedError, seedDatabase } = require('../lib/database/seed');

function fixture() {
    return {
        'context-type': [{ id: 1, slug: 'period', name: 'Period' }],
        context: [{ id: 1, slug: 'japan', name: 'Japan', context_type_id: 1, center_lat: 38.63 }],
        'view-type': [{ id: 1, slug: 'war', name: 'War' }],
        view: [{ id: 1, slug: 'view', name: 'View', view_type_id: 1, context_id: 1 }],
        'layer-type': [{ id: 1, slug: 'clan', name: 'Clan' }],
        layer: [{ id: 1, slug: 'clan-a', name: 'Clan A', color: '#123456', description: 'A clan', layer_type_id: 1 }],
        'layer-instance': [{ id: 1, slug: 'clan-a', name: 'Clan A', color: '#123456', layer_id: 1, view_id: 1, geojson: { type: 'FeatureCollection', features: [] } }],
        'node-type': [{ id: 1, slug: 'castle', name: 'Castle', icon_name: 'castle' }],
        node: [{ id: 1, slug: 'castle-a', name: 'Castle A', lat: 35, long: 135, size: 1, node_type_id: 1 }],
        'node-instance': [{ id: 1, slug: 'castle-a', name: 'Castle A', node_id: 1, alternate_spellings: ['Castle'] }],
        'layer-instance-node-instance': [{ layer_instance_id: 1, node_instance_id: 1 }],
    };
}

function fakeDatabase() {
    const names = ['ContextType', 'Context', 'ViewType', 'View', 'LayerType', 'Layer',
        'LayerInstance', 'NodeType', 'Node', 'NodeInstance'];
    const attributes = Object.fromEntries([
        'slug', 'name', 'context_type_id', 'center_lat', 'view_type_id', 'context_id',
        'layer_type_id', 'description_long', 'layer_id', 'view_id', 'geojson', 'color',
        'icon_name', 'lat', 'long', 'size', 'node_type_id', 'node_id', 'alternate_spellings',
    ].map((key) => [key, { type: { key: key === 'center_lat' ? 'FLOAT' : 'STRING' } }]));
    const models = {};
    for (const name of names) {
        models[name] = {
            name,
            rows: [],
            getAttributes: () => attributes,
            async findAll({ where }) {
                return this.rows.filter((row) => where.slug[Op.in].includes(row.slug));
            },
            async bulkCreate(rows) {
                for (const row of rows) this.rows.push({ ...structuredClone(row), id: `${name}-${this.rows.length + 1}` });
            },
        };
    }
    models.LayerInstanceNodeInstance = {
        rows: [],
        async findAll({ where }) {
            return this.rows.filter((row) => where[Op.or].some((pair) =>
                pair.layer_instance_id === row.layer_instance_id && pair.node_instance_id === row.node_instance_id));
        },
        async bulkCreate(rows) { this.rows.push(...structuredClone(rows)); },
    };
    return {
        models,
        sequelize: {
            async query() {},
            async transaction(options, callback) {
                const snapshot = Object.fromEntries(Object.entries(models).map(([name, model]) => [name, structuredClone(model.rows)]));
                try {
                    return await callback({});
                } catch (error) {
                    for (const [name, rows] of Object.entries(snapshot)) models[name].rows = rows;
                    throw error;
                }
            },
        },
    };
}

test('seeding maps references, preserves metadata and can be verified or repeated', async () => {
    const db = fakeDatabase();
    const data = fixture();
    const first = await seedDatabase(db, data);
    assert.deepEqual(first.Node, { created: 1, matched: 0 });
    assert.equal(db.models.Layer.rows[0].description_long, 'A clan');
    assert.equal(db.models.Layer.rows[0].color, data.layer[0].color);
    assert.equal(db.models.LayerInstance.rows[0].color, data['layer-instance'][0].color);
    assert.equal(db.models.Node.rows[0].node_type_id, db.models.NodeType.rows[0].id);
    assert.equal(db.models.View.rows[0].context_id, db.models.Context.rows[0].id);
    assert.deepEqual(db.models.LayerInstanceNodeInstance.rows[0], {
        layer_instance_id: db.models.LayerInstance.rows[0].id,
        node_instance_id: db.models.NodeInstance.rows[0].id,
    });

    assert.deepEqual(db.models.LayerInstance.rows[0].geojson, data['layer-instance'][0].geojson);
    db.models.Context.rows[0].center_lat = Math.fround(data.context[0].center_lat);
    const verified = await seedDatabase(db, data, { verifyOnly: true });
    assert.deepEqual(verified.Node, { created: 0, matched: 1 });
    const second = await seedDatabase(db, data);
    assert.deepEqual(second.LayerInstanceNodeInstance, { created: 0, matched: 1 });
    assert.equal(db.models.Node.rows.length, 1);
});

test('layer seeds have distinct hex colors inherited by their instances', () => {
    const layers = require('../seed-data/layer.json');
    const instances = require('../seed-data/layer-instance.json');
    const colors = new Map(layers.map((layer) => [layer.id, layer.color]));
    assert.equal(new Set(colors.values()).size, layers.length);
    for (const layer of layers) assert.match(layer.color, /^#[0-9a-f]{6}$/i, layer.slug);
    for (const instance of instances) assert.equal(instance.color, colors.get(instance.layer_id), instance.slug);
});

test('conflicts roll back earlier inserts instead of overwriting existing data', async () => {
    const db = fakeDatabase();
    const data = fixture();
    await seedDatabase(db, data);
    db.models.NodeInstance.rows[0].name = 'Existing edit';
    data.node.push({ id: 2, slug: 'castle-b', name: 'Castle B', lat: 35, long: 135, size: 1, node_type_id: 1 });
    await assert.rejects(seedDatabase(db, data), /NodeInstance castle-a differs in name/);
    assert.equal(db.models.Node.rows.length, 1);
    assert.equal(db.models.NodeInstance.rows[0].name, 'Existing edit');
});

test('invalid references, unrecognized fields, and missing verify-only records fail', async () => {
    const db = fakeDatabase();
    const data = fixture();
    await assert.rejects(seedDatabase(db, data, { verifyOnly: true }), /Missing 1 ContextType/);
    data.node[0].node_type_id = 99;
    await assert.rejects(seedDatabase(db, data), /Missing NodeType reference 99/);
    assert.equal(db.models.ContextType.rows.length, 0);
    data.node[0].node_type_id = 1;
    data.node[0].unexpected_field = 'not silently discarded';
    await assert.rejects(seedDatabase(db, data), SeedError);
    delete data.node[0].unexpected_field;
    data['layer-instance-node-instance'][0].unexpected_field = 'not silently discarded';
    await assert.rejects(seedDatabase(db, data), /Unknown layer-node seed field/);
});
