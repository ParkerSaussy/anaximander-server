const assert = require('node:assert/strict');
const test = require('node:test');
const { DataTypes } = require('sequelize');
const Database = require('../lib/database/DB');

const url = process.env.TEST_DATABASE_URL;

test('migrations preserve rows and old columns, add fields, and roll back unsafe additions', { skip: !url }, async () => {
  const parsed = new URL(url);
  assert.equal(parsed.hostname, '127.0.0.1');
  assert.equal(parsed.pathname, '/anaximander_migration_test');
  const db = new Database(url, { mode: 'migrate', log: () => {} });
  try {
    await db.ready;
    const node = await db.models.Node.create({
      slug: 'existing', name: 'Existing node', lat: 1, long: 2, size: 3,
    });
    const queryInterface = db.sequelize.getQueryInterface();
    await db.sequelize.query('ALTER TABLE "Node" ADD COLUMN "legacy" TEXT DEFAULT \'keep me\'');
    await db.sequelize.query('ALTER TABLE "Node" ALTER COLUMN "name" TYPE TEXT');
    await queryInterface.removeColumn('Node', 'imageUrl');

    const before = new Database(url, { log: () => {} });
    try {
      await assert.rejects(before.ready, /Node.imageUrl/);
      assert.equal(before.state.ready, false);
    } finally {
      await before.close();
    }

    db.models.Node.rawAttributes.notes = { type: DataTypes.TEXT, field: 'future_notes', allowNull: true };
    db.models.Node.rawAttributes.priority = { type: DataTypes.INTEGER, allowNull: false, defaultValue: 5 };
    db.models.Node.refreshAttributes();
    db.models.Extra = db.sequelize.define('Extra', { value: DataTypes.TEXT }, { timestamps: false });
    await db.migrate();
    await Promise.all([db.migrate(), db.migrate()]);

    const [rows] = await db.sequelize.query('SELECT * FROM "Node"');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, node.id);
    assert.equal(rows[0].name, 'Existing node');
    assert.equal(rows[0].legacy, 'keep me');
    assert.equal(rows[0].imageUrl, null);
    assert.equal(rows[0].future_notes, null);
    assert.equal(rows[0].priority, 5);
    assert.equal((await queryInterface.describeTable('Node')).name.type, 'TEXT');
    assert.equal(await queryInterface.tableExists(db.models.Extra.getTableName()), true);
    assert.deepEqual(await db.schemaGaps(), []);

    db.models.Node.rawAttributes.firstAddition = { type: DataTypes.TEXT, allowNull: true };
    db.models.Node.rawAttributes.requiredAddition = { type: DataTypes.TEXT, allowNull: false };
    db.models.Node.refreshAttributes();
    await assert.rejects(db.migrate(), /null/);
    const columns = await queryInterface.describeTable('Node');
    assert.equal(columns.firstAddition, undefined);
    assert.equal(columns.requiredAddition, undefined);
    const [afterFailure] = await db.sequelize.query('SELECT * FROM "Node"');
    assert.deepEqual(afterFailure, rows);

    const server = new Database(url, { mode: 'server', log: () => {} });
    try {
      await server.ready;
      assert.equal(server.state.ready, true);
    } finally {
      await server.close();
    }
  } finally {
    try {
      await db.sequelize.getQueryInterface().dropTable('Extras');
      await db.sequelize.getQueryInterface().dropTable('Node');
    } finally {
      await db.close();
    }
  }
});
