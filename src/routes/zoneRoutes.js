const express = require('express');
const {
    handleGetZones, handleGetOccupation, handleCreateZone, handleDeleteZone,
} = require('../controllers/zoneController');
const router = express.Router();

// /occupation must come before /:zoneId
router.get('/occupation', handleGetOccupation);
router.get('/', handleGetZones);
router.post('/', handleCreateZone);
router.delete('/:zoneId', handleDeleteZone);

module.exports = router;
