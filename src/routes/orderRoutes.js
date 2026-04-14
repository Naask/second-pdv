const express = require('express');
const {
    handleSaveOrder,
    handleGetOrderDetails,
    handleSearchOrders,
    handleGetAuditLog,
} = require('../controllers/orderController');

const router = express.Router();

router.post('/save', handleSaveOrder);
router.get('/search', handleSearchOrders);
// Specific sub-routes must come before the /:orderId wildcard
router.get('/:orderId/audit', handleGetAuditLog);
router.get('/:orderId', handleGetOrderDetails);

module.exports = router;
