// public/js/ui.js
// Objeto de elementos atualizado com as novas referências de UI
// OBJETO DE ELEMENTOS COMPLETO E CORRIGIDO
const elements = {
    loadingOverlay: document.getElementById('loading-overlay'),
    messageContainer: document.getElementById('message-container'),

    // --- Cabeçalho ---
    orderIdDisplay: document.getElementById('order-id-display'),
    customerSearchInput: document.getElementById('customer-search-input'),
    customerSuggestions: document.getElementById('customer-suggestions'),
    customerNameDisplay: document.getElementById('customer-name-display'),
    newCustomerBtn: document.getElementById('new-customer-btn'),
    editCustomerBtn: document.getElementById('edit-customer-btn'),
    managePricesBtn: document.getElementById('manage-prices-btn'),
    headerCustomerBalance: document.getElementById('header-customer-balance'),
    addPackageBtn: document.getElementById('add-package-btn'),
    viewCustomerOrdersBtn: document.getElementById('view-customer-orders-btn'),

    // --- Painel de Produtos ---
    productSearchInput: document.getElementById('product-search-input'),
    categoryPanel: document.getElementById('category-panel'),
    productList: document.getElementById('product-list'),
    productCardTemplate: document.getElementById('product-card-template'),
    
    // --- Painel de Pedido ---
    orderItemsTbody: document.getElementById('order-items-tbody'),
    summaryFooter: document.querySelector('.summary-footer'),
    footerItemCount: document.getElementById('footer-item-count'),
    footerSubtotal: document.getElementById('footer-subtotal'),
    footerTotal: document.getElementById('footer-total'),

    // --- Painel de Ações ---
    pickupDatetimeInput: document.getElementById('pickup-datetime-input'),
    executionStatusOptions: document.getElementById('execution-status-options'),
    printReceiptBtn: document.getElementById('print-receipt-btn'),
    editDatesBtn: document.getElementById('edit-dates-btn'),

    // --- Elementos de Pagamento (Restaurados) ---
    paymentStatusDisplay: document.getElementById('payment-status-display'),
    paymentTotalDue: document.getElementById('payment-total-due'),
    paymentApplied: document.getElementById('payment-applied'),
    paymentRemaining: document.getElementById('payment-remaining'),
    paymentMethods: document.getElementById('payment-methods'),
    stagedPaymentsList: document.getElementById('staged-payments-list'),

    // --- Modais ---
    newCustomerModal: document.getElementById('new-customer-modal'),
    newCustomerForm: document.getElementById('new-customer-form'),
    customerOrdersModal: document.getElementById('customer-orders-modal'),
    priceManagementModal: document.getElementById('price-management-modal'),
    editDatesModal: document.getElementById('edit-dates-modal'),
};

export const formatCurrency = (amountInCents) => (amountInCents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const showLoading = (isLoading) => elements.loadingOverlay.classList.toggle('hidden', !isLoading);
export const toggleModal = (modalId, show) => document.getElementById(modalId).classList.toggle('hidden', !show);
export const getISODateString = (date = new Date()) => new Date(date.getTime() - (date.getTimezoneOffset() * 60000)).toISOString().slice(0, 16);

export function showMessage(message, type = 'success') {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${type}`;
    messageDiv.textContent = message;
    elements.messageContainer.appendChild(messageDiv);
    setTimeout(() => messageDiv.remove(), 4000);
}

export function renderCategories(categories, onSelect) {
    elements.categoryPanel.innerHTML = '';
    const allButton = document.createElement('button');
    allButton.className = 'category-button selected';
    allButton.textContent = 'TODAS';
    allButton.dataset.category = 'TODAS';
    allButton.addEventListener('click', () => {
        document.querySelectorAll('.category-button').forEach(btn => btn.classList.remove('selected'));
        allButton.classList.add('selected');
        onSelect('TODAS');
    });
    elements.categoryPanel.appendChild(allButton);
    categories.forEach(category => {
        const btn = document.createElement('button');
        btn.className = 'category-button';
        btn.textContent = category;
        btn.dataset.category = category;
        btn.addEventListener('click', () => {
             document.querySelectorAll('.category-button').forEach(b => b.classList.remove('selected'));
             btn.classList.add('selected');
             onSelect(category);
        });
        elements.categoryPanel.appendChild(btn);
    });
}

export function renderProducts(products, onSelect) {
    elements.productList.innerHTML = '';
    products.forEach(product => {
        const card = elements.productCardTemplate.content.cloneNode(true);
        const cardElement = card.querySelector('.product-card');
        cardElement.querySelector('.product-name').textContent = product.name;
        cardElement.querySelector('.product-price').textContent = formatCurrency(product.price);
        cardElement.dataset.productId = product.product_id;
        cardElement.dataset.category = product.category;
        cardElement.addEventListener('click', () => onSelect(product));
        elements.productList.appendChild(cardElement);
    });
}

export function filterProducts(category) {
    const products = elements.productList.querySelectorAll('.product-card');
    products.forEach(p => {
        p.classList.toggle('hidden', category !== 'TODAS' && p.dataset.category !== category);
    });
}

function renderOrderItems(items, onRemove, onQuantityChange) {
    elements.orderItemsTbody.innerHTML = '';
    if (!items || items.length === 0) {
        elements.orderItemsTbody.innerHTML = '<tr><td colspan="5">Adicione produtos ao pedido.</td></tr>';
        return;
    }
    items.forEach(item => {
        const row = document.createElement('tr');
        const itemId = item.order_item_id || item.temp_id;
        const itemTotalPrice = (item.unit_price || 0) * (item.quantity || 0);
        row.innerHTML = `
            <td><input type="number" class="quantity-input" value="${item.quantity}" data-item-id="${itemId}" min="0.1" step="${item.unit_of_measure === 'KG' ? '0.1' : '1'}"></td>
            <td>${item.product_name}</td>
            <td>${formatCurrency(item.unit_price)}</td>
            <td>${formatCurrency(itemTotalPrice)}</td>
            <td><button class="remove-item-btn" data-item-id="${itemId}">&times;</button></td>
        `;
        row.querySelector('.remove-item-btn').addEventListener('click', (e) => onRemove(e.target.dataset.itemId));
        row.querySelector('.quantity-input').addEventListener('change', (e) => {
            onQuantityChange(e.target.dataset.itemId, parseFloat(e.target.value))
        });
        elements.orderItemsTbody.appendChild(row);
    });
}

function updateSummaryFooter(order) {
    const itemCount = order?.items?.length || 0;
    const totalAmount = order?.total_amount || 0;
    elements.footerItemCount.textContent = `ITENS: ${itemCount}`;
    elements.footerSubtotal.textContent = `SUBTOTAL: ${formatCurrency(totalAmount)}`;
    elements.footerTotal.textContent = `TOTAL: ${formatCurrency(totalAmount)}`;
}

function renderPaymentDetails(order, balance) {
    const totalAmount = order?.total_amount || 0;
    const allPayments = [...(order?.payments || []), ...(order?.stagedPayments || [])];
    const totalPaid = allPayments.reduce((sum, p) => sum + p.amount, 0);
    const remaining = totalAmount - totalPaid;
    const customerBalance = balance?.totalBalance || 0;

    elements.paymentStatusDisplay.textContent = (order?.payment_status || 'AGUARDANDO').replace(/_/g, ' ');
    elements.paymentTotalDue.textContent = formatCurrency(totalAmount);
    elements.paymentApplied.textContent = formatCurrency(totalPaid);
    elements.paymentRemaining.textContent = formatCurrency(remaining);

    elements.paymentMethods.querySelectorAll('button').forEach(btn => {
        const method = btn.dataset.method.toUpperCase();
        if (method === 'SALDO') {
            btn.disabled = remaining <= 0 || customerBalance <= 0;
        } else {
            btn.disabled = remaining <= 0;
        }
    });
}

function renderStagedPayments(payments, onRemove) {
    elements.stagedPaymentsList.innerHTML = '';
    payments.forEach(p => {
        const li = document.createElement('li');
        li.innerHTML = `
            <span>${p.method}: ${formatCurrency(p.amount)}</span>
            <button class="remove-payment-btn" data-payment-id="${p.id}">&times;</button>
        `;
        // O listener de clique agora é adicionado na função init, de forma delegada.
        elements.stagedPaymentsList.appendChild(li);
    });
}

export function renderOrder(order, balance, callbacks) {
    if (!order) {
        resetOrderView(false);
        return;
    }
    elements.orderIdDisplay.textContent = order.isNew ? 'Pedido #NOVO' : `Pedido #${order.order_id}`;
    
    // Habilita ou desabilita botões com base no estado do pedido
    elements.printReceiptBtn.disabled = !!order.isNew;
    elements.editDatesBtn.disabled = !!order.isNew;
    const addSlotBtn = document.getElementById('add-slot-btn');
    if (addSlotBtn) addSlotBtn.disabled = !!order.isNew;
    
    // Renderiza as diferentes partes da UI do pedido
    renderOrderItems(order.items, callbacks.onRemoveItem, callbacks.onQuantityChange);
    updateSummaryFooter(order);
    renderPaymentDetails(order, balance);
    renderStagedPayments(order.stagedPayments || [], callbacks.onRemoveStagedPayment);

    // --- A LINHA QUE FALTAVA FOI ADICIONADA DE VOLTA ABAIXO ---
    // Garante que a data de retirada seja preenchida ao carregar um pedido
    elements.pickupDatetimeInput.value = order.pickup_datetime ? getISODateString(new Date(order.pickup_datetime)) : '';

    // Lógica para atualizar a aparência dos botões de status
    elements.executionStatusOptions.querySelectorAll('.option-button').forEach(btn => {
        const isSelected = btn.dataset.status === order.execution_status;
        btn.classList.toggle('selected', isSelected);
        btn.classList.remove('status-green-light', 'status-green-dark');
        if (isSelected && ['AGUARDANDO_RETIRADA', 'AGUARDANDO_ENTREGA'].includes(order.execution_status)) {
            btn.classList.add('status-green-light');
        }
    });
}

export function renderCustomerInfo(customer, balance) {
    if (customer) {
        // --- SE UM CLIENTE ESTÁ SELECIONADO ---
        elements.customerNameDisplay.textContent = customer.name;
        elements.headerCustomerBalance.textContent = `Saldo: ${formatCurrency(balance.totalBalance)}`;
        elements.headerCustomerBalance.style.display = 'inline-block';
        
        // Habilita todos os botões relacionados ao cliente
        elements.viewCustomerOrdersBtn.disabled = false;
        elements.editCustomerBtn.disabled = false;
        elements.addPackageBtn.disabled = false;
        elements.managePricesBtn.disabled = false; // <-- O BOTÃO É HABILITADO AQUI

    } else {
        // --- SE NENHUM CLIENTE ESTÁ SELECIONADO ---
        elements.customerNameDisplay.textContent = 'Nenhum';
        elements.headerCustomerBalance.style.display = 'none';
        
        // Desabilita todos os botões relacionados ao cliente
        elements.viewCustomerOrdersBtn.disabled = true;
        elements.editCustomerBtn.disabled = true;
        elements.addPackageBtn.disabled = true;
        elements.managePricesBtn.disabled = true; // <-- O BOTÃO É DESABILITADO AQUI
    }
}

export function populateCustomerModal(customer) {
    const title = document.querySelector('#new-customer-modal h2');
    const form = elements.newCustomerForm;
    if (customer) {
        title.textContent = 'Editar Cliente';
        form.querySelector('#new-name').value = customer.name;
        form.querySelector('#new-phone').value = customer.phone || '';
        form.querySelector('#new-email').value = customer.email || '';
        const addressInput = form.querySelector('#new-address');
        if(addressInput) addressInput.value = customer.address || '';
    } else {
        title.textContent = 'Novo Cliente';
        form.reset();
    }
}

export function renderCustomerSuggestions(customers, onSelect) {
    elements.customerSuggestions.innerHTML = '';
    elements.customerSuggestions.classList.toggle('hidden', customers.length === 0);
    customers.forEach(customer => {
        const div = document.createElement('div');
        div.textContent = `${customer.name} - ${customer.phone || 'Sem telefone'}`;
        div.addEventListener('click', () => onSelect(customer.customer_id));
        elements.customerSuggestions.appendChild(div);
    });
}

export const clearCustomerSuggestions = () => {
    if(elements.customerSuggestions) {
        elements.customerSuggestions.innerHTML = '';
        elements.customerSuggestions.classList.add('hidden');
    }
};

export function renderOrderSuggestions(orders, onSelect) {
    const suggestionsDiv = document.getElementById('order-suggestions');
    suggestionsDiv.innerHTML = '';
    suggestionsDiv.classList.toggle('hidden', orders.length === 0);
    orders.forEach(o => {
        const div = document.createElement('div');
        div.textContent = `Pedido #${o.order_id} (${o.customer_name})`;
        div.addEventListener('click', () => onSelect(o.order_id));
        suggestionsDiv.appendChild(div);
    });
}

export const clearOrderSuggestions = () => {
    const suggestionsDiv = document.getElementById('order-suggestions');
    if (suggestionsDiv) {
        suggestionsDiv.innerHTML = '';
        suggestionsDiv.classList.add('hidden');
    }
};

export function renderCustomerOrdersModal(customer, orders, onSelect) {
    document.getElementById('modal-customer-name').textContent = customer.name;
    const tbody = document.getElementById('customer-orders-tbody');
    tbody.innerHTML = '';
    if (orders.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5">Nenhum pedido encontrado.</td></tr>';
    } else {
        orders.forEach(order => {
            const row = document.createElement('tr');
            row.className = 'clickable-row';
            row.dataset.orderId = order.order_id;
            row.innerHTML = `<td>${order.order_id}</td><td>${new Date(order.created_at).toLocaleDateString('pt-BR')}</td><td>${(order.execution_status || '').replace(/_/g, ' ')}</td><td>${(order.payment_status || '').replace(/_/g, ' ')}</td><td>${formatCurrency(order.total_amount)}</td>`;
            row.addEventListener('click', () => onSelect(order.order_id));
            tbody.appendChild(row);
        });
    }
    toggleModal('customer-orders-modal', true);
}


/**
 * FUNÇÃO ATUALIZADA E SIMPLIFICADA
 * Renderiza o modal de gerenciamento de preços para um cliente.
 */
export function renderPriceManagementModal(customer, sortedProducts, customerProducts) {
    const modal = document.getElementById('price-management-modal');
    if (!modal) return;

    modal.querySelector('#modal-price-customer-name').textContent = customer.name;
    const tbody = modal.querySelector('#customer-prices-tbody');
    tbody.innerHTML = '';

    const customerPriceMap = new Map(customerProducts.map(p => [p.product_id, p.price]));

    // A lógica de renderização agora está toda aqui dentro
    sortedProducts.forEach(product => {
        const specialPrice = customerPriceMap.get(product.product_id);
        const isPriceSpecial = specialPrice !== undefined && specialPrice !== product.price;

        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${product.name}</td>
            <td>${formatCurrency(product.price)}</td>
            <td>
                <input 
                    type="number" 
                    class="special-price-input ${isPriceSpecial ? 'has-special-price' : ''}" 
                    data-product-id="${product.product_id}"
                    placeholder="Padrão"
                    value="${isPriceSpecial ? (specialPrice / 100).toFixed(2) : ''}"
                    step="0.01"
                >
            </td>
        `;
        tbody.appendChild(row);
    });
    
    toggleModal('price-management-modal', true);
}

/**
 * FUNÇÃO CORRIGIDA
 * Abre e popula o modal de edição de datas, garantindo que a data 'created_at'
 * seja convertida para o formato correto ('YYYY-MM-DDTHH:mm') antes de ser exibida.
 */
export function renderDatesModal(order) {
    if (!order) return;

    // Função interna que converte qualquer string de data para o formato do input.
    // A chave está na linha .replace(' ', 'T')
    const toInputDateTimeFormat = (dateString) => {
        if (!dateString) return '';
        
        // Substitui o espaço por 'T' para garantir a compatibilidade
        const formattedString = String(dateString).replace(' ', 'T');

        // Cria o objeto Date a partir da string já formatada
        const date = new Date(formattedString);
        
        if (isNaN(date.getTime())) {
            console.error("Data inválida recebida:", dateString);
            return '';
        }
        
        // Retorna os primeiros 16 caracteres (YYYY-MM-DDTHH:mm)
        return formattedString.slice(0, 16);
    };

    const modal = document.getElementById('edit-dates-modal');

    // Popula os campos do modal usando a função de conversão
    modal.querySelector('#modal-created-at').value = toInputDateTimeFormat(order.created_at);
    modal.querySelector('#modal-completed-at').value = toInputDateTimeFormat(order.completed_at);
    modal.querySelector('#modal-paid-at').value = toInputDateTimeFormat(order.paid_at);
    
    toggleModal('edit-dates-modal', true);
}

export function resetOrderView(clearCustomer = true) {
    elements.orderIdDisplay.textContent = 'Pedido #NOVO';
    renderOrderItems([], () => {}, () => {});
    updateSummaryFooter({ items: [], total_amount: 0 });
    renderPaymentDetails(null, { totalBalance: 0 });
    renderStagedPayments([], () => {});
    document.getElementById('pickup-datetime-input').value = '';
    document.getElementById('add-slot-btn').disabled = true;
    const slotsList = document.getElementById('slots-list');
    if (slotsList) slotsList.innerHTML = '';
    elements.executionStatusOptions.querySelectorAll('.option-button').forEach(btn => btn.classList.remove('selected', 'status-green-light', 'status-green-dark'));
    
    if (clearCustomer) {
        renderCustomerInfo(null, { totalBalance: 0 });
        elements.customerSearchInput.value = '';
        clearCustomerSuggestions();
    }
}

export function renderSlots(slots, orderId, onCollect, onUncollect, onRemove) {
    const list = document.getElementById('slots-list');
    const addBtn = document.getElementById('add-slot-btn');
    list.innerHTML = '';

    if (!slots || slots.length === 0) {
        list.innerHTML = '<li class="slots-empty">Nenhum local registrado.</li>';
        if (addBtn) addBtn.disabled = false;
        return;
    }

    slots.forEach(slot => {
        const li = document.createElement('li');
        li.className = `slot-item slot-${slot.status.toLowerCase()}`;
        const address = `${slot.zone_short_id}-${slot.position}`;
        li.innerHTML = `
            <span class="slot-address">${address}</span>
            ${slot.description ? `<span class="slot-desc">${slot.description}</span>` : ''}
        `;
        if (slot.status === 'ATIVO') {
            const collectBtn = document.createElement('button');
            collectBtn.className = 'slot-collect-btn';
            collectBtn.title = 'Marcar como coletado';
            collectBtn.textContent = '✓ Coletar';
            collectBtn.addEventListener('click', () => onCollect(slot.slot_id));
            li.appendChild(collectBtn);
            const removeBtn = document.createElement('button');
            removeBtn.className = 'slot-remove-btn';
            removeBtn.title = 'Remover local';
            removeBtn.textContent = '×';
            removeBtn.addEventListener('click', () => onRemove(slot.slot_id));
            li.appendChild(removeBtn);
        } else if (slot.status === 'COLETADO') {
            const badge = document.createElement('span');
            badge.className = 'slot-status-badge slot-badge-coletado';
            badge.textContent = '✓ Coletado';
            li.appendChild(badge);
            const uncollectBtn = document.createElement('button');
            uncollectBtn.className = 'slot-uncollect-btn';
            uncollectBtn.title = 'Desfazer coleta';
            uncollectBtn.textContent = '↩';
            uncollectBtn.addEventListener('click', () => onUncollect(slot.slot_id));
            li.appendChild(uncollectBtn);
            const removeBtn = document.createElement('button');
            removeBtn.className = 'slot-remove-btn';
            removeBtn.title = 'Remover local';
            removeBtn.textContent = '×';
            removeBtn.addEventListener('click', () => onRemove(slot.slot_id));
            li.appendChild(removeBtn);
        } else {
            const badge = document.createElement('span');
            badge.className = 'slot-status-badge slot-badge-liberado';
            badge.textContent = '✓ Liberado';
            li.appendChild(badge);
        }
        list.appendChild(li);
    });
    if (addBtn) addBtn.disabled = false;
}

export function populateZoneSelect(zones) {
    const select = document.getElementById('slot-zone-select');
    select.innerHTML = '<option value="">Selecione a zona...</option>';
    zones.forEach(z => {
        const opt = document.createElement('option');
        opt.value = z.zone_id;
        opt.textContent = `${z.short_id} — ${z.name}`;
        opt.dataset.capacity = z.capacity;
        select.appendChild(opt);
    });
}

export function renderOperatorModal(operators, onSelect) {
    const list = document.getElementById('operator-list');
    list.innerHTML = '';
    if (operators.length === 0) {
        list.innerHTML = '<p class="operator-empty">Nenhum operador cadastrado.</p>';
    } else {
        operators.forEach(op => {
            const btn = document.createElement('button');
            btn.className = 'operator-card';
            btn.textContent = op.name;
            btn.addEventListener('click', () => onSelect(op.operator_id, op.name));
            list.appendChild(btn);
        });
    }
    toggleModal('operator-modal', true);
}

export function showPinModal(operatorId, operatorName, onSubmit) {
    document.getElementById('pin-operator-name').textContent = operatorName;
    document.getElementById('pin-error').classList.add('hidden');
    const inputs = document.querySelectorAll('.pin-digit');
    inputs.forEach(i => { i.value = ''; });

    // Wire up auto-advance and auto-submit
    inputs.forEach((input, idx) => {
        input.oninput = () => {
            input.value = input.value.replace(/\D/g, '').slice(0, 1);
            if (input.value && idx < inputs.length - 1) {
                inputs[idx + 1].focus();
            }
            if (idx === inputs.length - 1 && input.value) {
                const pin = [...inputs].map(i => i.value).join('');
                if (pin.length === 4) onSubmit(operatorId, pin);
            }
        };
        input.onkeydown = (e) => {
            if (e.key === 'Backspace' && !input.value && idx > 0) {
                inputs[idx - 1].focus();
            }
        };
    });

    toggleModal('pin-modal', true);
    inputs[0].focus();
}

export function showPinError() {
    const inputs = document.querySelectorAll('.pin-digit');
    inputs.forEach(i => { i.value = ''; });
    document.getElementById('pin-error').classList.remove('hidden');
    inputs[0].focus();
}

export function updateOperatorDisplay(operator) {
    const btn = document.getElementById('operator-display-btn');
    const logoutBtn = document.getElementById('operator-logout-btn');
    if (operator) {
        btn.textContent = operator.name;
        btn.classList.add('operator-active');
        logoutBtn.classList.remove('hidden');
    } else {
        btn.textContent = 'Sem Operador';
        btn.classList.remove('operator-active');
        logoutBtn.classList.add('hidden');
    }
}

export function getNewCustomerFormData() {
    return {
        name: document.getElementById('new-name').value.trim(),
        phone: document.getElementById('new-phone').value.trim(),
        email: document.getElementById('new-email').value.trim(),
        address: document.getElementById('new-address') ? document.getElementById('new-address').value.trim() : '',
    };
}

export function renderSlotSelector(occupation, selectedMap, onToggle) {
    const container = document.getElementById('slot-selector-container');
    if (!occupation || occupation.length === 0) {
        container.innerHTML = '<p style="text-align:center;color:#6c757d;padding:2em;">Nenhum local cadastrado. Acesse a página de Armazenagem para criar locais.</p>';
        return;
    }
    container.innerHTML = '';
    occupation.forEach(zone => {
        const section = document.createElement('div');
        section.className = 'slot-selector-zone';
        const header = document.createElement('div');
        header.className = 'slot-selector-zone-header';
        header.innerHTML = `${zone.short_id} — ${zone.name} <span class="slot-selector-stats">${zone.free_count} livre(s)</span>`;
        section.appendChild(header);
        const grid = document.createElement('div');
        grid.className = 'slot-selector-grid';
        zone.positions.forEach(({ position, slot }) => {
            const key = zone.zone_id + ':' + position;
            const isFree = !slot;
            const isSelected = selectedMap.has(key);
            const cell = document.createElement('div');
            if (isFree) {
                cell.className = 'slot-selector-cell ' + (isSelected ? 'sel-selected' : 'sel-free');
                cell.title = isSelected ? 'Selecionado — clique para desmarcar' : 'Livre — clique para selecionar';
                cell.addEventListener('click', () => onToggle(key, zone.zone_id, position, cell));
            } else {
                const isCollected = slot.status === 'COLETADO';
                cell.className = 'slot-selector-cell ' + (isCollected ? 'sel-collected' : 'sel-occupied');
                cell.title = (isCollected ? 'Coletado' : 'Ocupado') + ' — Pedido #' + slot.order_id + ' (' + slot.customer_name + ')';
            }
            const num = document.createElement('span');
            num.className = 'pos-num';
            num.textContent = zone.short_id + '-' + position;
            cell.appendChild(num);
            if (slot) {
                const ord = document.createElement('span');
                ord.className = 'pos-order';
                ord.textContent = '#' + slot.order_id;
                cell.appendChild(ord);
            }
            grid.appendChild(cell);
        });
        section.appendChild(grid);
        container.appendChild(section);
    });
}