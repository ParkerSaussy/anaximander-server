'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const { Op, Transaction } = require('sequelize');

const specifications = [
    { model: 'ContextType', file: 'context-type' },
    { model: 'Context', file: 'context', references: { context_type_id: 'ContextType' } },
    { model: 'ViewType', file: 'view-type' },
    { model: 'View', file: 'view', references: { view_type_id: 'ViewType', context_id: 'Context' } },
    { model: 'LayerType', file: 'layer-type' },
    { model: 'Layer', file: 'layer', references: { layer_type_id: 'LayerType' }, aliases: { description: 'description_long' } },
    { model: 'LayerInstance', file: 'layer-instance', references: { layer_id: 'Layer', view_id: 'View' }, parentKey: 'parent_layer_instance_id' },
    { model: 'NodeType', file: 'node-type', parentKey: 'parent_node_type_id' },
    { model: 'Node', file: 'node', references: { node_type_id: 'NodeType' } },
    { model: 'NodeInstance', file: 'node-instance', references: { node_id: 'Node' } },
];

const joinSpecifications = [
    { file: 'layer-instance-node-instance', model: 'LayerInstanceNodeInstance', owner: 'LayerInstance', key: 'layer_instance_id', label: 'layer-node' },
    { file: 'view-node-instance', model: 'ViewNodeInstance', owner: 'View', key: 'view_id', label: 'view-node' },
];

class SeedError extends Error {}

function loadSeedData(directory = path.resolve(__dirname, '../../seed-data')) {
    const data = {};
    for (const { file } of specifications) {
        data[file] = JSON.parse(fs.readFileSync(path.join(directory, `${file}.json`), 'utf8'));
    }
    for (const { file } of joinSpecifications) {
        data[file] = JSON.parse(fs.readFileSync(path.join(directory, `${file}.json`), 'utf8'));
    }
    return data;
}

function checkSeeds(data) {
    for (const { file } of specifications) {
        const rows = data[file];
        if (!Array.isArray(rows)) throw new SeedError(`${file} must contain an array`);
        const ids = new Set();
        const slugs = new Set();
        for (const row of rows) {
            if (!Number.isInteger(row.id) || ids.has(row.id)) throw new SeedError(`Invalid or duplicate ID in ${file}`);
            if (typeof row.slug !== 'string' || !row.slug || slugs.has(row.slug)) {
                throw new SeedError(`Invalid or duplicate slug in ${file}`);
            }
            ids.add(row.id);
            slugs.add(row.slug);
        }
    }
    for (const { file, key: ownerKey, label } of joinSpecifications) {
        const joins = data[file];
        if (!Array.isArray(joins)) throw new SeedError(`${file} must contain an array`);
        const keys = new Set();
        for (const row of joins) {
            if (Object.keys(row).some((key) => key !== ownerKey && key !== 'node_instance_id')) {
                throw new SeedError(`Unknown ${label} seed field`);
            }
            if (!Number.isInteger(row[ownerKey]) || !Number.isInteger(row.node_instance_id)) {
                throw new SeedError(`Invalid ${label} seed reference`);
            }
            const key = `${row[ownerKey]}:${row.node_instance_id}`;
            if (keys.has(key)) throw new SeedError(`Duplicate ${label} seed reference: ${key}`);
            keys.add(key);
        }
    }
}

function valuesForSeed(row, specification, model, ids) {
    const attributes = model.getAttributes();
    const values = {};
    for (const [key, value] of Object.entries(row)) {
        // Parent references point within the same table, so they are resolved once its IDs exist.
        if (key === 'id' || key === specification.parentKey) continue;
        const attribute = specification.aliases?.[key] || key;
        if (!attributes[attribute]) throw new SeedError(`Unknown ${specification.model} field: ${key}`);
        if (Object.hasOwn(values, attribute)) throw new SeedError(`Duplicate ${specification.model} field: ${attribute}`);
        const target = specification.references?.[attribute];
        if (target && value !== null) {
            const resolved = ids.get(target)?.get(value);
            if (!resolved) throw new SeedError(`Missing ${target} reference ${value} for ${specification.model} ${row.slug}`);
            values[attribute] = resolved;
        } else {
            values[attribute] = value;
        }
    }
    for (const key of Object.keys(specification.references || {})) {
        if (!Object.hasOwn(values, key)) throw new SeedError(`Missing ${key} for ${specification.model} ${row.slug}`);
    }
    return values;
}

function assertMatches(model, actual, expected, slug) {
    const attributes = model.getAttributes();
    for (const [key, value] of Object.entries(expected)) {
        const stored = actual[key];
        const type = attributes[key].type.key;
        let matches;
        if (type === 'FLOAT' && typeof value === 'number' && typeof stored === 'number') {
            matches = Math.fround(stored) === Math.fround(value);
        } else if (type === 'DATE' && value !== null && stored !== null) {
            matches = new Date(stored).getTime() === new Date(value).getTime();
        } else {
            matches = isDeepStrictEqual(stored, value);
        }
        if (!matches) throw new SeedError(`Existing ${model.name} ${slug} differs in ${key}; no records were changed`);
    }
}

async function seedDatabase(db, data, { verifyOnly = false } = {}) {
    checkSeeds(data);
    const summary = {};
    await db.sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE }, async (transaction) => {
        // Share the migration lock so seeding cannot race a schema migration.
        await db.sequelize.query('SELECT pg_advisory_xact_lock(72016001)', { transaction });
        const ids = new Map();
        for (const specification of specifications) {
            const model = db.models[specification.model];
            const seeds = data[specification.file];
            const rows = await model.findAll({
                where: { slug: { [Op.in]: seeds.map((row) => row.slug) } },
                transaction,
                raw: true,
            });
            const existing = new Map();
            for (const row of rows) {
                if (existing.has(row.slug)) throw new SeedError(`Multiple ${specification.model} records use seed slug ${row.slug}`);
                existing.set(row.slug, row);
            }

            const missing = [];
            for (const seed of seeds) {
                const values = valuesForSeed(seed, specification, model, ids);
                const row = existing.get(seed.slug);
                if (row) assertMatches(model, row, values, seed.slug);
                else missing.push(values);
            }
            if (verifyOnly && missing.length) throw new SeedError(`Missing ${missing.length} ${specification.model} seed records`);
            if (missing.length) await model.bulkCreate(missing, { transaction, validate: true });

            const stored = await model.findAll({
                where: { slug: { [Op.in]: seeds.map((row) => row.slug) } },
                transaction,
                raw: true,
            });
            const bySlug = new Map();
            for (const row of stored) {
                if (bySlug.has(row.slug)) throw new SeedError(`Multiple ${specification.model} records use seed slug ${row.slug}`);
                bySlug.set(row.slug, row);
            }
            const modelIds = new Map();
            for (const seed of seeds) {
                const row = bySlug.get(seed.slug);
                if (!row) throw new SeedError(`Missing ${specification.model} ${seed.slug} after import`);
                if (!row.id) throw new SeedError(`Missing database ID for ${specification.model} ${seed.slug}`);
                assertMatches(model, row, valuesForSeed(seed, specification, model, ids), seed.slug);
                modelIds.set(seed.id, row.id);
            }
            const { parentKey } = specification;
            for (const seed of parentKey ? seeds : []) {
                if (seed[parentKey] === undefined || seed[parentKey] === null) continue;
                const parentId = modelIds.get(seed[parentKey]);
                if (!parentId || seed[parentKey] === seed.id) {
                    throw new SeedError(`Invalid parent reference ${seed[parentKey]} for ${specification.model} ${seed.slug}`);
                }
                const row = bySlug.get(seed.slug);
                if (!existing.has(seed.slug)) {
                    await model.update({ [parentKey]: parentId }, { where: { id: row.id }, transaction });
                } else {
                    assertMatches(model, row, { [parentKey]: parentId }, seed.slug);
                }
            }
            ids.set(specification.model, modelIds);
            summary[specification.model] = { created: missing.length, matched: seeds.length - missing.length };
        }

        for (const { file, model, owner, key: ownerKey, label } of joinSpecifications) {
            const pairs = data[file].map((row) => {
                const ownerId = ids.get(owner).get(row[ownerKey]);
                const nodeId = ids.get('NodeInstance').get(row.node_instance_id);
                if (!ownerId || !nodeId) throw new SeedError(`Missing ${label} seed reference`);
                return { [ownerKey]: ownerId, node_instance_id: nodeId };
            });
            const join = db.models[model];
            const findPairs = () => pairs.length
                ? join.findAll({ where: { [Op.or]: pairs }, transaction, raw: true })
                : [];
            const pairKey = (row) => `${row[ownerKey]}:${row.node_instance_id}`;
            const existingPairs = new Set((await findPairs()).map(pairKey));
            const missingPairs = pairs.filter((pair) => !existingPairs.has(pairKey(pair)));
            if (verifyOnly && missingPairs.length) throw new SeedError(`Missing ${missingPairs.length} ${label} seed links`);
            if (missingPairs.length) await join.bulkCreate(missingPairs, { transaction, validate: true });
            const storedPairs = new Set((await findPairs()).map(pairKey));
            if (pairs.some((pair) => !storedPairs.has(pairKey(pair)))) throw new SeedError(`Missing ${label} link after import`);
            summary[model] = { created: missingPairs.length, matched: pairs.length - missingPairs.length };
        }
    });
    return summary;
}

module.exports = { SeedError, loadSeedData, seedDatabase };
