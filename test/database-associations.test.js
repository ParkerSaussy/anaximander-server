const assert = require('node:assert/strict');
const test = require('node:test');
const Database = require('../lib/database/DB');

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
