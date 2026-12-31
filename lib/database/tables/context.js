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
        },
        detail_url: {
            type: DataTypes.STRING,
            allowNull: true
        },
        // The map's initial "frame" for this context: where the camera is
        // centered and how zoomed in it is. Mirrors the `center`/`zoom`
        // options MapLibre GL JS accepts when constructing a map.
        center_lat: {
            type: DataTypes.FLOAT,
            allowNull: true
        },
        center_lng: {
            type: DataTypes.FLOAT,
            allowNull: true
        },
        zoom: {
            type: DataTypes.FLOAT,
            allowNull: true
        }
    }, {
        tableName: 'Context',
    })
    return { Context };
};