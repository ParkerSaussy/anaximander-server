const { Sequelize } = require('sequelize');

/** Postgres advisory-lock key: one schema change at a time, across every server and deploy. */
const MIGRATION_LOCK = 72016001;

/**
 * The database and its models. The schema is changed in ONE place: `migrate()`
 * (npm run migrate, before starting a new release), under an advisory lock.
 * Migrations only add tables and columns: existing columns, types and data are
 * preserved. Type changes and required-field backfills need explicit migrations.
 * Starting a server or script checks the schema but never changes it.
 *
 *   mode "script" (default) and "server": `ready` rejects if the database cannot
 *                  be reached or a modeled table/column is missing.
 *   mode "migrate" `ready` resolves after migrate().
 */
module.exports = class Database {
    constructor(connectionString, { mode = "script", log = console.log } = {}) {
        if (!["script", "server", "migrate"].includes(mode)) {
            throw new Error(`Unsupported database mode: ${mode}`);
        }
        this.sequelize = new Sequelize(connectionString, { 
            dialect: 'postgres',
            logging: false,
            dialectOptions: {
                family: 4,
                ssl: {
                    require: true,
                    rejectUnauthorized: false,
                }
            }
        });
        this.options = { mode, log };
        this.state = { ready: false, reason: "starting", at: new Date().toISOString() };

        /* //////////////////  DEFINE TABLES //////////////////*/
        this.models = require('./tables')(this.sequelize);
        const { Node, NodeInstance, NodeType } = this.models;
        const { Layer, LayerType, LayerNodeInstance, LayerInstance } = this.models;
        const { Context, ContextType } = this.models;
        const { View, ViewType } = this.models;

        /* //////////////////  DEFINE ASSOCIATIONS //////////////////*/
        NodeInstance.belongsTo(Node, { foreignKey: 'node_id' });
        Node.hasMany(NodeInstance, { foreignKey: 'node_id' });

        Node.belongsTo(NodeType, { foreignKey: 'node_type_id' });
        NodeType.hasMany(Node, { foreignKey: 'node_type_id' });
        
        NodeInstance.belongsTo(NodeType, { foreignKey: 'node_type_id' });
        NodeType.hasMany(NodeInstance, { foreignKey: 'node_type_id' });

        Context.belongsTo(ContextType, { foreignKey: 'context_type_id' });
        ContextType.hasMany(Context, { foreignKey: 'context_type_id' });

        Layer.belongsTo(LayerType, { foreignKey: 'layer_type_id' });
        LayerType.hasMany(Layer, { foreignKey: 'layer_type_id' });

        View.belongsTo(ViewType, { foreignKey: 'view_type_id' });
        ViewType.hasMany(View, { foreignKey: 'view_type_id' });

        Layer.belongsTo(Layer, { foreignKey: 'parent_layer_id' });
        Layer.hasMany(Layer, { foreignKey: 'parent_layer_id' });

        Layer.belongsToMany(NodeInstance, {
            through: LayerNodeInstance, foreignKey: 'layer_id', otherKey: 'node_instance_id',
        });
        NodeInstance.belongsToMany(Layer, {
            through: LayerNodeInstance, foreignKey: 'node_instance_id', otherKey: 'layer_id',
        });

        LayerInstance.belongsTo(Layer, { foreignKey: 'layer_id' });
        Layer.hasMany(LayerInstance, { foreignKey: 'layer_id' });

        this.ready = this.initialize();
    }

    async initialize() {
        try {
            await this.sequelize.authenticate();
            if (this.options.mode === "migrate") {
                await this.migrate();
            } else {
                const gaps = await this.schemaGaps();
                if (gaps.length) {
                    throw new Error(`❌ Database schema is behind: ${gaps.join(", ")}. Run npm run migrate.`);
                }
            }
            this.state = { ready: true, reason: null, at: new Date().toISOString() };
        } catch (error) {
            this.state = { ready: false, reason: error.message, at: new Date().toISOString() };
            this.options.log(`❌ Database initialization failed: ${error.message}`);
            throw error;
        }
    }

    async schemaGaps() {
        const queryInterface = this.sequelize.getQueryInterface();
        const gaps = [];
        for (const model of Object.values(this.models)) {
            const table = model.getTableName();
            if (!await queryInterface.tableExists(table)) {
                gaps.push(`missing table ${model.name}`);
                continue;
            }
            const columns = await queryInterface.describeTable(table);
            for (const attribute of Object.values(model.getAttributes())) {
                if (attribute.type instanceof Sequelize.VIRTUAL) {
                    continue;
                }
                if (!Object.prototype.hasOwnProperty.call(columns, attribute.field)) {
                    gaps.push(`${model.name}.${attribute.field}`);
                }
            }
        }
        return gaps;
    }

    async migrate() {
        await this.sequelize.transaction(async (transaction) => {
            await this.sequelize.query(
                "SELECT pg_advisory_xact_lock(:key)",
                { replacements: { key: MIGRATION_LOCK }, transaction }
            );
            // drop:false also disables Sequelize's automatic changes to existing columns.
            await this.sequelize.sync({ alter: { drop: false }, force: false, transaction });
        });
        this.options.log("Database migration completed without dropping existing tables or columns.");
    }

    async close() {
        await this.sequelize.close();
    }
}
