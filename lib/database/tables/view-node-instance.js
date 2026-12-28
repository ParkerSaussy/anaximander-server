module.exports = (sequelize) => {
    const ViewNodeInstance = sequelize.define('ViewNodeInstance', {}, {
        tableName: 'View_NodeInstance',
        timestamps: false,
    });
    return { ViewNodeInstance };
};
