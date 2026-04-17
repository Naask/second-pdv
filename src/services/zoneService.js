const db = require('../../database/database');
const crypto = require('crypto');

function getAllZones() {
    return db.prepare('SELECT * FROM zones ORDER BY short_id').all();
}

function createZone(name, shortId, type, capacity) {
    const existing = db.prepare('SELECT 1 FROM zones WHERE short_id = ?').get(shortId.toUpperCase());
    if (existing) throw new Error(`Identificador "${shortId.toUpperCase()}" já está em uso.`);
    const zone_id = crypto.randomUUID();
    db.prepare('INSERT INTO zones (zone_id, short_id, name, type, capacity) VALUES (?, ?, ?, ?, ?)').run(
        zone_id, shortId.toUpperCase(), name, type, capacity
    );
    return getAllZones();
}

function deleteZone(zoneId) {
    const active = db.prepare(`SELECT 1 FROM order_slots WHERE zone_id = ? AND status IN ('ATIVO','COLETADO')`).get(zoneId);
    if (active) throw new Error('Zona possui slots ativos. Libere todos os slots antes de remover a zona.');
    const info = db.prepare('DELETE FROM zones WHERE zone_id = ?').run(zoneId);
    if (info.changes === 0) throw new Error('Zona não encontrada.');
    return getAllZones();
}

function getOccupation() {
    const zones = db.prepare('SELECT * FROM zones ORDER BY short_id').all();
    const activeSlots = db.prepare(`
        SELECT os.slot_id, os.order_id, os.zone_id, os.position, os.description, os.status,
               c.name as customer_name
        FROM order_slots os
        JOIN orders o ON os.order_id = o.order_id
        JOIN customers c ON o.customer_id = c.customer_id
        WHERE os.status IN ('ATIVO', 'COLETADO')
    `).all();

    return zones.map(zone => {
        const zoneSlots = activeSlots.filter(s => s.zone_id === zone.zone_id);
        const slotByPos = {};
        zoneSlots.forEach(s => { slotByPos[s.position] = s; });

        const positions = [];
        for (let i = 1; i <= zone.capacity; i++) {
            const pos = String(i);
            positions.push({ position: pos, slot: slotByPos[pos] || null });
        }
        // include any out-of-range slots that still exist
        zoneSlots.forEach(s => {
            const n = parseInt(s.position, 10);
            if (isNaN(n) || n < 1 || n > zone.capacity) {
                positions.push({ position: s.position, slot: s });
            }
        });

        return {
            ...zone,
            positions,
            occupied_count: zoneSlots.length,
            free_count: zone.capacity - zoneSlots.filter(s => {
                const n = parseInt(s.position, 10);
                return !isNaN(n) && n >= 1 && n <= zone.capacity;
            }).length,
        };
    });
}

module.exports = { getAllZones, createZone, deleteZone, getOccupation };
