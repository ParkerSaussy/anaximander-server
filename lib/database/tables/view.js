const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    this.sequelize = sequelize;

    /* VIEW */
    const View = sequelize.define('View', {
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
        },
        index: {
            type: DataTypes.INTEGER,
            allowNull: true,
        }
    }, {
        tableName: 'View',
    })
    return { View };
};