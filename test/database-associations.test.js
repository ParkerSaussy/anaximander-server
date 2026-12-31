const assert = require('node:assert/strict');
const test = require('node:test');
const { Sequelize } = require('sequelize');
const Database = require('../lib/database/DB');
const defineTables = require('../lib/database/tables');
const { setDatabase } = require('../server/db');
const { getViewInstances } = require('../server/services/views');

test('table registry defines models on the supplied Sequelize instance', async () => {
  const first = new Sequelize('postgres://localhost/test', { logging: false });
  const second = new Sequelize('postgres://localhost/test', { logging: false });
  try {
    const models = defineTables(first);
    const otherModels = defineTables(second);
    assert.deepEqual(Object.keys(models).sort(), [
      'Context', 'ContextType', 'Layer', 'LayerInstance', 'LayerInstanceNodeInstance',
      'LayerType', 'Node', 'NodeInstance', 'NodeType', 'View', 'ViewNodeInstance', 'ViewType',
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

test('all image-bearing models accept optional descriptive captions', async () => {
  const sequelize = new Sequelize('postgres://localhost/test', { logging: false });
  try {
    const models = Object.values(defineTables(sequelize))
      .filter((model) => model.getAttributes().image_url);
    assert.equal(models.length, 4);
    for (const model of models) {
      const caption = model.getAttributes().image_caption;
      assert.equal(caption.allowNull, true, model.name);
      assert.equal(caption.type.key, 'TEXT', model.name);
      const record = model.build({
        slug: 'image', name: 'Image', lat: 1, long: 2, size: 3,
        image_caption: 'A historical illustration of the site. '.repeat(20),
      });
      await record.validate();
      assert.equal(record.toJSON().image_caption, record.image_caption);
      record.image_caption = null;
      await record.validate();
    }
  } finally {
    await sequelize.close();
  }
});

test('dates require a matching precision of year, month or day', async () => {
  const sequelize = new Sequelize('postgres://localhost/test', { logging: false });
  try {
    const { NodeInstance } = defineTables(sequelize);
    const validate = (dates) => NodeInstance.build({ slug: 'a', name: 'A', ...dates }).validate();
    const startDate = '1471-01-01T12:00:00Z';
    await validate({});
    await validate({ startDate, startDatePrecision: 'year' });
    await assert.rejects(validate({ startDate }), /must be set together/);
    await assert.rejects(validate({ endDatePrecision: 'day' }), /must be set together/);
    await assert.rejects(validate({ startDate, startDatePrecision: 'decade' }), /isIn/);
  } finally {
    await sequelize.close();
  }
});

test('registers model associations before database initialization', async (t) => {
  t.mock.method(Database.prototype, 'initialize', async () => {});
  const db = new Database('postgres://localhost/test');
  try {
    await db.ready;
    assert.equal(db.models.NodeInstance.associations.Node.target, db.models.Node);
    assert.equal(db.models.Node.associations.NodeType.target, db.models.NodeType);
    const { ParentNodeType, ChildNodeTypes } = db.models.NodeType.associations;
    assert.equal(ParentNodeType.target, db.models.NodeType);
    assert.equal(ParentNodeType.foreignKey, 'parent_node_type_id');
    assert.equal(ChildNodeTypes.foreignKey, 'parent_node_type_id');
    const typeParent = db.models.NodeType.getAttributes().parent_node_type_id;
    assert.equal(typeParent.allowNull, true);
    assert.equal(typeParent.type.key, 'UUID');
    assert.equal(typeParent.onDelete, 'SET NULL');
    const typeId = '00000000-0000-4000-8000-000000000002';
    await assert.rejects(
      db.models.NodeType.build({ id: typeId, slug: 'type', name: 'Type', parent_node_type_id: typeId }).validate(),
      /own parent/,
    );
    assert.equal(db.models.Context.associations.Views.target, db.models.View);
    assert.equal(db.models.Context.associations.Views.foreignKey, 'context_id');
    assert.equal(db.models.View.associations.LayerInstances.target, db.models.LayerInstance);
    assert.equal(db.models.View.associations.LayerInstances.foreignKey, 'view_id');
    const { ParentLayerInstance, ChildLayerInstances } = db.models.LayerInstance.associations;
    assert.equal(ParentLayerInstance.foreignKey, 'parent_layer_instance_id');
    assert.equal(ChildLayerInstances.foreignKey, 'parent_layer_instance_id');
    const parent = db.models.LayerInstance.getAttributes().parent_layer_instance_id;
    assert.equal(parent.allowNull, true);
    assert.equal(parent.onDelete, 'SET NULL');
    const id = '00000000-0000-4000-8000-000000000001';
    await assert.rejects(
      db.models.LayerInstance.build({ id, slug: 'a', name: 'A', parent_layer_instance_id: id }).validate(),
      /own parent/,
    );
    const layers = db.models.NodeInstance.associations.LayerInstances;
    const instances = db.models.LayerInstance.associations.NodeInstances;
    assert.equal(layers.target, db.models.LayerInstance);
    assert.equal(instances.target, db.models.NodeInstance);
    assert.equal(layers.through.model, db.models.LayerInstanceNodeInstance);
    assert.equal(instances.through.model, db.models.LayerInstanceNodeInstance);
    assert.equal(db.models.LayerInstanceNodeInstance.getTableName(), 'LayerInstance_NodeInstance');
    assert.equal(layers.foreignKey, 'node_instance_id');
    assert.equal(layers.otherKey, 'layer_instance_id');
    assert.equal(instances.foreignKey, 'layer_instance_id');
    assert.equal(instances.otherKey, 'node_instance_id');
    const attributes = db.models.LayerInstanceNodeInstance.getAttributes();
    assert.equal(attributes.layer_instance_id.primaryKey, true);
    assert.equal(attributes.node_instance_id.primaryKey, true);
    const direct = db.models.View.associations.NodeInstances;
    const views = db.models.NodeInstance.associations.Views;
    assert.equal(direct.through.model, db.models.ViewNodeInstance);
    assert.equal(views.through.model, db.models.ViewNodeInstance);
    assert.equal(direct.foreignKey, 'view_id');
    assert.equal(direct.otherKey, 'node_instance_id');
    assert.equal(views.foreignKey, 'node_instance_id');
    assert.equal(views.otherKey, 'view_id');
    assert.equal(db.models.ViewNodeInstance.getTableName(), 'View_NodeInstance');
    const directAttributes = db.models.ViewNodeInstance.getAttributes();
    assert.equal(directAttributes.view_id.primaryKey, true);
    assert.equal(directAttributes.node_instance_id.primaryKey, true);
    assert.equal(db.models.Layer.associations.NodeInstances, undefined);
    assert.equal(db.sequelize.models.LayerNodeInstance, undefined);
  } finally {
    await db.close();
  }
});

test('view instance query resolves nested base layer and node associations', async (t) => {
  t.mock.method(Database.prototype, 'initialize', async () => {});
  const db = new Database('postgres://localhost/test');
  try {
    await db.ready;
    setDatabase(db);
    t.mock.method(db.models.View, 'findOne', async (options) => {
      db.models.View._conformIncludes(options, db.models.View);
      db.models.View._validateIncludedElements(options);
      const layerIncludes = options.include[0].include;
      assert.equal(layerIncludes.find((item) => item.as === 'Layer').model, db.models.Layer);
      const nodes = layerIncludes.find((item) => item.as === 'NodeInstances');
      const baseNode = nodes.include.find((item) => item.as === 'Node');
      assert.equal(baseNode.model, db.models.Node);
      assert.equal(baseNode.include.find((item) => item.as === 'NodeType').model, db.models.NodeType);
      return null;
    });
    assert.equal(await getViewInstances('context', 'view'), null);
  } finally {
    await db.close();
  }
});

test('direct node query resolves base node types and uses the snapshot transaction', async (t) => {
  t.mock.method(Database.prototype, 'initialize', async () => {});
  const db = new Database('postgres://localhost/test');
  const transaction = {};
  try {
    await db.ready;
    t.mock.method(db.models.View, 'findOne', async (options) => {
      assert.equal(options.transaction, transaction);
      return {
        get: () => ({ LayerInstances: [] }),
        getNodeInstances: async (query) => {
          assert.equal(query.transaction, transaction);
          assert.deepEqual(query.joinTableAttributes, []);
          db.models.NodeInstance._conformIncludes(query, db.models.NodeInstance);
          db.models.NodeInstance._validateIncludedElements(query);
          assert.equal(query.include[0].model, db.models.Node);
          assert.equal(query.include[0].include[0].model, db.models.NodeType);
          return [{ get: () => ({ id: 'direct', Node: { id: 'base', NodeType: { id: 'type' } } }) }];
        },
      };
    });
    const result = await getViewInstances('context', 'view', db, transaction);
    assert.deepEqual(result.direct_node_instance_ids, ['direct']);
    assert.equal(result.node_instances[0].node.node_type.id, 'type');
  } finally {
    await db.close();
  }
});

test('node types accept an optional icon name', async () => {
  const sequelize = new Sequelize('postgres://localhost/test', { logging: false });
  try {
    const { NodeType } = defineTables(sequelize);
    const icon = NodeType.getAttributes().icon_name;
    assert.equal(icon.allowNull, true);
    assert.equal(icon.type.key, 'STRING');
    const type = NodeType.build({ name: 'Fortification', slug: 'fortification', icon_name: 'castle' });
    await type.validate();
    assert.equal(type.icon_name, 'castle');
    type.icon_name = null;
    await type.validate();
  } finally {
    await sequelize.close();
  }
});

test('layers and layer instances accept nullable six-digit hex colors', async () => {
  const sequelize = new Sequelize('postgres://localhost/test', { logging: false });
  try {
    const models = defineTables(sequelize);
    for (const name of ['Layer', 'LayerInstance']) {
      const record = models[name].build({ name: 'Clan', slug: 'clan', color: '#aB12fF' });
      await record.validate();
      record.color = null;
      await record.validate();
      for (const color of ['#fff', '123456', '#12345g', '#12345678']) {
        record.color = color;
        await assert.rejects(record.validate(), /color/);
      }
    }
  } finally {
    await sequelize.close();
  }
});
