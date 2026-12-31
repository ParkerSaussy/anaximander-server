const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const nodes = require('../seed-data/node.json');
const instances = require('../seed-data/node-instance.json');
const types = require('../seed-data/node-type.json');
const layerInstances = require('../seed-data/layer-instance.json');
const layerNodes = require('../seed-data/layer-instance-node-instance.json');
const viewNodes = require('../seed-data/view-node-instance.json');

test('node types reference distinct Lucide icons or HTTPS image URLs', () => {
    const iconDirectory = path.join(path.dirname(require.resolve('lucide-static/package.json')), 'icons');
    assert.equal(new Set(types.map((type) => type.icon_name)).size, types.length);
    for (const type of types) {
        if (type.icon_name.startsWith('https://')) {
            assert.equal(new URL(type.icon_name).protocol, 'https:', type.slug);
            continue;
        }
        assert.match(type.icon_name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, type.slug);
        assert.ok(fs.existsSync(path.join(iconDirectory, `${type.icon_name}.svg`)), type.slug);
    }
});

test('Japanese castles inherit Fortification and replace its direct node assignments', () => {
    const parent = types.find((type) => type.slug === 'fortification');
    const castle = types.find((type) => type.slug === 'japanese-castle');
    assert.ok(castle);
    assert.equal(castle.parent_node_type_id, parent.id);
    assert.ok(!nodes.some((node) => node.node_type_id === parent.id));
    assert.ok(nodes.some((node) => node.node_type_id === castle.id));
});

test('node seeds have valid references, locations, and unique identifiers', () => {
    const nodeIds = new Set(nodes.map((node) => node.id));
    const typeIds = new Set(types.map((type) => type.id));

    assert.equal(nodeIds.size, nodes.length);
    assert.equal(new Set(nodes.map((node) => node.slug)).size, nodes.length);
    assert.equal(new Set(instances.map((instance) => instance.id)).size, instances.length);
    assert.equal(new Set(instances.map((instance) => instance.slug)).size, instances.length);

    for (const node of nodes) {
        assert.ok(Number.isFinite(node.lat) && Math.abs(node.lat) <= 90, node.slug);
        assert.ok(Number.isFinite(node.long) && Math.abs(node.long) <= 180, node.slug);
        assert.ok(Number.isInteger(node.size) && node.size >= 1 && node.size <= 5, node.slug);
        assert.ok(node.node_type_id === null || typeIds.has(node.node_type_id), node.slug);
        assert.ok(node.name && node.description_long, node.slug);
    }

    for (const instance of instances) {
        assert.ok(nodeIds.has(instance.node_id), instance.slug);
        assert.ok(instance.name && instance.description_long !== '', instance.slug);
        assert.ok(Array.isArray(instance.alternate_spellings), instance.slug);
    }
});

test('first Kantō castle phase distinguishes namesakes and uses supported 1575 associations', () => {
    const castleType = types.find((type) => type.slug === 'japanese-castle');
    const expectedClans = {
        'oshi-castle-musashi': 'hojo-clan-1575',
        'hachigata-castle-musashi': 'hojo-clan-1575',
        'iwatsuki-castle-musashi': 'hojo-clan-1575',
        'matsuyama-castle-musashi': 'hojo-clan-1575',
        'minowa-castle-kozuke': 'takeda-clan-kai-1575',
        'kanayama-castle-kozuke': 'hojo-clan-1575',
        'numata-castle-kozuke': null,
        'umayabashi-castle-kozuke': null,
    };
    for (const [slug, clan] of Object.entries(expectedClans)) {
        const node = nodes.find((item) => item.slug === slug);
        assert.ok(node, slug);
        assert.equal(node.node_type_id, castleType.id, slug);
        const instance = instances.find((item) => item.node_id === node.id);
        assert.ok(instance, slug);
        assert.match(instance.description_long, /\b1575\b/, slug);
        assert.notEqual(instance.description_long, node.description_long, slug);
        const years = instance.description_long.match(/\b1[4-9]\d{2}\b/g) || [];
        assert.ok(years.every((year) => Number(year) <= 1575), slug);
        const clanLinks = layerNodes.filter((link) => link.node_instance_id === instance.id);
        const directLinks = viewNodes.filter((link) => link.node_instance_id === instance.id);
        if (clan) {
            const layer = layerInstances.find((item) => item.slug === clan);
            assert.equal(layer.view_id, 4, slug);
            assert.deepEqual(clanLinks, [{ layer_instance_id: layer.id, node_instance_id: instance.id }], slug);
            assert.deepEqual(directLinks, [], slug);
        } else {
            assert.deepEqual(clanLinks, [], slug);
            assert.deepEqual(directLinks, [{ view_id: 4, node_instance_id: instance.id }], slug);
        }
    }
    const kanayama = nodes.find((node) => node.slug === 'kanayama-castle-kozuke');
    const akiKanayama = nodes.find((node) => node.slug === 'kanayama-castle-aki');
    assert.notEqual(kanayama.id, akiKanayama.id);
    assert.ok(Math.abs(kanayama.long - akiKanayama.long) > 1);
    for (const slug of ['hachioji-castle-musashi', 'nagurumi-castle-kozuke']) {
        const node = nodes.find((item) => item.slug === slug);
        assert.ok(node, slug);
        assert.equal(node.node_type_id, castleType.id, slug);
        assert.ok(!instances.some((item) => item.node_id === node.id), slug);
    }
});

test('settlements, castles, and palaces use appropriate node types', () => {
    const typeBySlug = Object.fromEntries(types.map((type) => [type.slug, type.id]));
    assert.ok(typeBySlug.palace);
    for (const [slug, typeId] of [
        ['kyoto', typeBySlug.capital],
        ['sakai', typeBySlug['town-city-settlement']],
        ['kurokawa-castle', typeBySlug['japanese-castle']],
        ['hana-no-gosho', typeBySlug.palace],
        ['horikoshi-gosho', typeBySlug.palace],
    ]) {
        assert.equal(nodes.find((node) => node.slug === slug).node_type_id, typeId, slug);
    }
});

test('later castle phases preserve changes of ownership across separate view instances', () => {
    for (const [slug, year, clan] of [
        ['fukashi-castle-shinano', 1543, 'ogasawara-clan-fuchu-1543'],
        ['fukashi-castle-shinano', 1575, 'takeda-clan-kai-1575'],
        ['matsukura-castle-etchu', 1560, 'shiina-clan-1560'],
        ['matsukura-castle-etchu', 1575, 'uesugi-clan-1575'],
        ['ueda-castle-shinano', 1600, 'sanada-clan-1600'],
        ['tateyama-castle-awa', 1600, 'satomi-clan-1600'],
    ]) {
        const node = nodes.find((item) => item.slug === slug);
        const instance = instances.find((item) => item.slug === `${slug}-${year}`);
        const layer = layerInstances.find((item) => item.slug === clan);
        assert.ok(node && instance && layer, `${slug}-${year}`);
        assert.equal(instance.node_id, node.id, slug);
        assert.deepEqual(layerNodes.filter((link) => link.node_instance_id === instance.id),
            [{ layer_instance_id: layer.id, node_instance_id: instance.id }], slug);
        assert.ok(!viewNodes.some((link) => link.node_instance_id === instance.id), slug);
        assert.match(instance.description_long, new RegExp(`\\b${year}\\b`), slug);
        assert.notEqual(instance.description_long, node.description_long, slug);
    }
    for (const year of [1560, 1575]) {
        const instance = instances.find((item) => item.slug === `kanazawa-castle-kaga-${year}`);
        assert.ok(instance);
        assert.equal(instance.name, 'Oyama Gobō');
        assert.ok(instance.description_long.includes('Hongan-ji'));
    }
});

test('later castle phases distinguish namesakes, local houses, and late foundations', () => {
    const awa = nodes.find((node) => node.slug === 'tateyama-castle-awa');
    const yonezawa = nodes.find((node) => node.slug === 'tateyama-castle-yonezawa');
    assert.ok(awa && yonezawa);
    assert.notEqual(awa.id, yonezawa.id);
    assert.ok(Math.abs(awa.lat - yonezawa.lat) > 1);
    const castle = nodes.find((node) => node.slug === 'fukashi-castle-shinano');
    const settlement = nodes.find((node) => node.slug === 'fukashi-shinano');
    assert.ok(castle && settlement);
    assert.notEqual(castle.id, settlement.id);
    assert.notEqual(castle.node_type_id, settlement.node_type_id);
    for (const [slug, allowedYears] of [
        ['ueda-castle-shinano', [1600]],
        ['tateyama-castle-awa', [1600]],
        ['shinpu-castle-kai', []],
        ['katsurao-castle-shinano', [1543]],
        ['uehara-castle-shinano', [1543]],
    ]) {
        const node = nodes.find((item) => item.slug === slug);
        assert.ok(node, slug);
        assert.deepEqual(instances.filter((item) => item.node_id === node.id)
            .map((item) => Number(item.slug.slice(-4))).sort(), allowedYears, slug);
    }
    for (const slug of [
        'oda-castle-hitachi-1560',
        'karasawayama-castle-shimotsuke-1560',
        'karasawayama-castle-shimotsuke-1575',
        'konodai-castle-shimosa-1560',
    ]) {
        const instance = instances.find((item) => item.slug === slug);
        assert.ok(instance, slug);
        assert.ok(!layerNodes.some((link) => link.node_instance_id === instance.id), slug);
        assert.equal(viewNodes.filter((link) => link.node_instance_id === instance.id).length, 1, slug);
    }
    const oda = instances.find((item) => item.slug === 'oda-castle-hitachi-1575');
    const satake = layerInstances.find((item) => item.slug === 'satake-clan-1575');
    assert.ok(oda && satake);
    assert.deepEqual(layerNodes.filter((link) => link.node_instance_id === oda.id),
        [{ layer_instance_id: satake.id, node_instance_id: oda.id }]);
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

test('central castle phase respects late foundations and the early-summer 1575 cutoff', () => {
    for (const slug of ['azuchi-castle-omi', 'matsukura-castle-hida']) {
        const node = nodes.find((item) => item.slug === slug);
        assert.ok(node, slug);
        assert.ok(!instances.some((item) => item.node_id === node.id), slug);
    }
    const kitanosho = nodes.find((node) => node.slug === 'kitanosho-castle-echizen');
    assert.ok(kitanosho);
    assert.deepEqual(instances.filter((item) => item.node_id === kitanosho.id)
        .map((item) => item.slug), ['kitanosho-castle-echizen-1600']);
    for (const [slug, clan] of [
        ['iwamura-castle-mino-1575', 'takeda-clan-kai-1575'],
        ['iwakura-castle-owari-1543', 'oda-clan-iwakura-1543'],
        ['sawayama-castle-omi-1575', 'oda-clan-1575'],
        ['sawayama-castle-omi-1600', 'ishida-clan-1600'],
        ['otsu-castle-omi-1600', 'kyogoku-clan-1600'],
    ]) {
        const instance = instances.find((item) => item.slug === slug);
        const layer = layerInstances.find((item) => item.slug === clan);
        assert.ok(instance && layer, slug);
        assert.deepEqual(layerNodes.filter((link) => link.node_instance_id === instance.id),
            [{ layer_instance_id: layer.id, node_instance_id: instance.id }], slug);
    }
    const iwamura = instances.find((item) => item.slug === 'iwamura-castle-mino-1575');
    assert.match(iwamura.description_long, /early-summer/);
    assert.match(iwamura.description_long, /recapture came later/);
});

test('central castle phase keeps unmodeled holders and namesakes distinct', () => {
    for (const slug of ['kitanosho-castle-echizen-1600', 'ogaki-castle-mino-1600']) {
        const instance = instances.find((item) => item.slug === slug);
        assert.ok(instance, slug);
        assert.ok(!layerNodes.some((link) => link.node_instance_id === instance.id), slug);
        assert.deepEqual(viewNodes.filter((link) => link.node_instance_id === instance.id),
            [{ view_id: 5, node_instance_id: instance.id }], slug);
    }
    const hida = nodes.find((node) => node.slug === 'matsukura-castle-hida');
    const etchu = nodes.find((node) => node.slug === 'matsukura-castle-etchu');
    assert.ok(hida && etchu);
    assert.notEqual(hida.id, etchu.id);
    assert.ok(Math.abs(hida.lat - etchu.lat) > 0.5);
    assert.match(hida.description_long, /Anegakōji Yoritsuna/);
    const castle = nodes.find((node) => node.slug === 'ogaki-castle-mino');
    const settlement = nodes.find((node) => node.slug === 'ogaki-mino');
    assert.ok(castle && settlement);
    assert.notEqual(castle.id, settlement.id);
    assert.notEqual(castle.node_type_id, settlement.node_type_id);
});

test('completed castle inventory accounts for all source sites without duplicating known aliases', () => {
    const coverage = require('../seed-data/sengoku-castle-coverage.json');
    assert.equal(coverage.length, 162);
    assert.equal(new Set(coverage.map((site) => site.node_slug)).size, coverage.length);
    for (const site of coverage) {
        assert.ok(site.name && site.province && site.kind);
        assert.ok(nodes.some((node) => node.slug === site.node_slug), site.name);
    }
    for (const slug of ['takao-castle-kaga', 'waifu-castle', 'kirisuyama-castle', 'kurokawa-castle', 'kanayama-castle-aki']) {
        assert.equal(coverage.filter((site) => site.node_slug === slug).length, 1, slug);
        assert.equal(nodes.filter((node) => node.slug === slug).length, 1, slug);
    }
});

test('completed inventory distinguishes castles from earlier residences and settlements', () => {
    const typeBySlug = Object.fromEntries(types.map((type) => [type.slug, type.id]));
    const castle = nodes.find((node) => node.slug === 'sunpu-castle-suruga');
    const town = nodes.find((node) => node.slug === 'sunpu');
    const residence = nodes.find((node) => node.slug === 'imagawa-yakata-suruga');
    assert.ok(castle && town && residence);
    assert.equal(new Set([castle.id, town.id, residence.id]).size, 3);
    assert.equal(castle.node_type_id, typeBySlug['japanese-castle']);
    assert.equal(town.node_type_id, typeBySlug['town-city-settlement']);
    assert.equal(residence.node_type_id, typeBySlug.palace);
    assert.equal(nodes.find((node) => node.slug === 'nakamura-residence-tosa').node_type_id, typeBySlug.palace);
    for (const [slug, earliestYear] of [['sunpu-castle-suruga', 1585], ['nijo-castle-yamashiro', 1601]]) {
        const node = nodes.find((item) => item.slug === slug);
        assert.ok(node, slug);
        const contemporary = instances.filter((instance) => instance.node_id === node.id);
        assert.ok(contemporary.length, slug);
        assert.ok(contemporary.every((instance) => Number(instance.slug.slice(-4)) >= earliestYear), slug);
    }
});

test('final castle instances have substantial histories and exactly one matching dated placement', () => {
    const addedNodeIds = new Set(nodes.filter((node) => node.id > 265).map((node) => node.id));
    const yearByView = { 1: 1467, 2: 1477, 7: 1488, 8: 1493, 9: 1543, 3: 1560, 4: 1575, 5: 1600, 6: 1615 };
    const placements = new Set();
    const addedInstances = instances.filter((instance) => addedNodeIds.has(instance.node_id));
    assert.ok(addedInstances.length);
    for (const instance of addedInstances) {
        const parent = nodes.find((node) => node.id === instance.node_id);
        const linkedViews = [
            ...layerNodes.filter((link) => link.node_instance_id === instance.id)
                .map((link) => layerInstances.find((layer) => layer.id === link.layer_instance_id).view_id),
            ...viewNodes.filter((link) => link.node_instance_id === instance.id).map((link) => link.view_id),
        ];
        assert.equal(linkedViews.length, 1, instance.slug);
        const viewId = linkedViews[0];
        const key = `${parent.id}:${viewId}`;
        assert.ok(!placements.has(key), `duplicate dated placement ${instance.slug}`);
        placements.add(key);
        const year = Number(instance.slug.match(/-(\d{4})$/)[1]);
        assert.ok(year === yearByView[viewId] || viewId === 7 && year === 1487 || viewId === 6 && year === 1614, instance.slug);
        assert.match(instance.description_long, new RegExp(`\\b${year}\\b`), instance.slug);
        assert.ok((instance.description_long.match(/\b1[4-9]\d{2}\b/g) || [])
            .every((date) => Number(date) <= yearByView[viewId]), instance.slug);
        assert.equal(instance.description_long.split('\n\n').length, 2, instance.slug);
        assert.ok(instance.description_long.split(/\s+/).length >= 100, instance.slug);
        assert.notEqual(instance.description_long, parent.description_long, instance.slug);
    }
});

test('final castle associations do not project later conquests or Sekigahara grants backward', () => {
    for (const [slug, clan, holder] of [
        ['iimoriyama-castle-kawachi-1560', null, /Yasumi Munefusa/],
        ['tenjinyama-castle-bizen-1575', null, /Ura(?:g|k)ami Munekage/],
        ['tsuneyama-castle-bizen-1575', null, /Ueno Takanori/],
        ['okayama-castle-bizen-1600', 'ukita-clan-1600', /Ukita Hideie/],
        ['urado-castle-tosa-1600', 'chosokabe-clan-1600', /Chōsokabe/],
    ]) {
        const instance = instances.find((item) => item.slug === slug);
        assert.ok(instance, slug);
        assert.match(instance.description_long, holder, slug);
        const layer = clan && layerInstances.find((item) => item.slug === clan);
        if (clan) assert.ok(layer, clan);
        assert.deepEqual(layerNodes.filter((link) => link.node_instance_id === instance.id),
            clan ? [{ layer_instance_id: layer.id, node_instance_id: instance.id }] : [], slug);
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

test('data5 towns have separate histories and Uesugi view associations', () => {
    const uesugi = layerInstances.find((layer) => layer.slug === 'uesugi-clan');
    const townType = types.find((type) => type.slug === 'town-city-settlement');
    const slugs = [
        'kamakura-sagami', 'fuchu-echigo', 'fuchu-musashi', 'kawagoe-musashi',
        'shinagawa-musashi', 'odawara-sagami', 'mishima-izu',
    ];

    for (const slug of slugs) {
        const node = nodes.find((item) => item.slug === slug);
        const instance = instances.find((item) => item.node_id === node?.id);
        assert.ok(node && instance, slug);
        assert.equal(node.node_type_id, townType.id, slug);
        assert.equal(instance.slug, slug);
        assert.equal(node.description_long.split('\n\n').length, 2, slug);
        assert.ok(instance.description_long.split('\n\n').length <= 4, slug);
        assert.ok(!instance.description_long.includes(node.description_long.split('\n\n')[0]), slug);
        assert.match(instance.description_long, /Uesugi/, slug);
        assert.deepEqual(
            layerNodes.filter((link) => link.node_instance_id === instance.id)
                .map((link) => link.layer_instance_id),
            [uesugi.id],
            slug
        );
    }

    for (const [town, castle] of [
        ['kawagoe-musashi', 'kawagoe-castle'],
        ['odawara-sagami', 'odawara-castle'],
    ]) {
        assert.notEqual(nodes.find((node) => node.slug === town).id,
            nodes.find((node) => node.slug === castle).id, town);
    }
});

test('data5 Date towns reuse settlements and separate general and view histories', () => {
    const date = layerInstances.find((layer) => layer.slug === 'date-clan');
    const townType = types.find((type) => type.slug === 'town-city-settlement');
    const slugs = ['yanagawa-mutsu', 'fukushima-mutsu', 'yonezawa-dewa', 'kori-mutsu'];

    for (const slug of slugs) {
        const node = nodes.find((item) => item.slug === slug);
        const instance = instances.find((item) => item.node_id === node?.id);
        assert.ok(node && instance, slug);
        assert.equal(node.node_type_id, townType.id, slug);
        assert.equal(instance.slug, slug);
        assert.equal(node.description_long.split('\n\n').length, 2, slug);
        assert.ok(instance.description_long.split('\n\n').length <= 4, slug);
        assert.ok(!instance.description_long.includes(node.description_long.split('\n\n')[0]), slug);
        assert.match(instance.description_long, /Date/, slug);
        assert.deepEqual(
            layerNodes.filter((link) => link.node_instance_id === instance.id)
                .map((link) => link.layer_instance_id),
            [date.id],
            slug
        );
    }

    assert.notEqual(nodes.find((node) => node.slug === 'kori-mutsu').id,
        nodes.find((node) => node.slug === 'kori-nishiyama-castle').id);
    assert.ok(!instances.find((instance) => instance.slug === 'yonezawa-dewa').alternate_spellings.includes('Nagai'));
});

test('data5 Hosokawa and Ōuchi sites reuse records and distinguish later or uncertain sites', () => {
    const nodeBySlug = new Map(nodes.map((node) => [node.slug, node]));
    const instanceByNode = new Map(instances.map((instance) => [instance.node_id, instance]));
    const layerBySlug = new Map(layerInstances.map((layer) => [layer.slug, layer.id]));
    const targetSlugs = [
        'sakai', 'hyogo', 'yagi-castle-tanba', 'bitchu-matsuyama-castle', 'shozui-castle',
        'hiketa', 'tosa-nakamura', 'yamaguchi', 'konomine-castle', 'katsuyama-castle-nagato',
        'hakata', 'ouchi-shi-yakata', 'akamagaseki', 'hofu-suo', 'itami-castle-settsu',
        'takamatsu-castle-sanuki', 'otakasaka-tosa', 'yoshida-koriyama-castle-aki',
        'tachibanayama-castle-chikuzen', 'amagasaki-settsu', 'kameoka-tanba',
        'utazu-sanuki', 'muya-awa', 'tokushima-awa', 'onomichi-bingo',
    ];
    for (const slug of targetSlugs) {
        const node = nodeBySlug.get(slug);
        assert.ok(node, slug);
        const instance = instanceByNode.get(node.id);
        assert.ok(instance, slug);
        assert.equal(node.description_long.split('\n\n').length, 2, slug);
        assert.ok(instance.description_long.split('\n\n').length <= 4, slug);
        assert.notEqual(instance.description_long, node.description_long, slug);
    }
    const linked = (clan, slug) => layerNodes.some((link) =>
        link.layer_instance_id === layerBySlug.get(clan) &&
        link.node_instance_id === instanceByNode.get(nodeBySlug.get(slug).id).id);
    for (const slug of ['yagi-castle-tanba', 'shozui-castle', 'itami-castle-settsu',
        'amagasaki-settsu', 'kameoka-tanba', 'utazu-sanuki', 'muya-awa']) {
        assert.ok(linked('hosokawa-clan', slug), slug);
    }
    for (const slug of ['yamaguchi', 'hakata', 'ouchi-shi-yakata', 'akamagaseki', 'hofu-suo']) {
        assert.ok(linked('ouchi-clan', slug), slug);
    }
    for (const slug of ['konomine-castle', 'takamatsu-castle-sanuki', 'otakasaka-tosa',
        'yoshida-koriyama-castle-aki', 'tachibanayama-castle-chikuzen', 'tokushima-awa', 'onomichi-bingo']) {
        assert.ok(!layerNodes.some((link) => link.node_instance_id === instanceByNode.get(nodeBySlug.get(slug).id).id), slug);
    }
    assert.ok(linked('ashikaga-clan', 'hana-no-gosho'));
    assert.ok(linked('hosokawa-clan', 'hana-no-gosho'));
    assert.match(nodeBySlug.get('takamatsu-castle-sanuki').description_long, /1588/);
});

test('site descriptions do not describe internal clan links', () => {
    for (const instance of instances) {
        assert.doesNotMatch(instance.description_long ?? '', /\b(?:the|their|an?) (?:\w+ )?link\b|\b1467 view is not filtered\b/i, instance.slug);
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

test('data2 sites are represented, with distinct places and shared names resolved', () => {
    const nodeBySlug = Object.fromEntries(nodes.map((node) => [node.slug, node]));
    const instanceBySlug = Object.fromEntries(instances.map((instance) => [instance.slug, instance]));
    const siteSlugs = [
        'minato-castle-dewa', 'hiyama-castle-dewa', 'odate-fortification-hiyama',
        'chausudate-fortification-hiyama', 'tosaminato', 'yamagata-castle', 'tendo-castle',
        'kaminoyama-castle', 'namioka-castle', 'sannohe-castle', 'ne-castle', 'noheji-mutsu',
        'takatori-castle-yamato', 'kaibukiyama-castle-yamato', 'shirahama-castle-awa',
        'inamura-castle-awa', 'okamoto-castle-awa', 'utsunomiya-castle', 'tobiyama-castle',
        'kurokawa-castle', 'mukaihaguroyama-castle', 'sunpu', 'imagawa-yakata-suruga',
        'mochibune-castle', 'shizuhatayama-castle', 'tango-fuchu', 'takebeyama-castle-tango',
        'isshiki-mikawa', 'waifu-castle', 'kumanosho-castle-higo', 'kumamoto-higo',
        'yuzuki-castle', 'kazahaya-iyo', 'kashiwabara-yakata-omi', 'joheiji-yakata-omi',
        'gassantoda-castle', 'ouchi-shi-yakata', 'tsukiyama-residence-suo',
        'katsuyama-castle-nagato', 'akamagaseki', 'hakata', 'moji-castle',
        'ota-castle-hitachi', 'mito-castle', 'katsuo-castle-hizen', 'ayabe-castle-hizen',
        'dazaifu-chikuzen', 'yanagawa-castle-mutsu', 'kori-nishiyama-castle',
        'tateyama-castle-yonezawa', 'igawa-yakata', 'hayashi-castle-shinano',
        'matsuo-castle-shinano', 'suzuoka-castle-shinano', 'funai-bungo',
        'otomo-yakata-bungo', 'takasaki-castle-bungo', 'usuki-bungo',
        'shimizu-castle-satsuma', 'uchi-castle-satsuma', 'izumi-castle-satsuma',
        'miyakonojo-castle-hyuga', 'isawa-kai', 'isawa-yakata-kai', 'nochiseyama-castle',
        'kanayama-castle-aki', 'kawarade-castle', 'sagiyama-castle', 'inabayama-castle',
        'tarui-mino', 'okuwa-castle-mino',
    ];
    for (const slug of siteSlugs) {
        assert.ok(nodeBySlug[slug], `missing node ${slug}`);
        assert.equal(instanceBySlug[slug]?.node_id, nodeBySlug[slug].id, slug);
    }

    assert.ok(instanceBySlug['takebeyama-castle-tango'].alternate_spellings.includes('Hatta Castle'));
    assert.ok(instanceBySlug['isawa-yakata-kai'].alternate_spellings.includes('Kawada Yakata'));
    assert.notEqual(nodeBySlug['kumanosho-castle-higo'].lat, nodeBySlug['kumamoto-higo'].lat);
    assert.notEqual(nodeBySlug['tango-fuchu'].lat, nodeBySlug.miyazu.lat);
    const typeBySlug = Object.fromEntries(types.map((type) => [type.slug, type.id]));
    for (const [slug, type] of [
        ['tosaminato', 'town-city-settlement'],
        ['kumanosho-castle-higo', 'japanese-castle'],
        ['namioka-castle', 'japanese-castle'],
        ['imagawa-yakata-suruga', 'palace'],
        ['otomo-yakata-bungo', 'palace'],
    ]) {
        assert.equal(nodeBySlug[slug].node_type_id, typeBySlug[type], slug);
    }
});

test('data2 links use 1467 clan associations rather than later or uncertain ones', () => {
    const instanceBySlug = Object.fromEntries(instances.map((instance) => [instance.slug, instance.id]));
    const layerBySlug = Object.fromEntries(layerInstances.map((layer) => [layer.slug, layer.id]));
    const linked = (clan, site) => layerNodes.some((link) =>
        link.layer_instance_id === layerBySlug[clan] && link.node_instance_id === instanceBySlug[site]);
    for (const [clan, site] of [
        ['ando-clan', 'hiyama-castle-dewa'],
        ['mogami-clan', 'yamagata-castle'],
        ['nanbu-clan', 'ne-castle'],
        ['ochi-clan', 'kaibukiyama-castle-yamato'],
        ['utsunomiya-clan', 'tobiyama-castle'],
        ['imagawa-clan', 'imagawa-yakata-suruga'],
        ['isshiki-clan', 'takebeyama-castle-tango'],
        ['ouchi-clan', 'hakata'],
        ['ogasawara-clan', 'suzuoka-castle-shinano'],
        ['otomo-clan', 'otomo-yakata-bungo'],
        ['shimazu-clan', 'miyakonojo-castle-hyuga'],
        ['toki-clan', 'tarui-mino'],
    ]) {
        assert.ok(linked(clan, site), `${clan}: ${site}`);
    }
    for (const slug of [
        'kaminoyama-castle', 'inamura-castle-awa',
        'mukaihaguroyama-castle', 'mochibune-castle', 'joheiji-yakata-omi',
        'isawa-yakata-kai', 'mito-castle', 'ayabe-castle-hizen',
    ]) {
        assert.ok(instanceBySlug[slug], `missing site ${slug}`);
        assert.ok(!layerNodes.some((link) => link.node_instance_id === instanceBySlug[slug]), slug);
    }
});

test('data4 Namioka sites reuse existing records and qualify uncertain associations', () => {
    const nodeBySlug = Object.fromEntries(nodes.map((node) => [node.slug, node]));
    const instanceBySlug = Object.fromEntries(instances.map((instance) => [instance.slug, instance]));
    const namioka = layerInstances.find((layer) => layer.slug === 'namioka-clan');
    const typeBySlug = Object.fromEntries(types.map((type) => [type.slug, type.id]));
    for (const [slug, type] of [
        ['namioka-castle', 'japanese-castle'],
        ['namioka-mutsu', 'town-city-settlement'],
        ['aburakawa-mutsu', 'town-city-settlement'],
        ['ushirogata-mutsu', 'town-city-settlement'],
        ['kichinai-mutsu', 'town-city-settlement'],
        ['kawahara-gosho', 'palace'],
    ]) {
        const node = nodeBySlug[slug];
        const instance = instanceBySlug[slug];
        assert.ok(node && instance, slug);
        assert.equal(node.node_type_id, typeBySlug[type], slug);
        assert.equal(instance.node_id, node.id, slug);
        assert.deepEqual(layerNodes.filter((link) => link.node_instance_id === instance.id)
            .map((link) => link.layer_instance_id), [namioka.id], slug);
    }

    assert.ok(instanceBySlug['namioka-castle'].alternate_spellings.includes('Namioka Gosho'));
    assert.ok(instanceBySlug['aburakawa-mutsu'].alternate_spellings.includes('Ōhama'));
    assert.match(nodeBySlug['namioka-castle'].description_long, /1460s.*1467.*uncertain/);
    assert.match(nodeBySlug['ushirogata-mutsu'].description_long, /1560.*1467/);
    assert.match(nodeBySlug['kichinai-mutsu'].description_long, /full extent of the historic residence is unknown/);
    assert.match(nodeBySlug['kichinai-mutsu'].description_long, /association remains uncertain/);
    assert.match(nodeBySlug['kawahara-gosho'].description_long, /status in 1467 are unknown/);
    assert.match(nodeBySlug['kawahara-gosho'].description_long, /farther west.*1562/);
});

test('data3 settlements have separate nodes and the requested regional clan links', () => {
    const groups = {
        'ando-clan': ['tsuchizaki-minato', 'noshiro-dewa'],
        'mogami-clan': ['yamagata-dewa', 'sakata-dewa', 'tendo-dewa'],
        'namioka-clan': ['namioka-mutsu', 'aburakawa-mutsu'],
        'nanbu-clan': ['sannohe-mutsu', 'hachinohe-mutsu', 'tono-mutsu'],
        'ochi-clan': ['takatori-yamato', 'yagi-yamato', 'imai-yamato'],
        'satomi-clan': ['tateyama-awa', 'hojo-awa', 'katsuyama-awa', 'amatsu-awa', 'kominato-awa'],
        'utsunomiya-clan': ['utsunomiya-shimotsuke', 'tochigi-shimotsuke', 'moka-shimotsuke'],
        'ashina-clan': ['kurokawa-aizu', 'kitakata-aizu', 'tajima-aizu'],
        'imagawa-clan': ['ejiri-suruga', 'shimizu-suruga', 'fujieda-suruga', 'shimada-suruga'],
        'isshiki-clan': ['tanabe-tango', 'kira-mikawa', 'nishio-mikawa'],
        'kikuchi-clan': ['waifu-higo', 'takase-higo'],
        'kono-clan': ['dogo-iyo', 'imabari-iyo', 'mitsuhama-iyo'],
        'kyogoku-clan': ['imahama-omi', 'samegai-omi', 'kashiwabara-omi', 'hirose-izumo', 'yasugi-izumo', 'takayama-hida'],
        'ouchi-clan': ['hofu-suo', 'mitajiri-suo'],
        'satake-clan': ['ota-hitachi', 'mito-hitachi', 'nakaminato-hitachi', 'kashima-hitachi'],
        'shoni-clan': ['saga-hizen', 'karatsu-hizen'],
        'date-clan': ['yanagawa-mutsu', 'fukushima-mutsu', 'yonezawa-dewa', 'shiroishi-mutsu'],
        'ogasawara-clan': ['fukashi-shinano', 'iida-shinano', 'zenkoji-shinano'],
        'otomo-clan': ['hita-bungo', 'kurume-chikugo'],
        'shimazu-clan': ['bonotsu-satsuma', 'sendai-satsuma', 'miyakonojo-hyuga', 'aburatsu-hyuga'],
        'takeda-clan': ['kofu-kai', 'yoshida-kai', 'obama-wakasa', 'gion-aki', 'kabe-aki'],
        'toki-clan': ['inokuchi-mino', 'ogaki-mino', 'kano-mino'],
    };
    const nodeBySlug = Object.fromEntries(nodes.map((node) => [node.slug, node]));
    const instanceBySlug = Object.fromEntries(instances.map((instance) => [instance.slug, instance]));
    const layerBySlug = Object.fromEntries(layerInstances.map((layer) => [layer.slug, layer.id]));
    const settlementType = types.find((type) => type.slug === 'town-city-settlement').id;

    for (const [clan, slugs] of Object.entries(groups)) {
        assert.ok(layerBySlug[clan], clan);
        for (const slug of slugs) {
            const node = nodeBySlug[slug];
            const instance = instanceBySlug[slug];
            assert.ok(node && instance, `missing settlement ${slug}`);
            assert.equal(node.node_type_id, settlementType, slug);
            assert.equal(instance.node_id, node.id, slug);
            assert.equal(node.founded, null, slug);
            assert.match(node.detail_url, /^https:\/\/(?:en|ja)\.wikipedia\.org\//, slug);
            assert.doesNotMatch(`${node.description_long} ${instance.description_long}`, /\bdata\d*\.txt\b|the list's/i, slug);
            assert.deepEqual(
                layerNodes.filter((link) => link.node_instance_id === instance.id)
                    .map((link) => link.layer_instance_id),
                [layerBySlug[clan]],
                slug
            );
        }
    }

    for (const [settlement, castle] of [
        ['yamagata-dewa', 'yamagata-castle'],
        ['namioka-mutsu', 'namioka-castle'],
        ['kurokawa-aizu', 'kurokawa-castle'],
        ['waifu-higo', 'waifu-castle'],
        ['miyakonojo-hyuga', 'miyakonojo-castle-hyuga'],
    ]) {
        assert.notEqual(nodeBySlug[settlement].id, nodeBySlug[castle].id, settlement);
    }
    assert.match(nodeBySlug['imai-yamato'].description_long, /16th century/);
    assert.match(nodeBySlug['kofu-kai'].description_long, /1519/);
    assert.match(nodeBySlug['yoshida-kai'].description_long, /Yōkaichiba.*not been verified/);
    assert.ok(!instanceBySlug['yoshida-kai'].alternate_spellings.includes('Yōkaichiba'));
    assert.match(nodeBySlug['tochigi-shimotsuke'].description_long, /not the archaeological capital site/);
    assert.match(instanceBySlug['tono-mutsu'].description_long, /1627/);
    assert.match(instanceBySlug['mito-hitachi'].description_long, /Edo family/);
    assert.match(instanceBySlug['obama-wakasa'].description_long, /Wakasa Takeda.*separate branch/);
});

test('Ōnin War battles are dated and described', () => {
    const nodeBySlug = Object.fromEntries(nodes.map((node) => [node.slug, node]));
    const instanceBySlug = Object.fromEntries(instances.map((instance) => [instance.slug, instance]));
    const battleType = types.find((type) => type.slug === 'battle').id;
    const battles = [
        ['battle-of-goryo-1467', 1467],
        ['battle-of-kamigyo-1467', 1467],
        ['battle-of-higashi-iwakura-1467', 1467],
        ['battle-of-shokokuji-1467', 1467],
        ['first-siege-of-kannonji-castle-1468', 1468],
        ['capture-of-funaokayama-castle-1468', 1468],
        ['horinji-bridge-campaign-1468', 1468],
        ['second-siege-of-kannonji-castle-1468', 1468],
        ['attack-on-shiba-yakushido-1469', 1469],
        ['battle-of-nishioka-1469', 1469],
        ['siege-of-wakae-castle-1470', 1470],
        ['fighting-around-kizu-1470', 1470],
        ['capture-of-dakeyama-castle-1471', 1471],
        ['capture-of-dakeyama-castle-1477', 1477],
        ['battle-of-wakae-castle-1477', 1477],
        ['attack-on-kizu-castle-1477', 1477],
    ];

    for (const [slug, year] of battles) {
        const node = nodeBySlug[slug];
        const instance = instanceBySlug[slug];
        assert.ok(node && instance, `missing battle ${slug}`);
        assert.equal(node.node_type_id, battleType, slug);
        assert.equal(instance.node_id, node.id, slug);
        assert.match(node.description_long, new RegExp(String(year)), slug);
        assert.match(node.description_long, /\n\n/, slug);
        assert.ok(node.startDate?.startsWith(String(year)), slug);
        assert.ok(!node.endDate || node.endDate > node.startDate, slug);
        for (const field of ['startDate', 'startDatePrecision', 'endDate', 'endDatePrecision']) {
            assert.equal(instance[field], node[field], `${slug} ${field}`);
        }
        for (const field of ['startDate', 'endDate']) {
            const precision = node[`${field}Precision`];
            assert.equal(Boolean(precision), Boolean(node[field]), `${slug} ${field}`);
            // Unknown parts must be 01 rather than a plausible-looking month or day.
            if (precision === 'month') assert.match(node[field], /-01T/, slug);
            if (precision === 'year') assert.match(node[field], /-01-01T/, slug);
        }
        assert.doesNotMatch(instance.description_long ?? '', /\b(?:the|their) (?:\w+ )?link\b|\b1467 view\b/i, slug);
    }

    assert.ok(nodeBySlug['battle-of-shokokuji-1467'].size >
        nodeBySlug['horinji-bridge-campaign-1468'].size);
});
