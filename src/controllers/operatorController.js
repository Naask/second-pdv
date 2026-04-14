const operatorService = require('../services/operatorService');

async function handleGetOperators(req, res) {
    try {
        res.json(operatorService.getAllOperators());
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
}

async function handleCreateOperator(req, res) {
    try {
        const { name, pin } = req.body;
        if (!name || !pin || !/^\d{4}$/.test(String(pin))) {
            return res.status(400).json({ message: 'Nome e PIN de 4 dígitos são obrigatórios.' });
        }
        const operator = operatorService.createOperator(name.trim(), String(pin));
        res.status(201).json(operator);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
}

async function handleVerifyPin(req, res) {
    try {
        const { operator_id, pin } = req.body;
        if (!operator_id || !pin) {
            return res.status(400).json({ message: 'operator_id e pin são obrigatórios.' });
        }
        const operator = operatorService.verifyPin(operator_id, String(pin));
        if (!operator) return res.status(401).json({ message: 'PIN incorreto.' });
        res.json(operator);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
}

module.exports = { handleGetOperators, handleCreateOperator, handleVerifyPin };
