const db = require('../../database/database');
const crypto = require('crypto');

function hashPin(pin) {
    return crypto.createHash('sha256').update(String(pin)).digest('hex');
}

function getAllOperators() {
    return db.prepare('SELECT operator_id, name FROM operators WHERE is_active = 1 ORDER BY name').all();
}

function createOperator(name, pin) {
    const operator_id = crypto.randomUUID();
    db.prepare('INSERT INTO operators (operator_id, name, pin_hash) VALUES (?, ?, ?)').run(operator_id, name, hashPin(pin));
    return { operator_id, name };
}

function verifyPin(operator_id, pin) {
    const operator = db.prepare('SELECT operator_id, name, pin_hash FROM operators WHERE operator_id = ? AND is_active = 1').get(operator_id);
    if (!operator) return null;
    if (operator.pin_hash !== hashPin(pin)) return null;
    return { operator_id: operator.operator_id, name: operator.name };
}

module.exports = { getAllOperators, createOperator, verifyPin };
