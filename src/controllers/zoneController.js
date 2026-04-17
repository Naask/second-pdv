const zoneService = require('../services/zoneService');
const slotService = require('../services/slotService');


async function handleGetZones(req, res) {
    try { res.json(zoneService.getAllZones()); }
    catch (err) { res.status(500).json({ message: err.message }); }
}

async function handleGetOccupation(req, res) {
    try { res.json(zoneService.getOccupation()); }
    catch (err) { res.status(500).json({ message: err.message }); }
}

async function handleCreateZone(req, res) {
    try {
        const { name, short_id, type, capacity } = req.body;
        if (!name || !short_id || !type || !capacity) {
            return res.status(400).json({ message: 'name, short_id, type e capacity são obrigatórios.' });
        }
        const validTypes = ['CABIDEIRO', 'PRATELEIRA', 'ESPECIAL'];
        if (!validTypes.includes(type)) {
            return res.status(400).json({ message: `type deve ser: ${validTypes.join(', ')}.` });
        }
        const cap = parseInt(capacity, 10);
        if (isNaN(cap) || cap < 1) {
            return res.status(400).json({ message: 'capacity deve ser um número inteiro positivo.' });
        }
        const zones = zoneService.createZone(name, short_id, type, cap);
        res.status(201).json(zones);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
}

async function handleDeleteZone(req, res) {
    try {
        const zones = zoneService.deleteZone(req.params.zoneId);
        res.json(zones);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
}

async function handleGetSlots(req, res) {
    try { res.json(slotService.getSlotsForOrder(req.params.orderId)); }
    catch (err) { res.status(500).json({ message: err.message }); }
}

async function handleAddSlot(req, res) {
    try {
        const { zone_id, position, description } = req.body;
        if (!zone_id || !position) return res.status(400).json({ message: 'zone_id e position são obrigatórios.' });
        const slots = slotService.addSlot(req.params.orderId, zone_id, position, description);
        res.status(201).json(slots);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
}

async function handleRemoveSlot(req, res) {
    try {
        const slots = slotService.removeSlot(req.params.orderId, req.params.slotId);
        res.json(slots);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
}

async function handleCollectSlot(req, res) {
    try {
        const slots = slotService.collectSlot(req.params.orderId, req.params.slotId);
        res.json(slots);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
}

async function handleUncollectSlot(req, res) {
    try {
        const slots = slotService.uncollectSlot(req.params.orderId, req.params.slotId);
        res.json(slots);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
}

async function handleBulkAddSlots(req, res) {
    try {
        const { slots } = req.body;
        if (!Array.isArray(slots) || slots.length === 0) {
            return res.status(400).json({ message: 'Lista de locais inválida.' });
        }
        const result = slotService.addSlotsBulk(req.params.orderId, slots);
        res.status(201).json(result);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
}

module.exports = {
    handleGetZones, handleGetOccupation, handleCreateZone, handleDeleteZone,
    handleGetSlots, handleAddSlot, handleRemoveSlot, handleCollectSlot,
    handleUncollectSlot, handleBulkAddSlots,
};
