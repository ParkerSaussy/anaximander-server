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
        year : {
            type: DataTypes.INTEGER,
            allowNull: true,
        },
        convention: {
            type: DataTypes.ENUM('CE', 'BCE', 'BC', 'AD'),
            allowNull: true,
        }
    }, {
        tableName: 'Context',
    })
    return { Context };
};