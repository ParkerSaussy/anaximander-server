const defineNode = require('./node');
const defineNodeInstance = require('./node-instance');
const defineNodeType = require('./node-type');
const defineLayer = require('./layer');
const defineLayerType = require('./layer-type');
const defineLayerInstance = require('./layer-instance');
const defineLayerInstanceNodeInstance = require('./layer-instance-node-instance');
const defineContext = require('./context');
const defineContextType = require('./context-type');
const defineView = require('./view');
const defineViewType = require('./view-type');
const defineViewNodeInstance = require('./view-node-instance');

module.exports = (sequelize) => ({
    ...defineNode(sequelize),
    ...defineNodeInstance(sequelize),
    ...defineNodeType(sequelize),
    ...defineLayer(sequelize),
    ...defineLayerType(sequelize),
    ...defineLayerInstance(sequelize),
    ...defineLayerInstanceNodeInstance(sequelize),
    ...defineContext(sequelize),
    ...defineContextType(sequelize),
    ...defineView(sequelize),
    ...defineViewType(sequelize),
    ...defineViewNodeInstance(sequelize),
});
