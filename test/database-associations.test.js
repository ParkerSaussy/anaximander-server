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
    assert.deepEqual(Object.keys(models).sort(), ['Node', 'NodeInstance', 'NodeType']);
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
  } finally {
    await db.close();
  }
});
