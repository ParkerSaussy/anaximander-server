const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    this.sequelize = sequelize;

    /* LAYER */
    const Layer = sequelize.define('Layer', {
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
        color: {
            type: DataTypes.STRING(7),
            allowNull: true,
            validate: { is: /^#[0-9a-f]{6}$/i },
        },
        description_long: {
            type: DataTypes.TEXT,
            allowNull: true,
        },
        image_url: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        image_caption: {
            type: DataTypes.TEXT,
            allowNull: true,
        },
        label_icon_url: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        detail_url: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        geojson: { // GeoJSON coordinates for the layer - will figure on how to write these later
            type: DataTypes.JSONB,
            allowNull: true
        } // GeoJSON coordinates for the layer - will figure on how to write these later
    }, {
        tableName: 'Layer',
    });
    return { Layer };
};