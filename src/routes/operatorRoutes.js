const express = require('express');
const { handleGetOperators, handleCreateOperator, handleVerifyPin } = require('../controllers/operatorController');
const router = express.Router();

router.get('/', handleGetOperators);
router.post('/', handleCreateOperator);
router.post('/login', handleVerifyPin);

module.exports = router;
