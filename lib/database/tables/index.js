const defineNode = require('./node');
const defineNodeInstance = require('./node-instance');
const defineNodeType = require('./node-type');
const defineLayer = require('./layer');
const defineLayerType = require('./layer-type');

module.exports = (sequelize) => ({
    ...defineNode(sequelize),
    ...defineNodeInstance(sequelize),
    ...defineNodeType(sequelize),
    ...defineLayer(sequelize),
    ...defineLayerType(sequelize),
});
