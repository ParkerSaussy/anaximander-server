const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    this.sequelize = sequelize;

    /* LAYER INSTANCE */
    const LayerInstance = sequelize.define('LayerInstance', {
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
        description_long: { // Description is an override/supplement to the base layer description
            type: DataTypes.TEXT,
            allowNull: true,
        },
        image_url: { // Image URL is an override/supplement to the base layer image URL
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
        detail_url: { // Detail URL is an override/supplement to the base layer detail URL
            type: DataTypes.STRING,
            allowNull: true,
        },
        geojson: { // GeoJSON coordinates can override the parent layer, i.e. provide updated coordinates as borders evolve
            type: DataTypes.JSONB,
            allowNull: true
        },
        parent_layer_instance_id: {
            type: DataTypes.UUID,
            allowNull: true,
        }
    }, {
        tableName: 'LayerInstance',
        validate: {
            notOwnParent() {
                if (this.parent_layer_instance_id && this.parent_layer_instance_id === this.id) {
                    throw new Error('A layer instance cannot be its own parent');
                }
            },
        },
    });
    return { LayerInstance };
};