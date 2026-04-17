import { getZones, createZone, deleteZone, getOccupation, collectOrderSlot, uncollectOrderSlot } from './api.js';

const TYPE_LABELS = { CABIDEIRO: 'Cabideiro', PRATELEIRA: 'Prateleira', ESPECIAL: 'Especial' };

function showMsg(text, type = 'success') {
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = `background:${type === 'error' ? '#dc3545' : '#28a745'};color:white;padding:0.75em 1.25em;border-radius:6px;font-size:0.9rem;box-shadow:0 2px 8px rgba(0,0,0,0.15)`;
    document.getElementById('msg-container').appendChild(el);
    setTimeout(() => el.remove(), 4000);
}

function renderZoneList(zones) {
    const el = document.getElementById('zone-list');
    if (!zones.length) { el.innerHTML = '<p class="empty-state">Nenhuma zona cadastrada.</p>'; return; }
    el.innerHTML = '';
    zones.forEach(z => {
        const item = document.createElement('div');
        item.className = 'zone-item';
        item.innerHTML = `
            <div class="zone-item-info">
                <span class="zone-item-name"><span class="zone-badge">${z.short_id}</span> ${z.name}</span>
                <span class="zone-item-meta">${TYPE_LABELS[z.type]} · ${z.capacity} posições</span>
            </div>
            <button class="btn btn-danger" data-zone-id="${z.zone_id}">Remover</button>
        `;
        item.querySelector('[data-zone-id]').addEventListener('click', async () => {
            if (!confirm(`Remover local "${z.name}"?`)) return;
            try {
                const updated = await deleteZone(z.zone_id);
                renderZoneList(updated);
                await loadOccupation();
                showMsg('Local removido.');
            } catch (err) { showMsg(err.message, 'error'); }
        });
        el.appendChild(item);
    });
}

function renderOccupation(data) {
    const el = document.getElementById('zone-cards');
    if (!data.length) { el.innerHTML = '<p class="empty-state">Nenhuma zona cadastrada.</p>'; return; }
    el.innerHTML = '';
    data.forEach(zone => {
        const card = document.createElement('div');
        card.className = 'zone-card';
        card.innerHTML = `
            <div class="zone-card-header">
                <span class="zone-card-title">${zone.short_id} — ${zone.name}</span>
                <span class="zone-card-stats">${zone.occupied_count} ocupado(s) · ${zone.free_count} livre(s)</span>
            </div>
            <div class="position-grid" id="grid-${zone.zone_id}"></div>
        `;
        const grid = card.querySelector(`#grid-${zone.zone_id}`);
        zone.positions.forEach(({ position, slot }) => {
            const cell = document.createElement('div');
            const isCollected = slot && slot.status === 'COLETADO';
            cell.className = `pos-cell ${slot ? (isCollected ? 'collected' : 'occupied') : 'free'}`;
            cell.innerHTML = `<span class="pos-num">${zone.short_id}-${position}</span>`;
            if (slot) {
                cell.innerHTML += `<span class="pos-order">#${slot.order_id}</span><span class="pos-customer">${slot.customer_name}</span>`;
                const actionLabel = isCollected ? '↩ Desfazer coleta' : '✓ Marcar coletado';
                cell.title = `${actionLabel}\nPedido: #${slot.order_id}\nCliente: ${slot.customer_name}${slot.description ? '\nDescrição: ' + slot.description : ''}`;
                cell.addEventListener('click', async () => {
                    try {
                        if (isCollected) {
                            await uncollectOrderSlot(slot.order_id, slot.slot_id);
                            showMsg('Slot desmarcado.');
                        } else {
                            await collectOrderSlot(slot.order_id, slot.slot_id);
                            showMsg('Slot marcado como coletado.');
                        }
                        await loadOccupation();
                    } catch (err) {
                        showMsg(err.message, 'error');
                    }
                });
            }
            grid.appendChild(cell);
        });
        el.appendChild(card);
    });
}

async function loadOccupation() {
    try {
        const data = await getOccupation();
        renderOccupation(data);
    } catch (err) { showMsg('Erro ao carregar painel: ' + err.message, 'error'); }
}

async function init() {
    try {
        const zones = await getZones();
        renderZoneList(zones);
    } catch (err) { showMsg('Erro ao carregar zonas: ' + err.message, 'error'); }
    await loadOccupation();

    document.getElementById('zone-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const name     = document.getElementById('zone-name').value.trim();
        const short_id = document.getElementById('zone-short-id').value.trim();
        const type     = document.getElementById('zone-type').value;
        const capacity = parseInt(document.getElementById('zone-capacity').value, 10);
        try {
            const zones = await createZone({ name, short_id, type, capacity });
            renderZoneList(zones);
            await loadOccupation();
            e.target.reset();
            showMsg(`Local "${name}" criado.`);
        } catch (err) { showMsg(err.message, 'error'); }
    });

    document.getElementById('refresh-btn').addEventListener('click', loadOccupation);
}

document.addEventListener('DOMContentLoaded', init);
