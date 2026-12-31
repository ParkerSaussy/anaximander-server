const { DataTypes } = require('sequelize');

const DATE_PRECISIONS = ['year', 'month', 'day'];

// Parts finer than the precision are stored as 01 and must not be displayed.
const precisionField = () => ({
    type: DataTypes.STRING,
    allowNull: true,
    validate: { isIn: [DATE_PRECISIONS] },
});

const pairedDatePrecision = {
    datePrecisionPaired() {
        for (const field of ['startDate', 'endDate']) {
            if (Boolean(this[field]) !== Boolean(this[`${field}Precision`])) {
                throw new Error(`${field} and ${field}Precision must be set together`);
            }
        }
    },
};

module.exports = { DATE_PRECISIONS, precisionField, pairedDatePrecision };
