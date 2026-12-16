module.exports = (sequelize) => {
    const LayerInstanceNodeInstance = sequelize.define('LayerInstanceNodeInstance', {}, {
        tableName: 'LayerInstance_NodeInstance',
        timestamps: false,
    });
    return { LayerInstanceNodeInstance };
};
