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
        layer: [{ id: 1, slug: 'clan-a', name: 'Clan A', color: '#123456', description: 'A clan', label_icon_url: 'https://example.com/base.svg', layer_type_id: 1 }],
        'layer-instance': [{ id: 1, slug: 'clan-a', name: 'Clan A', color: '#123456', label_icon_url: 'https://example.com/instance.svg', layer_id: 1, view_id: 1, geojson: { type: 'FeatureCollection', features: [] } }],
        'node-type': [{ id: 1, slug: 'castle', name: 'Castle', icon_name: 'castle' }],
        node: [{ id: 1, slug: 'castle-a', name: 'Castle A', lat: 35, long: 135, size: 1, node_type_id: 1 }],
        'node-instance': [{ id: 1, slug: 'castle-a', name: 'Castle A', node_id: 1, alternate_spellings: ['Castle'] }],
        'layer-instance-node-instance': [{ layer_instance_id: 1, node_instance_id: 1 }],
        'view-node-instance': [{ view_id: 1, node_instance_id: 1 }],
    };
}

function fakeDatabase() {
    const names = ['ContextType', 'Context', 'ViewType', 'View', 'LayerType', 'Layer',
        'LayerInstance', 'NodeType', 'Node', 'NodeInstance'];
    const attributes = Object.fromEntries([
        'slug', 'name', 'context_type_id', 'center_lat', 'view_type_id', 'context_id',
        'layer_type_id', 'description_long', 'layer_id', 'view_id', 'geojson', 'color', 'label_icon_url',
        'icon_name', 'lat', 'long', 'size', 'node_type_id', 'node_id', 'alternate_spellings',
        'parent_layer_instance_id', 'parent_node_type_id',
    ].map((key) => [key, { type: { key: key === 'center_lat' ? 'FLOAT' : 'STRING' } }]));
    attributes.startDate = { type: { key: 'DATE' } };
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
            async update(values, { where }) {
                Object.assign(this.rows.find((row) => row.id === where.id), values);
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
    models.ViewNodeInstance = {
        rows: [],
        async findAll({ where }) {
            return this.rows.filter((row) => where[Op.or].some((pair) =>
                pair.view_id === row.view_id && pair.node_instance_id === row.node_instance_id));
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

test('node type parents resolve seed IDs and reject invalid or conflicting links', async () => {
    const db = fakeDatabase();
    const data = fixture();
    data['node-type'].push({ id: 2, slug: 'place', name: 'Place' });
    data['node-type'][0].parent_node_type_id = 2;
    await seedDatabase(db, data);
    const child = db.models.NodeType.rows.find((row) => row.slug === 'castle');
    const parent = db.models.NodeType.rows.find((row) => row.slug === 'place');
    assert.equal(child.parent_node_type_id, parent.id);
    await seedDatabase(db, data, { verifyOnly: true });
    child.parent_node_type_id = 'wrong-parent';
    await assert.rejects(seedDatabase(db, data, { verifyOnly: true }), /differs in parent_node_type_id/);

    for (const invalid of [1, 99]) {
        const empty = fakeDatabase();
        data['node-type'][0].parent_node_type_id = invalid;
        await assert.rejects(seedDatabase(empty, data), /Invalid parent reference/);
        assert.equal(empty.models.NodeType.rows.length, 0);
    }
});

test('seeding maps references, preserves metadata and can be verified or repeated', async () => {
    const db = fakeDatabase();
    const data = fixture();
    const first = await seedDatabase(db, data);
    assert.deepEqual(first.Node, { created: 1, matched: 0 });
    assert.equal(db.models.Layer.rows[0].description_long, 'A clan');
    assert.equal(db.models.Layer.rows[0].color, data.layer[0].color);
    assert.equal(db.models.LayerInstance.rows[0].color, data['layer-instance'][0].color);
    assert.equal(db.models.Layer.rows[0].label_icon_url, data.layer[0].label_icon_url);
    assert.equal(db.models.LayerInstance.rows[0].label_icon_url, data['layer-instance'][0].label_icon_url);
    assert.equal(db.models.Node.rows[0].node_type_id, db.models.NodeType.rows[0].id);
    assert.equal(db.models.View.rows[0].context_id, db.models.Context.rows[0].id);
    assert.deepEqual(db.models.LayerInstanceNodeInstance.rows[0], {
        layer_instance_id: db.models.LayerInstance.rows[0].id,
        node_instance_id: db.models.NodeInstance.rows[0].id,
    });
    assert.deepEqual(db.models.ViewNodeInstance.rows[0], {
        view_id: db.models.View.rows[0].id,
        node_instance_id: db.models.NodeInstance.rows[0].id,
    });

    assert.deepEqual(db.models.LayerInstance.rows[0].geojson, data['layer-instance'][0].geojson);
    db.models.Context.rows[0].center_lat = Math.fround(data.context[0].center_lat);
    const verified = await seedDatabase(db, data, { verifyOnly: true });
    assert.deepEqual(verified.Node, { created: 0, matched: 1 });
    const second = await seedDatabase(db, data);
    assert.deepEqual(second.LayerInstanceNodeInstance, { created: 0, matched: 1 });
    assert.deepEqual(second.ViewNodeInstance, { created: 0, matched: 1 });
    assert.equal(db.models.Node.rows.length, 1);
});

test('layer instance parents are translated to database IDs and verified', async () => {
    const db = fakeDatabase();
    const data = fixture();
    const [parent] = data['layer-instance'];
    // The child comes first to show that order does not matter.
    data['layer-instance'].unshift({ ...parent, id: 2, slug: 'branch', parent_layer_instance_id: 1 });
    await seedDatabase(db, data);
    const [child, stored] = db.models.LayerInstance.rows;
    assert.equal(child.parent_layer_instance_id, stored.id);
    await seedDatabase(db, data, { verifyOnly: true });
    child.parent_layer_instance_id = null;
    await assert.rejects(seedDatabase(db, data), /differs in parent_layer_instance_id/);
    data['layer-instance'][0].parent_layer_instance_id = 99;
    await assert.rejects(seedDatabase(db, data), /Invalid parent reference/);
});

test('direct view links validate references, duplicates and verify-only state', async () => {
    const db = fakeDatabase();
    const data = fixture();
    data['view-node-instance'][0].unexpected = true;
    await assert.rejects(seedDatabase(db, data), /Unknown view-node seed field/);
    delete data['view-node-instance'][0].unexpected;
    data['view-node-instance'].push({ view_id: 1, node_instance_id: 1 });
    await assert.rejects(seedDatabase(db, data), /Duplicate view-node seed reference/);
    data['view-node-instance'].pop();
    data['view-node-instance'][0].view_id = 99;
    await assert.rejects(seedDatabase(db, data), /Missing view-node seed reference/);
    data['view-node-instance'][0].view_id = 1;
    await seedDatabase(db, data);
    db.models.ViewNodeInstance.rows.length = 0;
    await assert.rejects(seedDatabase(db, data, { verifyOnly: true }), /Missing 1 view-node seed links/);
});

test('layer seeds have distinct hex colors inherited by their instances', () => {
    const layers = require('../seed-data/layer.json');
    const instances = require('../seed-data/layer-instance.json');
    const colors = new Map(layers.map((layer) => [layer.id, layer.color]));
    assert.equal(new Set(colors.values()).size, layers.length);
    for (const layer of layers) assert.match(layer.color, /^#[0-9a-f]{6}$/i, layer.slug);
    for (const instance of instances) assert.equal(instance.color, colors.get(instance.layer_id), instance.slug);
});

test('Sengoku layer seeds and instances use the no-background image variant for labels', () => {
    const layers = require('../seed-data/layer.json');
    const instances = require('../seed-data/layer-instance.json');
    const views = require('../seed-data/view.json');
    const sengokuViews = new Set(views.filter((view) => view.context_id === 1).map((view) => view.id));
    const sengokuInstances = instances.filter((instance) => sengokuViews.has(instance.view_id));
    const byId = new Map(layers.map((layer) => [layer.id, layer]));
    assert.ok(sengokuInstances.length);
    for (const instance of sengokuInstances) {
        const layer = byId.get(instance.layer_id);
        assert.ok(layer, instance.slug);
        for (const record of [layer, instance]) {
            // Clans without uploaded artwork have neither image.
            if (record.image_url === null && record.label_icon_url === null) continue;
            assert.match(record.image_url, /^https:\/\/anaximander-images\.s3\.us-west-1\.amazonaws\.com\/layers\/[^/]+$/);
            assert.equal(record.label_icon_url, record.image_url.replace('/layers/', '/layers/no-background/'), record.slug);
        }
    }
});

test('layer image captions describe each image in one sentence and follow instance artwork', () => {
    const layers = require('../seed-data/layer.json');
    const instances = require('../seed-data/layer-instance.json');
    const byImage = new Map();
    for (const record of [...layers, ...instances]) {
        if (!record.image_url) {
            assert.equal(record.image_caption, null, record.slug);
            continue;
        }
        assert.match(record.image_caption, /^[^.!?\n]+\.$/, record.slug);
        if (byImage.has(record.image_url)) {
            assert.equal(record.image_caption, byImage.get(record.image_url), record.slug);
        } else {
            byImage.set(record.image_url, record.image_caption);
        }
    }
    const akita = instances.find((record) => record.slug === 'akita-clan-1600');
    const ando = layers.find((record) => record.slug === 'ando-clan');
    assert.notEqual(akita.image_url, ando.image_url);
    assert.notEqual(akita.image_caption, ando.image_caption);
});

test('expanded Sengoku descriptions provide substantial overviews and view-specific accounts', () => {
    const layers = require('../seed-data/layer.json');
    const instances = require('../seed-data/layer-instance.json');
    const byId = new Map(layers.map((layer) => [layer.id, layer]));
    for (const [records, key, maximum] of [
        [layers.filter((layer) => layer.id >= 76), 'description', 3],
        [instances.filter((instance) => instance.id >= 180), 'description_long', 4],
    ]) {
        for (const record of records) {
            const description = record[key];
            assert.ok(description.trim().split(/\s+/).length >= 100, record.slug);
            const paragraphs = description.split(/\n\s*\n/);
            assert.ok(paragraphs.length >= 2 && paragraphs.length <= maximum, record.slug);
            assert.doesNotMatch(description, /\b(?:layer|node|polygon|dataset|geojson)s?\b/i, record.slug);
            if (record.layer_id) {
                assert.notEqual(description, byId.get(record.layer_id).description, record.slug);
            }
        }
    }
});

test('clan descriptions distinguish historical overviews from the 1467 view', () => {
    const layers = require('../seed-data/layer.json');
    const instances = require('../seed-data/layer-instance.json');
    const views = require('../seed-data/view.json');
    const layersById = new Map(layers.map((layer) => [layer.id, layer]));
    const outbreak = views.find((view) => view.slug === 'onin-war-outbreak');
    for (const layer of layers) {
        const paragraphs = layer.description.split(/\n\s*\n/);
        assert.ok(paragraphs.length >= 2 && paragraphs.length <= 3, layer.slug);
        assert.ok(paragraphs.every((paragraph) => paragraph.trim()), layer.slug);
    }
    for (const instance of instances.filter((item) => item.view_id === outbreak.id)) {
        const layer = layersById.get(instance.layer_id);
        assert.ok(layer && instance.description_long.trim(), instance.slug);
        assert.notEqual(instance.description_long, layer.description, instance.slug);
        for (const year of instance.description_long.matchAll(/\b(?:1[5-9]\d{2}|14[7-9]\d|146[8-9])\b/g)) {
            assert.fail(`${instance.slug} contains post-1467 date ${year[0]}`);
        }
    }
});

test('later Sengoku instances stop at their view date and nest within one view', () => {
    const instances = require('../seed-data/layer-instance.json');
    const byId = new Map(instances.map((instance) => [instance.id, instance]));
    const lastYear = {
        'onin-war-aftermath': 1477, 'kaga-rebellion': 1488, 'meio-incident': 1493, 'arrival-of-firearms': 1543,
        'battle-of-okehazama': 1560, 'battle-of-nagashino': 1575, 'battle-of-sekigahara': 1600, 'siege-of-osaka': 1615,
    };
    for (const view of require('../seed-data/view.json').filter((item) => lastYear[item.slug])) {
        const own = instances.filter((instance) => instance.view_id === view.id);
        assert.ok(own.length, view.slug);
        for (const instance of own) {
            const years = instance.description_long.match(/\b1[4-9]\d{2}\b/g) || [];
            assert.ok(years.every((year) => Number(year) <= lastYear[view.slug]), instance.slug);
        }
    }
    for (const instance of instances.filter((item) => item.parent_layer_instance_id)) {
        assert.equal(byId.get(instance.parent_layer_instance_id)?.view_id, instance.view_id, instance.slug);
    }
});

test('clan branches refer to their family anchor in the same view', () => {
    const instances = require('../seed-data/layer-instance.json');
    const bySlug = new Map(instances.map((instance) => [instance.slug, instance]));
    const parents = {
        'horigoe-kubo': 'ashikaga-clan',
        'horigoe-kubo-1477': 'ashikaga-clan-1477',
        'takeda-clan-kazusa': 'takeda-clan',
        'takeda-clan-wakasa': 'takeda-clan',
        'takeda-clan-aki': 'takeda-clan-wakasa',
        'takeda-clan-kazusa-1477': 'takeda-clan-kai-1477',
        'takeda-clan-wakasa-1477': 'takeda-clan-kai-1477',
        'takeda-clan-aki-1477': 'takeda-clan-wakasa-1477',
        'uesugi-clan': 'uesugi-clan-yamanouchi',
        'uesugi-clan-echigo': 'uesugi-clan-yamanouchi',
        'uesugi-clan-ogigayatsu-1477': 'uesugi-clan-yamanouchi-1477',
        'uesugi-clan-echigo-1477': 'uesugi-clan-yamanouchi-1477',
        'hatakeyama-clan-noto': 'hatakeyama-clan',
        'hatakeyama-clan-yoshinari': 'hatakeyama-clan',
        'hatakeyama-clan-noto-1477': 'hatakeyama-clan-masanaga-1477',
        'hatakeyama-clan-yoshinari-1477': 'hatakeyama-clan-masanaga-1477',
        'hosokawa-clan-awa': 'hosokawa-clan',
        'hosokawa-clan-awa-1477': 'hosokawa-clan-1477',
        'tokugawa-clan-sunpu-1614': 'tokugawa-shogunate-1614',
        'tokugawa-clan-owari-1614': 'tokugawa-shogunate-1614',
        'tokugawa-clan-mito-1614': 'tokugawa-shogunate-1614',
        'matsudaira-clan-echizen-1614': 'tokugawa-shogunate-1614',
        'matsudaira-clan-takada-1614': 'tokugawa-shogunate-1614',
        'date-clan-uwajima-1614': 'date-clan-1614',
        'uesugi-clan-ogigayatsu-1487': 'uesugi-clan-yamanouchi-1487',
        'uesugi-clan-echigo-1487': 'uesugi-clan-yamanouchi-1487',
        'hatakeyama-clan-noto-1487': 'hatakeyama-clan-masanaga-1487',
        'hatakeyama-clan-yoshinari-1487': 'hatakeyama-clan-masanaga-1487',
        'ogasawara-clan-matsuo-1487': 'ogasawara-clan-fuchu-1487',
        'koga-kubo-1487': 'ashikaga-clan-1487',
        'uesugi-clan-ogigayatsu-1493': 'uesugi-clan-yamanouchi-1493',
        'uesugi-clan-echigo-1493': 'uesugi-clan-yamanouchi-1493',
        'hatakeyama-clan-noto-1493': 'hatakeyama-clan-masanaga-1493',
        'hatakeyama-clan-yoshinari-1493': 'hatakeyama-clan-masanaga-1493',
        'ogasawara-clan-matsuo-1493': 'ogasawara-clan-fuchu-1493',
        'uesugi-clan-ogigayatsu-1543': 'uesugi-clan-yamanouchi-1543',
        'hatakeyama-clan-noto-1543': 'hatakeyama-clan-masanaga-1543',
        'oda-clan-iwakura-1543': 'oda-clan-danjo-1543',
        'koga-kubo-1543': 'ashikaga-clan-1543',
        'hatakeyama-clan-noto-1560': 'hatakeyama-clan-masanaga-1560',
        'miyoshi-clan-sogo-1575': 'miyoshi-clan-awa-1575',
        'miyoshi-clan-atagi-1575': 'miyoshi-clan-awa-1575',
    };
    for (const [childSlug, parentSlug] of Object.entries(parents)) {
        const child = bySlug.get(childSlug);
        const parent = bySlug.get(parentSlug);
        assert.ok(child && parent, `${childSlug} -> ${parentSlug}`);
        assert.equal(child.parent_layer_instance_id, parent.id, childSlug);
        assert.equal(child.view_id, parent.view_id, childSlug);
        assert.equal(child.layer_id, parent.layer_id, childSlug);
    }
});

test('multiple instances of a clan form a single family tree within each view', () => {
    const instances = require('../seed-data/layer-instance.json');
    const excluded = new Set(require('../seed-data/layer.json')
        .filter((layer) => ['minor-daimyo', 'ikko-ikki'].includes(layer.slug))
        .map((layer) => layer.id));
    const groups = new Map();
    for (const instance of instances) {
        if (excluded.has(instance.layer_id)) continue;
        const key = `${instance.view_id}/${instance.layer_id}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(instance);
    }
    for (const [key, group] of groups) {
        if (group.length < 2) continue;
        const byId = new Map(group.map((instance) => [instance.id, instance]));
        assert.equal(group.filter((instance) => instance.parent_layer_instance_id == null).length, 1, key);
        for (const instance of group) {
            const seen = new Set();
            let current = instance;
            while (current.parent_layer_instance_id != null) {
                assert.ok(!seen.has(current.id), `Cycle in ${key} at ${current.slug}`);
                seen.add(current.id);
                const parentId = current.parent_layer_instance_id;
                current = byId.get(parentId);
                assert.ok(current, `Missing parent ${parentId} in ${key}`);
            }
        }
    }
});

test('node instances do not repeat their parent node descriptions', () => {
    const nodes = new Map(require('../seed-data/node.json').map((node) => [node.id, node]));
    const instances = require('../seed-data/node-instance.json');
    const normalize = (text) => text.toLocaleLowerCase().replace(/\s+/g, ' ').trim();
    for (const instance of instances) {
        const node = nodes.get(instance.node_id);
        assert.ok(node, instance.slug);
        if (!node.description_long || !instance.description_long) continue;
        const description = normalize(instance.description_long);
        for (const sentence of node.description_long.split(/(?<=[.!?])\s+/)) {
            const text = normalize(sentence);
            if (text.length >= 45) assert.ok(!description.includes(text), instance.slug);
        }
    }
});

test('battle node instances link directly to a view rather than through layers', () => {
    const [types, nodes, instances, layerLinks, viewLinks] = [
        'node-type', 'node', 'node-instance', 'layer-instance-node-instance', 'view-node-instance',
    ].map((file) => require(`../seed-data/${file}.json`));
    const battleType = types.find((type) => type.slug === 'battle').id;
    const battleNodes = new Set(nodes.filter((node) => node.node_type_id === battleType).map((node) => node.id));
    for (const instance of instances.filter((item) => battleNodes.has(item.node_id))) {
        assert.ok(viewLinks.some((link) => link.node_instance_id === instance.id), instance.slug);
        assert.ok(!layerLinks.some((link) => link.node_instance_id === instance.id), instance.slug);
    }
});

test('view descriptions provide substantial event context in three or four paragraphs', () => {
    const views = require('../seed-data/view.json');
    for (const view of views) {
        const paragraphs = view.description_long.split(/\n\s*\n/);
        assert.ok(paragraphs.length >= 3 && paragraphs.length <= 4, view.slug);
        assert.ok(paragraphs.every((paragraph) => paragraph.trim().length >= 100), view.slug);
    }
});

test('new Sengoku views are ordered chronologically and describe their events', () => {
    const views = require('../seed-data/view.json');
    const ordered = [...views].sort((a, b) => a.index - b.index);
    assert.deepEqual(ordered.map((view) => view.index), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    assert.deepEqual(ordered.slice(1, 6).map((view) => view.slug), [
        'onin-war-aftermath', 'kaga-rebellion', 'meio-incident',
        'arrival-of-firearms', 'battle-of-okehazama',
    ]);
    const rebellion = ordered[2];
    for (const view of ordered.slice(2, 5)) {
        assert.equal(view.context_id, ordered[1].context_id);
        assert.equal(view.view_type_id, ordered[1].view_type_id);
    }
    assert.match(rebellion.timeframe, /1487.*1488/);
    assert.match(rebellion.description_long, /1488.*Takao Castle/);
    assert.equal(ordered[3].timeframe, '1493 CE');
    assert.match(ordered[3].description_long, /Hosokawa Masamoto/);
    assert.equal(ordered[4].timeframe, '1543 CE');
    assert.match(ordered[4].description_long, /Tanegashima Tokitaka/);
});

test('seeded date strings match stored dates and detect changed dates', async () => {
    const db = fakeDatabase();
    const data = fixture();
    data.node[0].startDate = '1467-01-01T00:00:00Z';
    await seedDatabase(db, data);
    db.models.Node.rows[0].startDate = new Date('1467-01-01T00:00:00Z');
    await seedDatabase(db, data, { verifyOnly: true });
    db.models.Node.rows[0].startDate = new Date('1468-01-01T00:00:00Z');
    await assert.rejects(seedDatabase(db, data), /differs in startDate/);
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
