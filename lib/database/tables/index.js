const defineNode = require('./node');
const defineNodeInstance = require('./node-instance');
const defineNodeType = require('./node-type');

module.exports = (sequelize) => ({
    ...defineNode(sequelize),
    ...defineNodeInstance(sequelize),
    ...defineNodeType(sequelize),
});
