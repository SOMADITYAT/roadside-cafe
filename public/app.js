const STORAGE_KEY = 'roadside_cafe_tracked_orders';

const state = {
  cafe: null,
  tables: [],
  categories: [],
  menu: [],
  activeCategory: 'All',
  search: '',
  tableNumber: '1',
  cart: new Map(), // id -> qty
  paymentMethod: 'online',
  currentIntent: null,
  trackedOrderIds: [],
  trackedOrders: new Map()
};

const el = {
  cafeName: document.getElementById('cafeName'),
  cafeTagline: document.getElementById('cafeTagline'),
  tableBadge: document.getElementById('tableBadge'),
  tableSelect: document.getElementById('tableSelect'),
  trackerSection: document.getElementById('trackerSection'),
  searchInput: document.getElementById('searchInput'),
  categoryTabs: document.getElementById('categoryTabs'),
  menuGrid: document.getElementById('menuGrid'),
  cartBar: document.getElementById('cartBar'),
  cartSummaryText: document.getElementById('cartSummaryText'),
  cartTableText: document.getElementById('cartTableText'),
  openCheckoutBtn: document.getElementById('openCheckoutBtn'),
  checkoutModal: document.getElementById('checkoutModal'),
  closeModalBtn: document.getElementById('closeModalBtn'),
  modalTitle: document.getElementById('modalTitle'),
  checkoutStep: document.getElementById('checkoutStep'),
  onlinePayStep: document.getElementById('onlinePayStep'),
  cartItemsList: document.getElementById('cartItemsList'),
  checkoutTotal: document.getElementById('checkoutTotal'),
  customerName: document.getElementById('customerName'),
  orderNotes: document.getElementById('orderNotes'),
  placeOrderBtn: document.getElementById('placeOrderBtn'),
  checkoutError: document.getElementById('checkoutError'),
  upiQrImg: document.getElementById('upiQrImg'),
  upiAmountText: document.getElementById('upiAmountText'),
  upiPayeeText: document.getElementById('upiPayeeText'),
  upiIntentRef: document.getElementById('upiIntentRef'),
  upiDeepLink: document.getElementById('upiDeepLink'),
  confirmOnlinePayBtn: document.getElementById('confirmOnlinePayBtn'),
  backToCartBtn: document.getElementById('backToCartBtn'),
  onlinePayError: document.getElementById('onlinePayError')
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
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function playReadyChime() {
  try {
    if (navigator.vibrate) navigator.vibrate([180, 90, 180]);
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.08, ctx.currentTime + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.12 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.12);
      osc.stop(ctx.currentTime + idx * 0.12 + 0.26);
    });
  } catch {
    // Audio playback may be blocked prior to user interaction
  }
}

function loadTrackedIds() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    state.trackedOrderIds = Array.isArray(parsed) ? parsed : [];
  } catch {
    state.trackedOrderIds = [];
  }
}

function saveTrackedIds() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.trackedOrderIds.slice(0, 8)));
  } catch {
    // ignore storage quota errors
  }
}

function addTrackedOrder(order) {
  state.trackedOrders.set(order.id, order);
  state.trackedOrderIds = [order.id, ...state.trackedOrderIds.filter((id) => id !== order.id)].slice(0, 8);
  saveTrackedIds();
  renderTracker();
}

async function fetchTrackedOrders() {
  if (state.trackedOrderIds.length === 0) {
    renderTracker();
    return;
  }
  const results = await Promise.all(
    state.trackedOrderIds.map(async (id) => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(id)}`);
        if (!res.ok) return null;
        const data = await res.json();
        return data.order || null;
      } catch {
        return null;
      }
    })
  );
  const validIds = [];
  let newlyReady = false;
  for (const order of results) {
    if (order) {
      validIds.push(order.id);
      const prev = state.trackedOrders.get(order.id);
      if (prev && prev.status !== order.status && order.status === 'ready') {
        newlyReady = true;
      }
      state.trackedOrders.set(order.id, order);
    }
  }
  state.trackedOrderIds = validIds;
  saveTrackedIds();
  renderTracker();
  if (newlyReady) playReadyChime();
}

function dismissOrderTracker(orderId) {
  state.trackedOrderIds = state.trackedOrderIds.filter((id) => id !== orderId);
  state.trackedOrders.delete(orderId);
  saveTrackedIds();
  renderTracker();
}

function updateTableDisplay() {
  const tableObj = state.tables.find((t) => String(t.id) === String(state.tableNumber));
  const label = tableObj ? tableObj.label : `Table ${state.tableNumber}`;
  el.tableBadge.textContent = label;
  el.cartTableText.textContent = `For ${label}`;
  el.modalTitle.textContent = `Review Order — ${label}`;
}

function renderTables() {
  el.tableSelect.innerHTML = '';
  const hasCurrent = state.tables.some((t) => String(t.id) === String(state.tableNumber));
  const list = hasCurrent
    ? state.tables
    : [{ id: state.tableNumber, label: `Table ${state.tableNumber}` }, ...state.tables];

  for (const t of list) {
    const opt = document.createElement('option');
    opt.value = String(t.id);
    opt.textContent = t.area ? `${t.label} (${t.area})` : t.label;
    if (String(t.id) === String(state.tableNumber)) opt.selected = true;
    el.tableSelect.appendChild(opt);
  }
  updateTableDisplay();
}

function renderCategories() {
  const cats = ['All', ...state.categories];
  el.categoryTabs.innerHTML = cats
    .map(
      (cat) => `
      <button class="chip ${state.activeCategory === cat ? 'active' : ''}" data-cat="${escapeHtml(cat)}">
        ${escapeHtml(cat)}
      </button>
    `
    )
    .join('');

  el.categoryTabs.querySelectorAll('.chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeCategory = btn.dataset.cat;
      renderCategories();
      renderMenu();
    });
  });
}

function getCartDetails() {
  const menuMap = new Map(state.menu.map((m) => [m.id, m]));
  const items = [];
  let totalQty = 0;
  let totalAmount = 0;

  for (const [id, qty] of state.cart.entries()) {
    const item = menuMap.get(id);
    if (!item || !item.available || qty <= 0) continue;
    items.push({ ...item, qty, lineTotal: item.price * qty });
    totalQty += qty;
    totalAmount += item.price * qty;
  }
  return { items, totalQty, totalAmount };
}

function setCartQty(id, delta) {
  const current = state.cart.get(id) || 0;
  const next = current + delta;
  if (next <= 0) {
    state.cart.delete(id);
  } else {
    state.cart.set(id, next);
  }
  renderMenu();
  renderCartBar();
}

function renderMenu() {
  const term = state.search.trim().toLowerCase();
  const filtered = state.menu.filter((item) => {
    const catMatch = state.activeCategory === 'All' || item.category === state.activeCategory;
    const textMatch =
      !term ||
      item.name.toLowerCase().includes(term) ||
      item.description.toLowerCase().includes(term) ||
      item.category.toLowerCase().includes(term);
    return catMatch && textMatch;
  });

  if (filtered.length === 0) {
    el.menuGrid.innerHTML = '<div class="card">No items match your search.</div>';
    return;
  }

  el.menuGrid.innerHTML = filtered
    .map((item) => {
      const qty = state.cart.get(item.id) || 0;
      const actionHtml = !item.available
        ? '<span class="badge badge-cancelled">Sold Out</span>'
        : qty === 0
          ? `<button class="btn btn-primary add-btn" data-id="${escapeHtml(item.id)}">+ Add</button>`
          : `<div class="qty-control">
               <button type="button" class="dec-btn" data-id="${escapeHtml(item.id)}">−</button>
               <span>${qty}</span>
               <button type="button" class="inc-btn" data-id="${escapeHtml(item.id)}">+</button>
             </div>`;

      return `
        <article class="menu-card ${item.available ? '' : 'sold-out'}">
          <div>
            <div class="menu-top">
              <h3 class="menu-title"><span class="veg-dot" title="Veg"></span>${escapeHtml(item.name)}</h3>
              ${item.popular ? '<span class="badge badge-popular">Popular</span>' : ''}
            </div>
            <p class="menu-desc">${escapeHtml(item.description)}</p>
          </div>
          <div class="menu-bottom">
            <div>
              <div class="price">₹${item.price}</div>
              <div class="prep-time">~${item.prepMinutes} mins</div>
            </div>
            ${actionHtml}
          </div>
        </article>
      `;
    })
    .join('');

  el.menuGrid.querySelectorAll('.add-btn, .inc-btn').forEach((btn) => {
    btn.addEventListener('click', () => setCartQty(btn.dataset.id, 1));
  });
  el.menuGrid.querySelectorAll('.dec-btn').forEach((btn) => {
    btn.addEventListener('click', () => setCartQty(btn.dataset.id, -1));
  });
}

function renderCartBar() {
  const { totalQty, totalAmount } = getCartDetails();
  if (totalQty === 0) {
    el.cartBar.classList.add('hidden');
    return;
  }
  el.cartBar.classList.remove('hidden');
  el.cartSummaryText.textContent = `${totalQty} item${totalQty > 1 ? 's' : ''} • ₹${totalAmount}`;
}

function renderCheckoutList() {
  const { items, totalAmount } = getCartDetails();
  el.checkoutTotal.textContent = `₹${totalAmount}`;
  el.cartItemsList.innerHTML = items
    .map(
      (item) => `
      <div class="cart-line">
        <div>
          <strong>${escapeHtml(item.name)}</strong>
          <div style="font-size:12px; color:var(--muted);">₹${item.price} × ${item.qty}</div>
        </div>
        <strong>₹${item.lineTotal}</strong>
      </div>
    `
    )
    .join('');

  el.placeOrderBtn.textContent =
    state.paymentMethod === 'online'
      ? `Proceed to Online Payment (₹${totalAmount})`
      : `Send Cash Order to Cook (₹${totalAmount})`;
}

function renderTracker() {
  const orders = state.trackedOrderIds
    .map((id) => state.trackedOrders.get(id))
    .filter(Boolean);

  if (orders.length === 0) {
    el.trackerSection.classList.add('hidden');
    el.trackerSection.innerHTML = '';
    return;
  }

  el.trackerSection.classList.remove('hidden');

  const stepsOrder = ['pending', 'preparing', 'ready', 'served'];
  const stepLabels = {
    pending: '1. Sent to Cook',
    preparing: '2. Preparing',
    ready: '3. Ready!',
    served: '4. Served'
  };

  el.trackerSection.innerHTML = orders
    .map((order) => {
      const idx = stepsOrder.indexOf(order.status);
      const isReady = order.status === 'ready';
      const isCancelled = order.status === 'cancelled';

      const payBadge =
        order.paymentStatus === 'paid'
          ? `<span class="badge badge-paid">✓ Paid (${escapeHtml(order.paymentDetails?.method === 'online' ? 'Online' : 'Cash')})</span>`
          : `<span class="badge badge-cash">Cash Due: ₹${order.totalAmount}</span>`;

      const statusBadge = `<span class="badge badge-${escapeHtml(order.status)}">${escapeHtml(order.status.toUpperCase())}</span>`;

      const stepperHtml = isCancelled
        ? `<div class="note-box" style="background:var(--red-soft); color:var(--red); margin:12px 0;">This order was cancelled.</div>`
        : `<div class="stepper">
            ${stepsOrder
              .map((step, sIdx) => {
                const cls = sIdx < idx ? 'done' : sIdx === idx ? 'active' : '';
                return `<div class="step-box ${cls}">${stepLabels[step]}</div>`;
              })
              .join('')}
          </div>`;

      const readyCallout = isReady
        ? `<div class="note-box" style="background:var(--green-soft); color:var(--green); font-weight:700; margin-bottom:10px;">
             🔔 Order #${order.orderNumber} is READY! Collect at counter or wait at Table ${escapeHtml(order.tableNumber)}.
           </div>`
        : '';

      const historyHtml = (order.statusHistory || [])
        .map(
          (entry) => `
          <div class="timeline-item">
            <time>${escapeHtml(formatTime(entry.at))}</time>
            <span>${escapeHtml(entry.message)}</span>
          </div>
        `
        )
        .join('');

      const itemSummary = (order.items || [])
        .map((i) => `${i.qty}× ${i.name}`)
        .join(', ');

      return `
        <article class="tracker-card ${isReady ? 'ready-glow' : ''}">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap;">
            <div>
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <strong style="font-size:17px;">Order #${order.orderNumber}</strong>
                <span class="table-pill" style="padding:3px 9px; font-size:12px;">Table ${escapeHtml(order.tableNumber)}</span>
                ${statusBadge}
                ${payBadge}
              </div>
              <div style="font-size:13px; color:var(--muted); margin-top:4px;">
                ${escapeHtml(itemSummary)} • <strong>₹${order.totalAmount}</strong> • Est. ${order.estimatedMinutes} mins
              </div>
            </div>
            ${
              order.status === 'served' || isCancelled
                ? `<button class="btn btn-outline dismiss-track-btn" data-id="${escapeHtml(order.id)}" style="padding:6px 10px; font-size:12px;">Hide</button>`
                : `<span style="font-size:12px; color:var(--green); font-weight:700;"><span class="live-dot"></span>Live Updates</span>`
            }
          </div>

          ${readyCallout}
          ${stepperHtml}

          <div class="timeline">${historyHtml}</div>
        </article>
      `;
    })
    .join('');

  el.trackerSection.querySelectorAll('.dismiss-track-btn').forEach((btn) => {
    btn.addEventListener('click', () => dismissOrderTracker(btn.dataset.id));
  });
}

function openCheckout() {
  const { totalQty } = getCartDetails();
  if (totalQty === 0) return;
  el.checkoutError.classList.add('hidden');
  el.onlinePayError.classList.add('hidden');
  el.checkoutStep.classList.remove('hidden');
  el.onlinePayStep.classList.add('hidden');
  renderCheckoutList();
  el.checkoutModal.classList.remove('hidden');
}

function closeCheckout() {
  el.checkoutModal.classList.add('hidden');
}

async function handlePlaceOrderClick() {
  const { items } = getCartDetails();
  if (items.length === 0) return;

  el.checkoutError.classList.add('hidden');
  el.placeOrderBtn.disabled = true;

  try {
    if (state.paymentMethod === 'cash') {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableNumber: state.tableNumber,
          customerName: el.customerName.value,
          notes: el.orderNotes.value,
          items: items.map((i) => ({ id: i.id, qty: i.qty })),
          paymentMethod: 'cash'
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not place order.');

      state.cart.clear();
      el.orderNotes.value = '';
      renderMenu();
      renderCartBar();
      closeCheckout();
      addTrackedOrder(data.order);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // Online payment flow: must create payment intent & complete payment first
    const intentRes = await fetch('/api/payments/create-intent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tableNumber: state.tableNumber,
        items: items.map((i) => ({ id: i.id, qty: i.qty }))
      })
    });
    const intentData = await intentRes.json();
    if (!intentRes.ok) throw new Error(intentData.error || 'Could not start online payment.');

    state.currentIntent = intentData;
    el.upiQrImg.src = intentData.qrDataUrl;
    el.upiAmountText.textContent = `₹${intentData.amount}`;
    el.upiPayeeText.textContent = `${intentData.payeeName} • UPI ID: ${intentData.upiId}`;
    el.upiIntentRef.textContent = `Payment Ref: ${intentData.intentId}`;
    el.upiDeepLink.href = intentData.upiUri;

    el.checkoutStep.classList.add('hidden');
    el.onlinePayStep.classList.remove('hidden');
  } catch (err) {
    el.checkoutError.textContent = err.message;
    el.checkoutError.classList.remove('hidden');
  } finally {
    el.placeOrderBtn.disabled = false;
  }
}

async function handleConfirmOnlinePayment() {
  if (!state.currentIntent) return;
  const { items } = getCartDetails();
  el.onlinePayError.classList.add('hidden');
  el.confirmOnlinePayBtn.disabled = true;
  el.confirmOnlinePayBtn.textContent = 'Verifying Payment & Sending Order...';

  try {
    const verifyRes = await fetch('/api/payments/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        intentId: state.currentIntent.intentId,
        methodLabel: 'UPI / Online'
      })
    });
    const verifyData = await verifyRes.json();
    if (!verifyRes.ok) throw new Error(verifyData.error || 'Payment verification failed.');

    const orderRes = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tableNumber: state.tableNumber,
        customerName: el.customerName.value,
        notes: el.orderNotes.value,
        items: items.map((i) => ({ id: i.id, qty: i.qty })),
        paymentMethod: 'online',
        paymentIntentId: state.currentIntent.intentId
      })
    });
    const orderData = await orderRes.json();
    if (!orderRes.ok) throw new Error(orderData.error || 'Could not send order after payment.');

    state.currentIntent = null;
    state.cart.clear();
    el.orderNotes.value = '';
    renderMenu();
    renderCartBar();
    closeCheckout();
    addTrackedOrder(orderData.order);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    el.onlinePayError.textContent = err.message;
    el.onlinePayError.classList.remove('hidden');
  } finally {
    el.confirmOnlinePayBtn.disabled = false;
    el.confirmOnlinePayBtn.textContent = '✓ Complete Payment & Send Order to Cook';
  }
}

function connectEvents() {
  let pollTimer = null;
  const startFastPolling = () => {
    if (pollTimer) return;
    pollTimer = setInterval(fetchTrackedOrders, 3000);
  };

  const es = new EventSource('/api/events');

  es.addEventListener('serverless', () => {
    es.close();
    startFastPolling();
  });

  es.addEventListener('order_updated', (ev) => {
    try {
      const { order } = JSON.parse(ev.data);
      if (!order || !state.trackedOrderIds.includes(order.id)) return;
      const prev = state.trackedOrders.get(order.id);
      state.trackedOrders.set(order.id, order);
      renderTracker();
      if (prev && prev.status !== order.status && order.status === 'ready') {
        playReadyChime();
      }
    } catch {
      // ignore malformed event
    }
  });

  es.addEventListener('menu_updated', () => {
    loadMenu();
  });
}

async function loadMenu() {
  const res = await fetch('/api/menu');
  const data = await res.json();
  state.cafe = data.cafe;
  state.tables = data.tables;
  state.categories = data.categories;
  state.menu = data.menu;

  el.cafeName.textContent = data.cafe.name;
  el.cafeTagline.textContent = data.cafe.tagline;
  renderTables();
  renderCategories();
  renderMenu();
  renderCartBar();
}

function init() {
  const params = new URLSearchParams(window.location.search);
  const urlTable = params.get('table');
  if (urlTable && urlTable.trim()) {
    state.tableNumber = urlTable.trim();
  }

  loadTrackedIds();

  el.tableSelect.addEventListener('change', () => {
    state.tableNumber = el.tableSelect.value;
    updateTableDisplay();
  });

  el.searchInput.addEventListener('input', () => {
    state.search = el.searchInput.value;
    renderMenu();
  });

  document.querySelectorAll('.pay-option').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.pay-option').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      state.paymentMethod = btn.dataset.method;
      renderCheckoutList();
    });
  });

  el.openCheckoutBtn.addEventListener('click', openCheckout);
  el.closeModalBtn.addEventListener('click', closeCheckout);
  el.backToCartBtn.addEventListener('click', () => {
    el.onlinePayStep.classList.add('hidden');
    el.checkoutStep.classList.remove('hidden');
  });
  el.placeOrderBtn.addEventListener('click', handlePlaceOrderClick);
  el.confirmOnlinePayBtn.addEventListener('click', handleConfirmOnlinePayment);

  loadMenu();
  fetchTrackedOrders();
  connectEvents();

  // Safety fallback polling every 20s in case mobile browser suspends SSE in background
  setInterval(fetchTrackedOrders, 20000);
}

init();
