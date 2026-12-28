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
        assert.ok(instance.description_long.split('\n\n').length <= 2, slug);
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
        assert.ok(instance.description_long.split('\n\n').length <= 2, slug);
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
    assert.match(instances.find((instance) => instance.slug === 'yonezawa-dewa').description_long,
        /outside the clan's mapped territory/);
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
        assert.ok(instance.description_long.split('\n\n').length <= 2, slug);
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
        assert.doesNotMatch(instance.description_long, /\b(?:the|their|an?) (?:\w+ )?link\b|\b1467 view is not filtered\b/i, instance.slug);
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
        ['kumanosho-castle-higo', 'fortification'],
        ['namioka-castle', 'fortification'],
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
        ['namioka-castle', 'fortification'],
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
        assert.ok(instance.description_long.startsWith(`${node.description_long}\n\n`), slug);
        assert.match(instance.description_long, /outside the clan's mapped territory/, slug);
        assert.deepEqual(layerNodes.filter((link) => link.node_instance_id === instance.id)
            .map((link) => link.layer_instance_id), [namioka.id], slug);
    }

    assert.ok(instanceBySlug['namioka-castle'].alternate_spellings.includes('Namioka Gosho'));
    assert.ok(instanceBySlug['aburakawa-mutsu'].alternate_spellings.includes('Ōhama'));
    assert.match(nodeBySlug['namioka-castle'].description_long, /1460s.*1467 is uncertain/);
    assert.match(nodeBySlug['ushirogata-mutsu'].description_long, /1560.*1467/);
    assert.match(nodeBySlug['kichinai-mutsu'].description_long, /modern district.*not the unverified/);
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
            assert.match(node.detail_url, /^https:\/\/(?:ja\.wikipedia\.org|www\.openstreetmap\.org)\//, slug);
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
    assert.match(instanceBySlug['tono-mutsu'].description_long, /1627.*1467/);
    assert.match(instanceBySlug['mito-hitachi'].description_long, /Edo family.*1467/);
    assert.match(instanceBySlug['obama-wakasa'].description_long, /Wakasa Takeda.*separate branch/);
    for (const slug of ['yamagata-dewa', 'takatori-yamato', 'tanabe-tango', 'obama-wakasa']) {
        assert.match(instanceBySlug[slug].description_long, /outside the clan's mapped territory/, slug);
    }
});

test('Ōnin War battles are dated and associated with historically relevant clans', () => {
    const nodeBySlug = Object.fromEntries(nodes.map((node) => [node.slug, node]));
    const instanceBySlug = Object.fromEntries(instances.map((instance) => [instance.slug, instance]));
    const layerBySlug = Object.fromEntries(layerInstances.map((layer) => [layer.slug, layer.id]));
    const battleType = types.find((type) => type.slug === 'battle').id;
    const battles = [
        ['battle-of-goryo-1467', 1467, 'hatakeyama-clan'],
        ['battle-of-kamigyo-1467', 1467, 'ashikaga-clan'],
        ['battle-of-higashi-iwakura-1467', 1467, 'ouchi-clan'],
        ['battle-of-shokokuji-1467', 1467, 'ashikaga-clan'],
        ['first-siege-of-kannonji-castle-1468', 1468, 'kyogoku-clan'],
        ['capture-of-funaokayama-castle-1468', 1468, 'hosokawa-clan'],
        ['horinji-bridge-campaign-1468', 1468, 'hosokawa-clan'],
        ['second-siege-of-kannonji-castle-1468', 1468, 'kyogoku-clan'],
        ['attack-on-shiba-yakushido-1469', 1469, 'yamana-clan'],
        ['battle-of-nishioka-1469', 1469, 'hatakeyama-clan'],
        ['siege-of-wakae-castle-1470', 1470, 'hatakeyama-clan'],
        ['fighting-around-kizu-1470', 1470, 'ouchi-clan'],
        ['capture-of-dakeyama-castle-1471', 1471, 'hatakeyama-clan'],
        ['capture-of-dakeyama-castle-1477', 1477, 'hatakeyama-clan'],
        ['battle-of-wakae-castle-1477', 1477, 'hatakeyama-clan'],
        ['attack-on-kizu-castle-1477', 1477, 'hatakeyama-clan'],
    ];

    for (const [slug, year, clan] of battles) {
        const node = nodeBySlug[slug];
        const instance = instanceBySlug[slug];
        assert.ok(node && instance, `missing battle ${slug}`);
        assert.equal(node.node_type_id, battleType, slug);
        assert.equal(instance.node_id, node.id, slug);
        assert.match(node.description_long, new RegExp(String(year)), slug);
        assert.match(instance.description_long, new RegExp(String(year)), slug);
        assert.match(node.description_long, /\n\n/, slug);
        assert.doesNotMatch(instance.description_long, /\b(?:the|their) (?:\w+ )?link\b|\b1467 view\b/i, slug);
        assert.deepEqual(
            layerNodes.filter((link) => link.node_instance_id === instance.id)
                .map((link) => link.layer_instance_id),
            [layerBySlug[clan]],
            slug
        );
    }

    assert.ok(nodeBySlug['battle-of-shokokuji-1467'].size >
        nodeBySlug['horinji-bridge-campaign-1468'].size);
});
