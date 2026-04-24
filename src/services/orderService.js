// src/services/orderService.js
const db = require('../../database/database');
const crypto = require('crypto');
const ledgerService = require('./ledgerService');

function getOrderDetails(orderId) {
    const order = db.prepare('SELECT * FROM orders WHERE order_id = ?').get(orderId);
    if (!order) return null;
    const items = db.prepare(`SELECT oi.*, p.name as product_name, p.unit_of_measure FROM order_items oi JOIN products p ON oi.product_id = p.product_id WHERE oi.order_id = ?`).all(orderId);
    const payments = db.prepare('SELECT * FROM order_payments WHERE order_id = ? ORDER BY paid_at').all(orderId);
    return { ...order, items, payments };
}

function searchOrdersById(partialId) {
    const sql = `SELECT o.order_id, o.execution_status, o.payment_status, c.name as customer_name FROM orders o JOIN customers c ON o.customer_id = c.customer_id WHERE o.order_id LIKE ? ORDER BY o.created_at DESC LIMIT 10`;
    return db.prepare(sql).all(`${partialId.toUpperCase()}%`);
}

function getOrdersByCustomer(customerId) {
    const sql = `SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC`;
    return db.prepare(sql).all(customerId);
}

// --- LÓGICA REVERTIDA PARA A VERSÃO ORIGINAL ---
const saveOrder = db.transaction((orderData) => {
    const {
        order_id, customer_id, execution_status, pickup_datetime, completed_at, paid_at, created_at, items, payments = [],
        planned_wash_datetime, actual_wash_datetime, planned_iron_datetime, actual_iron_datetime,
        customer_notes, internal_notes,
        operator_id
    } = orderData;

    const totalAmount = items ? items.reduce((sum, item) => sum + Math.round((item.unit_price || 0) * (item.quantity || 0)), 0) : 0;
    const totalToPayWithBalance = (payments || []).filter(p => p.method.toUpperCase() === 'SALDO').reduce((sum, p) => sum + p.amount, 0);
    if (totalToPayWithBalance > 0) {
        ledgerService.syncSaleTransactionForOrder(customer_id, order_id, totalToPayWithBalance);
    }
    const existingOrder = db.prepare('SELECT order_id FROM orders WHERE order_id = ?').get(order_id);
    const isNew = !existingOrder;
    if (isNew) {
        const createSql = `INSERT INTO orders (order_id, customer_id, execution_status, payment_status, total_amount, pickup_datetime, completed_at, paid_at, planned_wash_datetime, actual_wash_datetime, planned_iron_datetime, actual_iron_datetime, customer_notes, internal_notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
        db.prepare(createSql).run(order_id, customer_id, execution_status, 'AGUARDANDO_PAGAMENTO', totalAmount, pickup_datetime, completed_at, paid_at, planned_wash_datetime, actual_wash_datetime, planned_iron_datetime, actual_iron_datetime, customer_notes || null, internal_notes || null);
    } else {
        const updateSql = `UPDATE orders SET customer_id = ?, execution_status = ?, total_amount = ?, pickup_datetime = ?, completed_at = ?, paid_at = ?, created_at = ?, planned_wash_datetime = ?, actual_wash_datetime = ?, planned_iron_datetime = ?, actual_iron_datetime = ?, customer_notes = ?, internal_notes = ? WHERE order_id = ?`;
        db.prepare(updateSql).run(customer_id, execution_status, totalAmount, pickup_datetime, completed_at, paid_at, created_at, planned_wash_datetime, actual_wash_datetime, planned_iron_datetime, actual_iron_datetime, customer_notes || null, internal_notes || null, order_id);
    }
    db.prepare('DELETE FROM order_items WHERE order_id = ?').run(order_id);
    if (items && items.length > 0) {
        const itemInsert = db.prepare(`INSERT INTO order_items (order_id, product_id, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?)`);
        for (const item of items) {
            itemInsert.run(order_id, item.product_id, item.quantity, item.unit_price, Math.round(item.unit_price * item.quantity));
        }
    }
    db.prepare('DELETE FROM order_payments WHERE order_id = ?').run(order_id);
    if (payments && payments.length > 0) {
        const paymentInsert = db.prepare(`INSERT INTO order_payments (payment_id, order_id, method, amount, paid_at) VALUES (?, ?, ?, ?, ?)`);
        for (const payment of payments) {
            const paymentId = crypto.randomUUID();
            paymentInsert.run(paymentId, order_id, payment.method.toUpperCase(), payment.amount, payment.paid_at);
        }
    }
    const totalPaid = (payments || []).reduce((sum, p) => sum + p.amount, 0);
    let newPaymentStatus = 'AGUARDANDO_PAGAMENTO';
    if (totalPaid > 0) newPaymentStatus = totalPaid >= totalAmount ? 'PAGO' : 'PAGO_PARCIALMENTE';
    db.prepare('UPDATE orders SET payment_status = ? WHERE order_id = ?').run(newPaymentStatus, order_id);

    // Slot business rules
    if (['AGUARDANDO_RETIRADA', 'AGUARDANDO_ENTREGA'].includes(execution_status)) {
        const cnt = db.prepare(`SELECT COUNT(*) as c FROM order_slots WHERE order_id = ? AND status IN ('ATIVO','COLETADO')`).get(order_id).c;
        if (cnt === 0) throw new Error('Registre ao menos um slot de armazenagem antes de marcar o pedido como pronto.');
    }
    if (execution_status === 'CONCLUIDO') {
        const total = db.prepare(`SELECT COUNT(*) as c FROM order_slots WHERE order_id = ? AND status IN ('ATIVO','COLETADO')`).get(order_id).c;
        if (total === 0) throw new Error('Registre ao menos um slot de armazenagem antes de concluir o pedido.');
        const uncollected = db.prepare(`SELECT COUNT(*) as c FROM order_slots WHERE order_id = ? AND status = 'ATIVO'`).get(order_id).c;
        if (uncollected > 0) throw new Error('Colete todos os slots antes de concluir o pedido.');
        db.prepare(`UPDATE order_slots SET status = 'LIBERADO', released_at = ? WHERE order_id = ? AND status = 'COLETADO'`)
          .run(new Date().toISOString(), order_id);
    }

    // Audit log — always recorded, operator may be null
    const operatorRow = operator_id
        ? db.prepare('SELECT name FROM operators WHERE operator_id = ?').get(operator_id)
        : null;
    db.prepare(`
        INSERT INTO order_audit_log (log_id, order_id, operator_id, operator_name, action, details)
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(
        crypto.randomUUID(),
        order_id,
        operator_id || null,
        operatorRow ? operatorRow.name : null,
        isNew ? 'CRIADO' : 'ATUALIZADO',
        JSON.stringify({
            execution_status,
            payment_status: newPaymentStatus,
            total_amount: totalAmount,
            items_count: items ? items.length : 0,
            payments_count: (payments || []).length,
        })
    );

    return getOrderDetails(order_id);
});


function getOrdersForDateRange(startDate, endDate) {
    const sql = `
        SELECT
            o.order_id,
            c.name as customer_name,
            o.total_amount,
            o.pickup_datetime,
            o.execution_status,
            o.planned_wash_datetime,
            o.planned_iron_datetime,
            CASE WHEN o.actual_wash_datetime IS NOT NULL THEN 1 ELSE 0 END as is_washed,
            CASE WHEN o.actual_iron_datetime IS NOT NULL THEN 1 ELSE 0 END as is_passed,
            0 as is_packed
        FROM orders o
        JOIN customers c ON o.customer_id = c.customer_id
        WHERE
            date(o.pickup_datetime) BETWEEN date(?) AND date(?) OR
            date(o.planned_wash_datetime) BETWEEN date(?) AND date(?) OR
            date(o.planned_iron_datetime) BETWEEN date(?) AND date(?)
    `;
    const orders = db.prepare(sql).all(startDate, endDate, startDate, endDate, startDate, endDate);
    if (orders.length === 0) return orders;

    const placeholders = orders.map(() => '?').join(',');
    const itemRows = db.prepare(`
        SELECT oi.order_id, p.name AS product_name, p.unit_of_measure, SUM(oi.quantity) AS quantity, SUM(oi.total_price) AS total_price
        FROM order_items oi
        JOIN products p ON oi.product_id = p.product_id
        WHERE oi.order_id IN (${placeholders})
        GROUP BY oi.order_id, p.product_id
    `).all(...orders.map(o => o.order_id));

    const itemsByOrder = {};
    itemRows.forEach(row => {
        if (!itemsByOrder[row.order_id]) itemsByOrder[row.order_id] = [];
        itemsByOrder[row.order_id].push(row);
    });

    return orders.map(order => ({ ...order, items: itemsByOrder[order.order_id] || [] }));
}


function scheduleTask(orderId, taskType, scheduleDate) {
    const fieldMap = {
        'wash': 'planned_wash_datetime',
        'pass': 'planned_iron_datetime'
    };
    const fieldName = fieldMap[taskType];
    if (!fieldName) throw new Error('Tipo de tarefa inválido.');
    
    const dbValue = scheduleDate instanceof Date ? scheduleDate.toISOString() : scheduleDate;

    const sql = `UPDATE orders SET ${fieldName} = ? WHERE order_id = ?`;
    const info = db.prepare(sql).run(dbValue, orderId); 
    if (info.changes === 0) throw new Error('Pedido não encontrado.');
}

function cancelSchedule(orderId, taskType) {
    return scheduleTask(orderId, taskType, null);
}

function updateOrderStatus(orderId, statusType, statusValue) {
    const fieldMap = {
        'is_washed': 'actual_wash_datetime',
        'is_passed': 'actual_iron_datetime'
    };
    const dbField = fieldMap[statusType];
    if (!dbField) {
        console.warn(`Tentativa de atualizar um estado não mapeado: ${statusType}`);
        return;
    }
    const dbValue = statusValue ? new Date().toISOString() : null;
    const sql = `UPDATE orders SET ${dbField} = ? WHERE order_id = ?`;
    const info = db.prepare(sql).run(dbValue, orderId);
    if (info.changes === 0) throw new Error('Pedido não encontrado.');
}

function getOrderAuditLog(orderId) {
    return db.prepare('SELECT * FROM order_audit_log WHERE order_id = ? ORDER BY timestamp DESC').all(orderId);
}

module.exports = {
    saveOrder,
    getOrderDetails,
    searchOrdersById,
    getOrdersByCustomer,
    getOrdersForDateRange,
    scheduleTask,
    cancelSchedule,
    updateOrderStatus,
    getOrderAuditLog,
};