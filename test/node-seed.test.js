const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const nodes = require('../seed-data/node.json');
const instances = require('../seed-data/node-instance.json');
const types = require('../seed-data/node-type.json');
const layerInstances = require('../seed-data/layer-instance.json');
const layerNodes = require('../seed-data/layer-instance-node-instance.json');

test('node types reference distinct icons in the installed Lucide set', () => {
    const iconDirectory = path.join(path.dirname(require.resolve('lucide-static/package.json')), 'icons');
    assert.equal(new Set(types.map((type) => type.icon_name)).size, types.length);
    for (const type of types) {
        assert.match(type.icon_name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, type.slug);
        assert.ok(fs.existsSync(path.join(iconDirectory, `${type.icon_name}.svg`)), type.slug);
    }
});

test('node seeds have valid references, locations, and unique identifiers', () => {
    const nodeIds = new Set(nodes.map((node) => node.id));
    const typeIds = new Set(types.map((type) => type.id));

    assert.equal(nodeIds.size, nodes.length);
    assert.equal(new Set(nodes.map((node) => node.slug)).size, nodes.length);
    assert.equal(new Set(instances.map((instance) => instance.id)).size, instances.length);
    assert.equal(new Set(instances.map((instance) => instance.slug)).size, instances.length);
    assert.equal(instances.length, nodes.length);
    assert.equal(new Set(instances.map((instance) => instance.node_id)).size, nodes.length);

    for (const node of nodes) {
        assert.ok(Number.isFinite(node.lat) && Math.abs(node.lat) <= 90, node.slug);
        assert.ok(Number.isFinite(node.long) && Math.abs(node.long) <= 180, node.slug);
        assert.ok(Number.isInteger(node.size) && node.size >= 1 && node.size <= 5, node.slug);
        assert.ok(node.node_type_id === null || typeIds.has(node.node_type_id), node.slug);
        assert.ok(node.name && node.description_long, node.slug);
    }

    for (const instance of instances) {
        assert.ok(nodeIds.has(instance.node_id), instance.slug);
        assert.ok(instance.name && instance.description_long, instance.slug);
        assert.ok(Array.isArray(instance.alternate_spellings), instance.slug);
    }
});

test('settlements, castles, and palaces use appropriate node types', () => {
    const typeBySlug = Object.fromEntries(types.map((type) => [type.slug, type.id]));
    assert.ok(typeBySlug.palace);
    for (const [slug, typeId] of [
        ['kyoto', typeBySlug.capital],
        ['sakai', typeBySlug['town-city-settlement']],
        ['kurokawa-castle', typeBySlug.fortification],
        ['hana-no-gosho', typeBySlug.palace],
        ['horikoshi-gosho', typeBySlug.palace],
    ]) {
        assert.equal(nodes.find((node) => node.slug === slug).node_type_id, typeId, slug);
    }
});

test('sites built after 1467 are not described as contemporary seats', () => {
    for (const slug of [
        'akutagawa-castle',
        'okishio-castle',
        'konomine-castle',
        'tsutsujigasaki-yakata',
        'nochiseyama-castle',
        'sannohe-castle',
        'uchi-castle-satsuma',
    ]) {
        const node = nodes.find((item) => item.slug === slug);
        const instance = instances.find((item) => item.node_id === node.id);
        assert.match(`${node.description_long} ${instance.description_long}`, /1467|1515|1519|1522|1539|1550/, slug);
    }
});

test('layer-node seeds reference existing instances without duplicate pairs', () => {
    const layerIds = new Set(layerInstances.map((layer) => layer.id));
    const nodeIds = new Set(instances.map((instance) => instance.id));
    const pairs = new Set();
    for (const link of layerNodes) {
        assert.ok(layerIds.has(link.layer_instance_id));
        assert.ok(nodeIds.has(link.node_instance_id));
        const key = `${link.layer_instance_id}:${link.node_instance_id}`;
        assert.ok(!pairs.has(key), `duplicate association ${key}`);
        pairs.add(key);
    }
});

test('1467 clan links exclude later sites and retain documented clan associations', () => {
    const nodeBySlug = Object.fromEntries(instances.map((instance) => [instance.slug, instance.id]));
    const layerBySlug = Object.fromEntries(layerInstances.map((layer) => [layer.slug, layer.id]));
    const hasLink = (clan, node) => layerNodes.some((link) =>
        link.layer_instance_id === layerBySlug[clan] && link.node_instance_id === nodeBySlug[node]);

    assert.ok(hasLink('ashikaga-clan', 'hana-no-gosho'));
    assert.ok(hasLink('yamana-clan', 'takeda-castle-tajima'));
    assert.ok(hasLink('takeda-clan', 'kanayama-castle-aki'));
    for (const slug of [
        'akutagawa-castle', 'okishio-castle', 'konomine-castle',
        'tsutsujigasaki-yakata', 'nochiseyama-castle', 'sannohe-castle',
        'uchi-castle-satsuma',
    ]) {
        assert.ok(nodeBySlug[slug], `missing node ${slug}`);
        assert.ok(!layerNodes.some((link) => link.node_instance_id === nodeBySlug[slug]), slug);
    }
});
