const { DataTypes } = require('sequelize');
const { precisionField, pairedDatePrecision } = require('../datePrecision');

module.exports = (sequelize) => {
    this.sequelize = sequelize;

    /* NODE */
    const Node = this.sequelize.define('Node', {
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
        lat: {
            type: DataTypes.DOUBLE,
            allowNull: false,
        },
        long: {
            type: DataTypes.DOUBLE,
            allowNull: false,
        },
        description_long: {
            type: DataTypes.TEXT,
            allowNull: true,
        },
        founded: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        size: {
            type: DataTypes.INTEGER,
            allowNull: false,
        },
        image_url: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        image_caption: {
            type: DataTypes.TEXT,
            allowNull: true,
        },
        detail_url: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        startDate: {
            type: DataTypes.DATE,
            allowNull: true,
        },
        endDate: {
            type: DataTypes.DATE,
            allowNull: true,
        },
        startDatePrecision: precisionField(),
        endDatePrecision: precisionField(),
    }, {
        tableName: 'Node',
        validate: pairedDatePrecision,
    });

    return { Node };
};