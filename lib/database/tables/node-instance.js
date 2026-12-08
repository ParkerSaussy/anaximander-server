const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    this.sequelize = sequelize;

    /* NODE INSTANCE */
    const NodeInstance = sequelize.define('NodeInstance', {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
            allowNull: false,
        },
        slug: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        name: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        desc_override: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        imageUrl: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        detail_url: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        alternateSpellings: {
            type: DataTypes.ARRAY(DataTypes.STRING),
            allowNull: true,
        }
    }, {
        tableName: 'NodeInstance',
    });
    return NodeInstance;
};