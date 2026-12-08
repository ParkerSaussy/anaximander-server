module.exports = (sequelize) => {
    const LayerNodeInstance = sequelize.define('LayerNodeInstance', {}, {
        tableName: 'LayerNodeInstance',
        timestamps: false,
    });
    return { LayerNodeInstance };
};
