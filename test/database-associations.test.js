const assert = require('node:assert/strict');
const test = require('node:test');
const { Sequelize } = require('sequelize');
const Database = require('../lib/database/DB');
const defineTables = require('../lib/database/tables');

test('table registry defines models on the supplied Sequelize instance', async () => {
  const first = new Sequelize('postgres://localhost/test', { logging: false });
  const second = new Sequelize('postgres://localhost/test', { logging: false });
  try {
    const models = defineTables(first);
    const otherModels = defineTables(second);
    assert.deepEqual(Object.keys(models).sort(), [
      'Layer', 'LayerNodeInstance', 'LayerType', 'Node', 'NodeInstance', 'NodeType',
    ]);
    for (const name of Object.keys(models)) {
      assert.equal(models[name].sequelize, first);
      assert.equal(otherModels[name].sequelize, second);
      assert.notEqual(models[name], otherModels[name]);
    }
  } finally {
    await first.close();
    await second.close();
  }
});

test('registers model associations before database initialization', async (t) => {
  t.mock.method(Database.prototype, 'initialize', async () => {});
  const db = new Database('postgres://localhost/test');
  try {
    await db.ready;
    assert.equal(db.models.NodeInstance.associations.Node.target, db.models.Node);
    assert.equal(db.models.NodeInstance.associations.NodeType.target, db.models.NodeType);
    assert.equal(db.models.Node.associations.NodeType.target, db.models.NodeType);
    const layers = db.models.NodeInstance.associations.Layers;
    const instances = db.models.Layer.associations.NodeInstances;
    assert.equal(layers.target, db.models.Layer);
    assert.equal(instances.target, db.models.NodeInstance);
    assert.equal(layers.through.model, db.models.LayerNodeInstance);
    assert.equal(instances.through.model, db.models.LayerNodeInstance);
    assert.equal(layers.foreignKey, 'node_instance_id');
    assert.equal(layers.otherKey, 'layer_id');
    assert.equal(instances.foreignKey, 'layer_id');
    assert.equal(instances.otherKey, 'node_instance_id');
    const attributes = db.models.LayerNodeInstance.getAttributes();
    assert.equal(attributes.layer_id.primaryKey, true);
    assert.equal(attributes.node_instance_id.primaryKey, true);
  } finally {
    await db.close();
  }
});
