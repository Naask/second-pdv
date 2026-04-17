const express = require('express');
const {
    handleSaveOrder, handleGetOrderDetails, handleSearchOrders, handleGetAuditLog,
} = require('../controllers/orderController');
const {
    handleGetSlots, handleAddSlot, handleRemoveSlot, handleCollectSlot,
    handleUncollectSlot, handleBulkAddSlots,
} = require('../controllers/zoneController');

const router = express.Router();

router.post('/save', handleSaveOrder);
router.get('/search', handleSearchOrders);

// Slot routes — must come before /:orderId wildcard
router.get('/:orderId/slots', handleGetSlots);
router.post('/:orderId/slots', handleAddSlot);
router.post('/:orderId/slots/bulk', handleBulkAddSlots);
router.delete('/:orderId/slots/:slotId', handleRemoveSlot);
router.patch('/:orderId/slots/:slotId/collect', handleCollectSlot);
router.patch('/:orderId/slots/:slotId/uncollect', handleUncollectSlot);

// Audit log
router.get('/:orderId/audit', handleGetAuditLog);
router.get('/:orderId', handleGetOrderDetails);

module.exports = router;
