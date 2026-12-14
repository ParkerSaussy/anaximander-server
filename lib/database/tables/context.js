const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    this.sequelize = sequelize;

    /* CONTEXT */
    const Context = sequelize.define('Context', {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
            allowNull: false,
        },
        name: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        slug: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        time_range: {
            type: DataTypes.STRING,
            allowNull: true
        },
        description_long: {
            type: DataTypes.TEXT,
            allowNull: true
        }
    }, {
        tableName: 'Context',
    })
    return { Context };
};