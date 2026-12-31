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
        description_long: {
            type: DataTypes.TEXT,
            allowNull: true,
        },
        detail_url: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        timeframe: {
            type: DataTypes.STRING,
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