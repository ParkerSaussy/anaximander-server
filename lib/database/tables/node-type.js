const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    this.sequelize = sequelize;

    /* NODE TYPE */
    const NodeType = sequelize.define('NodeType', {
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
        description: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        icon_name: {
            type: DataTypes.STRING,
            allowNull: true,
        }
    }, {
        tableName: 'NodeType',
    });
    return { NodeType };
}