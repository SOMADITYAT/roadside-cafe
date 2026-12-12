const kitchenState = {
  orders: [],
  view: 'active',
  soundEnabled: true
};

const kEl = {
  statPending: document.getElementById('statPending'),
  statPreparing: document.getElementById('statPreparing'),
  statReady: document.getElementById('statReady'),
  statRevenue: document.getElementById('statRevenue'),
  kdsBoard: document.getElementById('kdsBoard'),
  historyGrid: document.getElementById('historyGrid'),
  soundToggleBtn: document.getElementById('soundToggleBtn'),
  refreshBtn: document.getElementById('refreshBtn')
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTime(iso) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function minutesAgo(iso) {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  return mins === 0 ? 'Just now' : `${mins}m`;
}

function playNewOrderBell() {
  if (!kitchenState.soundEnabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [660, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.08, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.25);
    });
  } catch {
    // ignore autoplay restriction
  }
}

async function updateOrderStatus(orderId, status) {
  const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status })
  });
  if (res.ok) {
    const { order } = await res.json();
    upsertOrder(order);
  }
}

async function markCashPaid(orderId) {
  const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/payment`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paymentStatus: 'paid' })
  });
  if (res.ok) {
    const { order } = await res.json();
    upsertOrder(order);
  }
}

function upsertOrder(order) {
  const idx = kitchenState.orders.findIndex((o) => o.id === order.id);
  if (idx >= 0) {
    kitchenState.orders[idx] = order;
  } else {
    kitchenState.orders.unshift(order);
  }
  renderKitchen();
}

function renderTicketHtml(order) {
  const payBadge =
    order.paymentStatus === 'paid'
      ? `<span class="badge badge-paid">${escapeHtml(order.paymentMethod === 'online' ? 'UPI Paid' : 'Cash Paid')}</span>`
      : `<span class="badge badge-cash num">Collect Cash ₹${order.totalAmount}</span>`;

  const itemsHtml = order.items
    .map(
      (i) => `
      <li>
        <span><strong class="num">${i.qty}×</strong> ${escapeHtml(i.name)}</span>
        <span class="num" style="color:var(--ink-secondary);">₹${i.lineTotal}</span>
      </li>
    `
    )
    .join('');

  let primaryAction = '';
  if (order.status === 'pending') {
    primaryAction = `<button class="btn btn-primary status-btn" data-id="${escapeHtml(order.id)}" data-next="preparing">Start Prep</button>`;
  } else if (order.status === 'preparing') {
    primaryAction = `<button class="btn btn-success status-btn" data-id="${escapeHtml(order.id)}" data-next="ready">Mark Ready</button>`;
  } else if (order.status === 'ready') {
    primaryAction = `<button class="btn btn-dark status-btn" data-id="${escapeHtml(order.id)}" data-next="served">Complete</button>`;
  }

  const cashAction =
    order.paymentStatus === 'cash_due' && order.status !== 'cancelled'
      ? `<button class="btn btn-outline cash-btn" data-id="${escapeHtml(order.id)}">Mark Cash Paid</button>`
      : '';

  const cancelAction =
    order.status === 'pending'
      ? `<button class="btn btn-danger cancel-btn" data-id="${escapeHtml(order.id)}">Cancel</button>`
      : '';

  return `
    <article class="ticket status-${escapeHtml(order.status)}">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
        <div>
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <strong class="num" style="font-size:16px;">#${order.orderNumber}</strong>
            <span class="badge badge-neutral num">Table ${escapeHtml(order.tableNumber)}</span>
          </div>
          <div class="num" style="font-size:11.5px; color:var(--ink-muted); margin-top:3px;">
            ${escapeHtml(formatTime(order.createdAt))} · ${escapeHtml(minutesAgo(order.createdAt))}
            ${order.customerName ? ` · ${escapeHtml(order.customerName)}` : ''}
          </div>
        </div>
        ${payBadge}
      </div>

      <ul class="ticket-items">${itemsHtml}</ul>

      ${
        order.notes
          ? `<div style="background:var(--amber-soft); color:var(--amber); border-radius:8px; padding:7px 10px; font-size:12px;">
               Note: ${escapeHtml(order.notes)}
             </div>`
          : ''
      }

      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; border-top:1px solid var(--border); padding-top:10px;">
        <div>
          <strong class="num" style="font-size:14px;">₹${order.totalAmount}</strong>
          ${
            order.voucherCode
              ? `<div class="num" style="font-size:11px; color:var(--green); font-weight:600;">${escapeHtml(order.voucherCode)} (-₹${order.discountAmount})</div>`
              : ''
          }
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${cashAction}
          ${cancelAction}
          ${primaryAction}
        </div>
      </div>
    </article>
  `;
}

function bindTicketEvents(container) {
  container.querySelectorAll('.status-btn').forEach((btn) => {
    btn.addEventListener('click', () => updateOrderStatus(btn.dataset.id, btn.dataset.next));
  });
  container.querySelectorAll('.cash-btn').forEach((btn) => {
    btn.addEventListener('click', () => markCashPaid(btn.dataset.id));
  });
  container.querySelectorAll('.cancel-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (confirm('Cancel this order?')) {
        updateOrderStatus(btn.dataset.id, 'cancelled');
      }
    });
  });
}

function renderKitchen() {
  const pendingList = kitchenState.orders.filter((o) => o.status === 'pending');
  const preparingList = kitchenState.orders.filter((o) => o.status === 'preparing');
  const readyList = kitchenState.orders.filter((o) => o.status === 'ready');
  const historyList = kitchenState.orders.filter((o) => o.status === 'served' || o.status === 'cancelled');

  const paidRevenue = kitchenState.orders
    .filter((o) => o.status !== 'cancelled' && o.paymentStatus === 'paid')
    .reduce((sum, o) => sum + o.totalAmount, 0);

  kEl.statPending.textContent = String(pendingList.length);
  kEl.statPreparing.textContent = String(preparingList.length);
  kEl.statReady.textContent = String(readyList.length);
  kEl.statRevenue.textContent = `₹${paidRevenue}`;

  if (kitchenState.view === 'active') {
    kEl.kdsBoard.classList.remove('hidden');
    kEl.historyGrid.classList.add('hidden');

    const columns = [
      { title: 'New Orders', items: pendingList, empty: 'No queued orders' },
      { title: 'In Preparation', items: preparingList, empty: 'Nothing on stove' },
      { title: 'Ready to Serve', items: readyList, empty: 'No orders waiting pickup' }
    ];

    kEl.kdsBoard.innerHTML = columns
      .map(
        (col) => `
        <div class="kds-column">
          <div class="kds-col-header">
            <h2>${col.title}</h2>
            <span class="badge badge-neutral num">${col.items.length}</span>
          </div>
          ${
            col.items.length === 0
              ? `<div style="padding:20px 10px; text-align:center; font-size:12.5px; color:var(--ink-muted);">${col.empty}</div>`
              : col.items.map(renderTicketHtml).join('')
          }
        </div>
      `
      )
      .join('');

    bindTicketEvents(kEl.kdsBoard);
  } else {
    kEl.kdsBoard.classList.add('hidden');
    kEl.historyGrid.classList.remove('hidden');

    kEl.historyGrid.innerHTML =
      historyList.length === 0
        ? '<div class="card">No completed or cancelled orders yet.</div>'
        : historyList.map(renderTicketHtml).join('');

    bindTicketEvents(kEl.historyGrid);
  }
}

async function loadOrders() {
  const prevIds = new Set(kitchenState.orders.map((o) => o.id));
  const res = await fetch('/api/orders');
  const data = await res.json();
  const nextOrders = data.orders || [];
  const hasNewOrder = prevIds.size > 0 && nextOrders.some((o) => !prevIds.has(o.id) && o.status === 'pending');
  kitchenState.orders = nextOrders;
  renderKitchen();
  if (hasNewOrder) playNewOrderBell();
}

function connectKitchenEvents() {
  let pollTimer = null;
  const startFastPolling = () => {
    if (pollTimer) return;
    pollTimer = setInterval(loadOrders, 3000);
  };

  const es = new EventSource('/api/events');
  es.addEventListener('serverless', () => {
    es.close();
    startFastPolling();
  });
  es.addEventListener('order_created', (ev) => {
    const { order } = JSON.parse(ev.data);
    upsertOrder(order);
    playNewOrderBell();
  });
  es.addEventListener('order_updated', (ev) => {
    const { order } = JSON.parse(ev.data);
    upsertOrder(order);
  });
}

function init() {
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-view]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      kitchenState.view = btn.dataset.view;
      renderKitchen();
    });
  });

  kEl.soundToggleBtn.addEventListener('click', () => {
    kitchenState.soundEnabled = !kitchenState.soundEnabled;
    kEl.soundToggleBtn.textContent = kitchenState.soundEnabled ? 'Sound: On' : 'Sound: Off';
  });

  kEl.refreshBtn.addEventListener('click', loadOrders);

  loadOrders();
  connectKitchenEvents();
  setInterval(renderKitchen, 30000);
}

init();
