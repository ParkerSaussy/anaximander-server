const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const nodes = require('../seed-data/node.json');
const instances = require('../seed-data/node-instance.json');
const types = require('../seed-data/node-type.json');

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
