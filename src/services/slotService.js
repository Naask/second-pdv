const db = require('../../database/database');
const crypto = require('crypto');

function getSlotsForOrder(orderId) {
    return db.prepare(`
        SELECT os.*, z.short_id as zone_short_id, z.name as zone_name, z.capacity as zone_capacity
        FROM order_slots os
        JOIN zones z ON os.zone_id = z.zone_id
        WHERE os.order_id = ?
        ORDER BY os.created_at ASC
    `).all(orderId);
}

function addSlot(orderId, zoneId, position, description) {
    const pos = String(position);
    // Verify zone exists and position is in range
    const zone = db.prepare('SELECT * FROM zones WHERE zone_id = ?').get(zoneId);
    if (!zone) throw new Error('Zona não encontrada.');
    const posNum = parseInt(pos, 10);
    if (isNaN(posNum) || posNum < 1 || posNum > zone.capacity) {
        throw new Error(`Posição inválida. Deve ser entre 1 e ${zone.capacity}.`);
    }
    // Conflict check: same zone+position already ATIVO for a different order
    const conflict = db.prepare(`
        SELECT order_id FROM order_slots
        WHERE zone_id = ? AND position = ? AND status = 'ATIVO' AND order_id != ?
    `).get(zoneId, pos, orderId);
    if (conflict) throw new Error(`${zone.short_id}-${pos} já está ocupado pelo pedido #${conflict.order_id}.`);

    const slot_id = crypto.randomUUID();
    db.prepare(`INSERT INTO order_slots (slot_id, order_id, zone_id, position, description) VALUES (?, ?, ?, ?, ?)`)
      .run(slot_id, orderId, zoneId, pos, description || null);
    return getSlotsForOrder(orderId);
}

function removeSlot(orderId, slotId) {
    const slot = db.prepare('SELECT * FROM order_slots WHERE slot_id = ? AND order_id = ?').get(slotId, orderId);
    if (!slot) throw new Error('Local não encontrado.');
    if (slot.status === 'LIBERADO') throw new Error('Locais já liberados não podem ser removidos.');
    db.prepare('DELETE FROM order_slots WHERE slot_id = ?').run(slotId);
    return getSlotsForOrder(orderId);
}

function collectSlot(orderId, slotId) {
    const slot = db.prepare('SELECT * FROM order_slots WHERE slot_id = ? AND order_id = ?').get(slotId, orderId);
    if (!slot) throw new Error('Local não encontrado.');
    if (slot.status !== 'ATIVO') throw new Error('Local já foi coletado ou liberado.');
    db.prepare(`UPDATE order_slots SET status = 'COLETADO', collected_at = ? WHERE slot_id = ?`)
      .run(new Date().toISOString(), slotId);
    return getSlotsForOrder(orderId);
}

function uncollectSlot(orderId, slotId) {
    const slot = db.prepare('SELECT * FROM order_slots WHERE slot_id = ? AND order_id = ?').get(slotId, orderId);
    if (!slot) throw new Error('Local não encontrado.');
    if (slot.status !== 'COLETADO') throw new Error('Apenas locais coletados podem ser desfeitos.');
    db.prepare(`UPDATE order_slots SET status = 'ATIVO', collected_at = NULL WHERE slot_id = ?`).run(slotId);
    return getSlotsForOrder(orderId);
}

const addSlotsBulk = db.transaction((orderId, entries) => {
    // entries: [{zone_id, position, description}]
    for (const entry of entries) {
        const pos = String(entry.position);
        const zone = db.prepare('SELECT * FROM zones WHERE zone_id = ?').get(entry.zone_id);
        if (!zone) throw new Error(`Local "${entry.zone_id}" não encontrado.`);
        const posNum = parseInt(pos, 10);
        if (isNaN(posNum) || posNum < 1 || posNum > zone.capacity) {
            throw new Error(`Posição "${pos}" inválida para ${zone.short_id} (1–${zone.capacity}).`);
        }
        const conflict = db.prepare(`
            SELECT order_id FROM order_slots
            WHERE zone_id = ? AND position = ? AND status = 'ATIVO' AND order_id != ?
        `).get(entry.zone_id, pos, orderId);
        if (conflict) throw new Error(`${zone.short_id}-${pos} já está ocupado pelo pedido #${conflict.order_id}.`);
        db.prepare(`INSERT INTO order_slots (slot_id, order_id, zone_id, position, description) VALUES (?, ?, ?, ?, ?)`)
          .run(crypto.randomUUID(), orderId, entry.zone_id, pos, entry.description || null);
    }
    return getSlotsForOrder(orderId);
});

module.exports = { getSlotsForOrder, addSlot, removeSlot, collectSlot, uncollectSlot, addSlotsBulk };
