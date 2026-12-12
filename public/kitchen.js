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
  kitchenGrid: document.getElementById('kitchenGrid'),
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
  return mins === 0 ? 'Just now' : `${mins}m ago`;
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
      gain.gain.setValueAtTime(0.1, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.26);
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

function renderKitchen() {
  const pending = kitchenState.orders.filter((o) => o.status === 'pending').length;
  const preparing = kitchenState.orders.filter((o) => o.status === 'preparing').length;
  const ready = kitchenState.orders.filter((o) => o.status === 'ready').length;
  const paidRevenue = kitchenState.orders
    .filter((o) => o.status !== 'cancelled' && o.paymentStatus === 'paid')
    .reduce((sum, o) => sum + o.totalAmount, 0);

  kEl.statPending.textContent = String(pending);
  kEl.statPreparing.textContent = String(preparing);
  kEl.statReady.textContent = String(ready);
  kEl.statRevenue.textContent = `₹${paidRevenue}`;

  const activeStatuses = new Set(['pending', 'preparing', 'ready']);
  const visible = kitchenState.orders.filter((o) =>
    kitchenState.view === 'active' ? activeStatuses.has(o.status) : !activeStatuses.has(o.status)
  );

  if (visible.length === 0) {
    kEl.kitchenGrid.innerHTML = `<div class="card">No ${kitchenState.view === 'active' ? 'active' : 'completed'} orders right now.</div>`;
    return;
  }

  kEl.kitchenGrid.innerHTML = visible
    .map((order) => {
      const payBadge =
        order.paymentStatus === 'paid'
          ? `<span class="badge badge-paid">✓ ${escapeHtml(order.paymentMethod === 'online' ? 'Online Paid' : 'Cash Paid')}</span>`
          : `<span class="badge badge-cash">⚠ Cash Due ₹${order.totalAmount}</span>`;

      const statusBadge = `<span class="badge badge-${escapeHtml(order.status)}">${escapeHtml(order.status.toUpperCase())}</span>`;

      const itemsHtml = order.items
        .map(
          (i) => `
          <li>
            <span><strong>${i.qty}×</strong> ${escapeHtml(i.name)}</span>
            <span>₹${i.lineTotal}</span>
          </li>
        `
        )
        .join('');

      let primaryAction = '';
      if (order.status === 'pending') {
        primaryAction = `<button class="btn btn-primary status-btn" data-id="${escapeHtml(order.id)}" data-next="preparing">🔥 Start Cooking</button>`;
      } else if (order.status === 'preparing') {
        primaryAction = `<button class="btn btn-success status-btn" data-id="${escapeHtml(order.id)}" data-next="ready">🔔 Mark Ready</button>`;
      } else if (order.status === 'ready') {
        primaryAction = `<button class="btn btn-dark status-btn" data-id="${escapeHtml(order.id)}" data-next="served">✓ Mark Served</button>`;
      }

      const cashAction =
        order.paymentStatus === 'cash_due' && order.status !== 'cancelled'
          ? `<button class="btn btn-outline cash-btn" data-id="${escapeHtml(order.id)}">₹ Collect Cash (₹${order.totalAmount})</button>`
          : '';

      const cancelAction =
        order.status === 'pending'
          ? `<button class="btn btn-danger cancel-btn" data-id="${escapeHtml(order.id)}">Cancel</button>`
          : '';

      return `
        <article class="ticket status-${escapeHtml(order.status)}">
          <div>
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:10px;">
              <div>
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                  <strong style="font-size:18px;">#${order.orderNumber}</strong>
                  <span class="table-pill" style="padding:3px 9px; font-size:12px;">Table ${escapeHtml(order.tableNumber)}</span>
                  ${statusBadge}
                </div>
                <div style="font-size:12px; color:var(--muted); margin-top:4px;">
                  ${escapeHtml(formatTime(order.createdAt))} (${escapeHtml(minutesAgo(order.createdAt))})
                  ${order.customerName ? ` • ${escapeHtml(order.customerName)}` : ''}
                </div>
              </div>
              ${payBadge}
            </div>

            <ul class="ticket-items">${itemsHtml}</ul>

            ${order.notes ? `<div class="note-box" style="margin-top:10px;">Note: ${escapeHtml(order.notes)}</div>` : ''}
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; border-top:1px dashed var(--border); padding-top:10px;">
            <div>
              <strong>Total: ₹${order.totalAmount}</strong>
              ${order.voucherCode ? `<div style="font-size:11px; color:var(--green); font-weight:700;">🎟️ ${escapeHtml(order.voucherCode)} (-₹${order.discountAmount})</div>` : ''}
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              ${cashAction}
              ${cancelAction}
              ${primaryAction}
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  kEl.kitchenGrid.querySelectorAll('.status-btn').forEach((btn) => {
    btn.addEventListener('click', () => updateOrderStatus(btn.dataset.id, btn.dataset.next));
  });
  kEl.kitchenGrid.querySelectorAll('.cash-btn').forEach((btn) => {
    btn.addEventListener('click', () => markCashPaid(btn.dataset.id));
  });
  kEl.kitchenGrid.querySelectorAll('.cancel-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (confirm('Cancel this order?')) {
        updateOrderStatus(btn.dataset.id, 'cancelled');
      }
    });
  });
}

async function loadOrders() {
  const prevIds = new Set(kitchenState.orders.map((o) => o.id));
  const res = await fetch('/api/orders');
  if (res.status === 401) {
    window.location.href = '/login?next=/kitchen';
    return;
  }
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
    kEl.soundToggleBtn.textContent = kitchenState.soundEnabled ? '🔔 Sound: ON' : '🔕 Sound: OFF';
  });

  kEl.refreshBtn.addEventListener('click', loadOrders);

  const logoutBtn = document.getElementById('kitchenLogoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      await fetch('/api/auth/logout', { method: 'POST' });
      window.location.href = '/login';
    });
  }

  fetch('/api/auth/me')
    .then((r) => r.json())
    .then((me) => {
      const link = document.getElementById('kitchenSuperLink');
      if (link && me.user && me.user.role === 'super_admin') {
        link.classList.remove('hidden');
      }
    })
    .catch(() => {});

  loadOrders();
  connectKitchenEvents();
  setInterval(renderKitchen, 30000);
}

init();
