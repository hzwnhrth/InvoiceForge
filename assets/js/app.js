const API = 'api/invoices.php';
let invoices = [];
let editingId = null;

const icons = {
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>',
};

document.addEventListener('DOMContentLoaded', () => {
    loadInvoices();
    loadStats();
    setupModal();
    setupFilters();
});

async function api(action, method = 'GET', data = null, id = null) {
    let url = `${API}?action=${action}`;
    if (id) url += `&id=${id}`;
    const opts = { method, headers: { 'Content-Type': 'application/json' } };
    if (data) opts.body = JSON.stringify(data);
    const res = await fetch(url, opts);
    return res.json();
}

// ── Stats ──
async function loadStats() {
    const { data } = await api('stats');
    if (!data) return;
    document.getElementById('stat-total').textContent = data.total;
    document.getElementById('stat-paid').textContent = data.by_status.paid || 0;
    document.getElementById('stat-outstanding').textContent = '$' + data.outstanding.toLocaleString();
    document.getElementById('stat-revenue').textContent = '$' + data.paid_revenue.toLocaleString();
}

// ── Invoice List ──
async function loadInvoices() {
    const status = document.getElementById('filter-status')?.value || 'all';
    const search = document.getElementById('search-input')?.value || '';
    let url = `${API}?action=list`;
    if (status !== 'all') url += `&status=${status}`;
    if (search) url += `&search=${encodeURIComponent(search)}`;

    const res = await fetch(url);
    const result = await res.json();
    invoices = result.data || [];
    renderInvoices();
}

function renderInvoices() {
    const tbody = document.getElementById('invoice-body');
    if (invoices.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6"><div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg><h3>No invoices</h3><p>Create your first invoice to get started.</p></div></td></tr>`;
        return;
    }

    tbody.innerHTML = invoices.map(inv => `
        <tr>
            <td><span class="inv-number">${inv.invoice_number}</span></td>
            <td>${inv.client_name}</td>
            <td><span class="inv-amount">$${inv.total.toFixed(2)}</span></td>
            <td><span class="status status-${inv.status}">${inv.status}</span></td>
            <td>${new Date(inv.due_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</td>
            <td class="actions">
                <button class="btn btn-sm btn-outline" onclick="openEdit('${inv.id}')" title="Edit">${icons.edit}</button>
                <button class="btn btn-sm btn-outline" onclick="changeStatus('${inv.id}', '${inv.status}')" title="Change status">
                    ${inv.status === 'draft' ? 'Send' : inv.status === 'sent' ? 'Mark Paid' : ''}
                </button>
                <button class="btn btn-sm btn-danger" onclick="deleteInvoice('${inv.id}')" title="Delete">${icons.trash}</button>
            </td>
        </tr>
    `).join('');
}

// ── Modal ──
function setupModal() {
    document.getElementById('btn-new').addEventListener('click', () => openModal());
    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('modal-overlay').addEventListener('click', e => { if (e.target.id === 'modal-overlay') closeModal(); });
    document.getElementById('btn-add-item').addEventListener('click', addLineItem);
    document.getElementById('invoice-form').addEventListener('submit', handleSubmit);
}

function openModal(invoice = null) {
    editingId = invoice ? invoice.id : null;
    document.getElementById('modal-title').textContent = invoice ? 'Edit Invoice' : 'New Invoice';
    document.getElementById('client-name').value = invoice?.client_name || '';
    document.getElementById('client-email').value = invoice?.client_email || '';
    document.getElementById('due-date').value = invoice?.due_date || getDefaultDueDate();
    document.getElementById('tax-rate').value = invoice?.tax_rate ?? 6;
    document.getElementById('notes').value = invoice?.notes || '';

    const itemsDiv = document.getElementById('line-items');
    itemsDiv.innerHTML = '';
    if (invoice?.items?.length) {
        invoice.items.forEach(item => addLineItem(item));
    } else {
        addLineItem();
    }

    updateTotals();
    document.getElementById('modal-overlay').classList.add('active');
}

function closeModal() {
    document.getElementById('modal-overlay').classList.remove('active');
    editingId = null;
}

async function openEdit(id) {
    const { data } = await api('get', 'GET', null, id);
    if (data) openModal(data);
}

// ── Line Items ──
function addLineItem(item = null) {
    const div = document.getElementById('line-items');
    const row = document.createElement('div');
    row.className = 'line-item';
    row.innerHTML = `
        <input class="form-input item-desc" placeholder="Description" value="${item?.description || ''}">
        <input class="form-input item-qty" type="number" min="1" value="${item?.quantity || 1}" placeholder="Qty">
        <input class="form-input item-price" type="number" step="0.01" min="0" value="${item?.price || ''}" placeholder="Price">
        <button type="button" class="btn-remove-item" title="Remove">${icons.x}</button>
    `;
    row.querySelector('.btn-remove-item').addEventListener('click', () => { row.remove(); updateTotals(); });
    row.querySelectorAll('input').forEach(inp => inp.addEventListener('input', updateTotals));
    div.appendChild(row);
}

function updateTotals() {
    const items = document.querySelectorAll('.line-item');
    let subtotal = 0;
    items.forEach(row => {
        const qty = parseFloat(row.querySelector('.item-qty').value) || 0;
        const price = parseFloat(row.querySelector('.item-price').value) || 0;
        subtotal += qty * price;
    });

    const taxRate = parseFloat(document.getElementById('tax-rate').value) || 0;
    const tax = subtotal * (taxRate / 100);
    const total = subtotal + tax;

    document.getElementById('subtotal').textContent = '$' + subtotal.toFixed(2);
    document.getElementById('tax-amount').textContent = '$' + tax.toFixed(2);
    document.getElementById('total-amount').textContent = '$' + total.toFixed(2);
}

document.addEventListener('input', (e) => {
    if (e.target.id === 'tax-rate') updateTotals();
});

// ── Submit ──
async function handleSubmit(e) {
    e.preventDefault();
    const items = [];
    document.querySelectorAll('.line-item').forEach(row => {
        const desc = row.querySelector('.item-desc').value.trim();
        const qty = parseFloat(row.querySelector('.item-qty').value) || 1;
        const price = parseFloat(row.querySelector('.item-price').value) || 0;
        if (desc && price > 0) items.push({ description: desc, quantity: qty, price });
    });

    if (items.length === 0) { toast('Add at least one item', 'error'); return; }

    const data = {
        client_name: document.getElementById('client-name').value.trim(),
        client_email: document.getElementById('client-email').value.trim(),
        due_date: document.getElementById('due-date').value,
        tax_rate: parseFloat(document.getElementById('tax-rate').value) || 0,
        notes: document.getElementById('notes').value.trim(),
        items,
    };

    if (!data.client_name) { toast('Client name is required', 'error'); return; }

    if (editingId) {
        await api('update', 'PUT', data, editingId);
        toast('Invoice updated');
    } else {
        await api('create', 'POST', data);
        toast('Invoice created');
    }

    closeModal();
    loadInvoices();
    loadStats();
}

// ── Status Change ──
async function changeStatus(id, current) {
    const next = current === 'draft' ? 'sent' : current === 'sent' ? 'paid' : null;
    if (!next) return;
    await api('update', 'PUT', { status: next }, id);
    toast(`Invoice marked as ${next}`);
    loadInvoices();
    loadStats();
}

// ── Delete ──
async function deleteInvoice(id) {
    if (!confirm('Delete this invoice?')) return;
    await api('delete', 'DELETE', null, id);
    toast('Invoice deleted');
    loadInvoices();
    loadStats();
}

// ── Filters ──
function setupFilters() {
    document.getElementById('search-input')?.addEventListener('input', debounce(loadInvoices, 300));
    document.getElementById('filter-status')?.addEventListener('change', loadInvoices);
}

// ── Helpers ──
function getDefaultDueDate() {
    const d = new Date(); d.setDate(d.getDate() + 30);
    return d.toISOString().split('T')[0];
}

function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

function toast(msg, type = 'success') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    document.getElementById('toast-container').appendChild(el);
    setTimeout(() => el.remove(), 3000);
}
