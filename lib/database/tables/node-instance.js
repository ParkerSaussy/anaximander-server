const { DataTypes } = require('sequelize');
const { precisionField, pairedDatePrecision } = require('../datePrecision');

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
        description_long: { // Description is an override/supplement to the base node description
            type: DataTypes.TEXT,
            allowNull: true,
        },
        image_url: { // Image URL is an override/supplement to the base node image URL
            type: DataTypes.STRING,
            allowNull: true,
        },
        image_caption: {
            type: DataTypes.TEXT,
            allowNull: true,
        },
        detail_url: { // Detail URL is an override/supplement to the base node detail URL
            type: DataTypes.STRING,
            allowNull: true,
        },
        alternate_spellings: { // Alternate spellings ONLY exists at the instance level
            type: DataTypes.ARRAY(DataTypes.STRING),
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
        tableName: 'NodeInstance',
        validate: pairedDatePrecision,
    });
    return { NodeInstance };
};