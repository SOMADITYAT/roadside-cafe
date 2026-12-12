const STORAGE_KEY = 'kettli_tracked_orders';

const state = {
  cafe: null,
  tables: [],
  tableStates: {},
  vouchers: [],
  categories: [],
  menu: [],
  activeCategory: 'All',
  activeTab: 'menu',
  search: '',
  tableNumber: '1',
  cart: new Map(),
  appliedVoucher: null,
  paymentMethod: 'online',
  currentIntent: null,
  trackedOrderIds: [],
  trackedOrders: new Map(),
  scannerStream: null,
  scannerTimer: null
};

const el = {
  toast: document.getElementById('toast'),
  cafeName: document.getElementById('cafeName'),
  cafeTagline: document.getElementById('cafeTagline'),
  tableBadge: document.getElementById('tableBadge'),
  openTablePickerBtn: document.getElementById('openTablePickerBtn'),
  heroScanBtn: document.getElementById('heroScanBtn'),
  trackerSection: document.getElementById('trackerSection'),
  voucherStripSection: document.getElementById('voucherStripSection'),
  voucherStrip: document.getElementById('voucherStrip'),
  viewAllVouchersBtn: document.getElementById('viewAllVouchersBtn'),
  menuSection: document.getElementById('menuSection'),
  vouchersView: document.getElementById('vouchersView'),
  searchInput: document.getElementById('searchInput'),
  categoryTabs: document.getElementById('categoryTabs'),
  menuGrid: document.getElementById('menuGrid'),
  cartBar: document.getElementById('cartBar'),
  cartSummaryText: document.getElementById('cartSummaryText'),
  cartSubText: document.getElementById('cartSubText'),
  openCheckoutBtn: document.getElementById('openCheckoutBtn'),
  orderNavBadge: document.getElementById('orderNavBadge'),
  navScanBtn: document.getElementById('navScanBtn'),
  checkoutModal: document.getElementById('checkoutModal'),
  closeModalBtn: document.getElementById('closeModalBtn'),
  modalTitle: document.getElementById('modalTitle'),
  checkoutStep: document.getElementById('checkoutStep'),
  onlinePayStep: document.getElementById('onlinePayStep'),
  cartItemsList: document.getElementById('cartItemsList'),
  voucherCodeInput: document.getElementById('voucherCodeInput'),
  applyVoucherBtn: document.getElementById('applyVoucherBtn'),
  removeVoucherBtn: document.getElementById('removeVoucherBtn'),
  voucherStatusMsg: document.getElementById('voucherStatusMsg'),
  checkoutSubtotal: document.getElementById('checkoutSubtotal'),
  discountRow: document.getElementById('discountRow'),
  discountLabel: document.getElementById('discountLabel'),
  checkoutDiscount: document.getElementById('checkoutDiscount'),
  checkoutTotal: document.getElementById('checkoutTotal'),
  customerName: document.getElementById('customerName'),
  customerPhone: document.getElementById('customerPhone'),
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
  onlinePayError: document.getElementById('onlinePayError'),
  scannerModal: document.getElementById('scannerModal'),
  closeScannerBtn: document.getElementById('closeScannerBtn'),
  scannerVideo: document.getElementById('scannerVideo'),
  scannerCanvas: document.getElementById('scannerCanvas'),
  scannerStatusText: document.getElementById('scannerStatusText'),
  retryCameraBtn: document.getElementById('retryCameraBtn'),
  tableZonesContainer: document.getElementById('tableZonesContainer')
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

let toastTimer = null;
function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.add('hidden'), 2600);
}

function playReadyChime() {
  try {
    if (navigator.vibrate) navigator.vibrate([160, 80, 160]);
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.07, ctx.currentTime + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.12 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.12);
      osc.stop(ctx.currentTime + idx * 0.12 + 0.25);
    });
  } catch {
    // ignore browser audio lock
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

function getTableLabel() {
  const tableObj = state.tables.find((t) => String(t.id) === String(state.tableNumber));
  if (tableObj) return tableObj.label;
  return `Table ${String(state.tableNumber).padStart(2, '0')}`;
}

function updateTableDisplay() {
  const label = getTableLabel();
  el.tableBadge.textContent = label;
  el.modalTitle.textContent = `Order Summary — ${label}`;
  renderCartBar();
}

function setActiveTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll('.bottom-nav-btn[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });

  if (tab === 'menu') {
    el.menuSection.classList.remove('hidden');
    el.voucherStripSection.classList.remove('hidden');
    el.vouchersView.classList.add('hidden');
    renderTracker();
  } else if (tab === 'vouchers') {
    el.menuSection.classList.add('hidden');
    el.voucherStripSection.classList.add('hidden');
    el.vouchersView.classList.remove('hidden');
    renderVouchersTab();
  } else if (tab === 'orders') {
    el.menuSection.classList.add('hidden');
    el.voucherStripSection.classList.add('hidden');
    el.vouchersView.classList.add('hidden');
    renderTracker(true);
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function getCartDetails() {
  const menuMap = new Map(state.menu.map((m) => [m.id, m]));
  const items = [];
  let totalQty = 0;
  let subtotalAmount = 0;

  for (const [id, qty] of state.cart.entries()) {
    const item = menuMap.get(id);
    if (!item || !item.available || qty <= 0) continue;
    items.push({ ...item, qty, lineTotal: item.price * qty });
    totalQty += qty;
    subtotalAmount += item.price * qty;
  }

  let discountAmount = 0;
  if (state.appliedVoucher) {
    const v = state.vouchers.find((item) => item.code === state.appliedVoucher.code);
    if (v && subtotalAmount >= (v.minOrder || 0)) {
      discountAmount =
        v.type === 'percent'
          ? Math.min(v.maxDiscount || Infinity, Math.round((subtotalAmount * v.value) / 100))
          : v.value;
      discountAmount = Math.max(0, Math.min(subtotalAmount, discountAmount));
    } else if (v) {
      state.appliedVoucher = null;
    }
  }

  const finalAmount = Math.max(0, subtotalAmount - discountAmount);
  return { items, totalQty, subtotalAmount, discountAmount, finalAmount };
}

function renderVoucherCardsHtml(list) {
  const { subtotalAmount } = getCartDetails();
  return list
    .map((v) => {
      const isApplied = state.appliedVoucher && state.appliedVoucher.code === v.code;
      const needed = Math.max(0, (v.minOrder || 0) - subtotalAmount);
      const helper = isApplied
        ? 'Applied to current bag'
        : needed === 0
          ? 'Tap to apply'
          : `Add ₹${needed} more`;

      return `
        <div class="voucher-card ${isApplied ? 'applied' : ''}" data-code="${escapeHtml(v.code)}">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <span class="voucher-code">${escapeHtml(v.code)}</span>
            <span class="badge ${isApplied ? 'badge-paid' : 'badge-neutral'}">${escapeHtml(v.badge || 'OFFER')}</span>
          </div>
          <div style="font-weight:600; font-size:13px;">${escapeHtml(v.title)}</div>
          <div style="font-size:11.5px; color:var(--ink-secondary); margin-top:2px;">${escapeHtml(v.description)}</div>
          <div class="num" style="font-size:11.5px; font-weight:600; margin-top:6px; color:${isApplied ? 'var(--green)' : 'var(--accent)'};">
            ${escapeHtml(helper)}
          </div>
        </div>
      `;
    })
    .join('');
}

function renderVouchers() {
  if (!state.vouchers.length) {
    el.voucherStripSection.classList.add('hidden');
    return;
  }
  el.voucherStrip.innerHTML = renderVoucherCardsHtml(state.vouchers);
  el.voucherStrip.querySelectorAll('.voucher-card').forEach((card) => {
    card.addEventListener('click', () => handleSelectVoucher(card.dataset.code));
  });
}

function renderVouchersTab() {
  el.vouchersView.innerHTML = `
    <div class="card">
      <h2 style="margin:0 0 4px; font-size:17px;">Offers &amp; Vouchers</h2>
      <p style="margin:0 0 12px; font-size:12.5px; color:var(--ink-secondary);">
        Select a voucher below to apply it to your current bag. Valid on both UPI and Cash orders.
      </p>
      <div style="display:grid; gap:10px;">
        ${renderVoucherCardsHtml(state.vouchers)}
      </div>
    </div>
  `;
  el.vouchersView.querySelectorAll('.voucher-card').forEach((card) => {
    card.addEventListener('click', () => handleSelectVoucher(card.dataset.code));
  });
}

async function handleSelectVoucher(code, fromCheckout = false) {
  const { items, totalQty } = getCartDetails();
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanCode) return;

  if (totalQty === 0) {
    showToast(`Add items first to apply ${cleanCode}`);
    return;
  }

  try {
    const res = await fetch('/api/vouchers/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: cleanCode,
        items: items.map((i) => ({ id: i.id, qty: i.qty }))
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Voucher cannot be applied.');

    state.appliedVoucher = {
      code: data.voucher.code,
      discountAmount: data.discountAmount
    };
    showToast(`${data.voucher.code} applied — saved ₹${data.discountAmount}`);
    renderVouchers();
    if (state.activeTab === 'vouchers') renderVouchersTab();
    renderCartBar();
    if (fromCheckout || !el.checkoutModal.classList.contains('hidden')) {
      renderCheckoutList();
    }
  } catch (err) {
    if (fromCheckout) {
      el.voucherStatusMsg.style.color = 'var(--red)';
      el.voucherStatusMsg.textContent = err.message;
    } else {
      showToast(err.message);
    }
  }
}

function clearVoucher() {
  state.appliedVoucher = null;
  el.voucherCodeInput.value = '';
  el.voucherStatusMsg.textContent = '';
  renderVouchers();
  if (state.activeTab === 'vouchers') renderVouchersTab();
  renderCartBar();
  renderCheckoutList();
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

function setCartQty(id, delta) {
  const current = state.cart.get(id) || 0;
  const next = current + delta;
  if (next <= 0) {
    state.cart.delete(id);
  } else {
    state.cart.set(id, next);
  }
  renderMenu();
  renderVouchers();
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
    .map((item, idx) => {
      const qty = state.cart.get(item.id) || 0;
      const actionHtml = !item.available
        ? '<span class="badge badge-cancelled">Sold Out</span>'
        : qty === 0
          ? `<button class="btn btn-outline add-btn" data-id="${escapeHtml(item.id)}" style="padding:7px 14px;">+ Add</button>`
          : `<div class="qty-stepper">
               <button type="button" class="dec-btn" data-id="${escapeHtml(item.id)}" aria-label="Decrease">−</button>
               <span class="num">${qty}</span>
               <button type="button" class="inc-btn" data-id="${escapeHtml(item.id)}" aria-label="Increase">+</button>
             </div>`;

      return `
        <article class="menu-item ${item.available ? '' : 'sold-out'}" style="animation-delay:${Math.min(idx * 20, 180)}ms;">
          <div>
            <h3 class="menu-item-title">
              <span class="veg-mark" title="Vegetarian"></span>${escapeHtml(item.name)}
            </h3>
            <p class="menu-item-desc">${escapeHtml(item.description)}</p>
            <div class="menu-item-meta">
              <span class="menu-item-price num">₹${item.price}</span>
              <span class="menu-item-time num">${item.prepMinutes} min</span>
              ${item.popular ? '<span class="badge badge-neutral">House Favorite</span>' : ''}
            </div>
          </div>
          <div class="menu-item-action">
            <span style="font-size:11px; color:var(--ink-muted);">${escapeHtml(item.category)}</span>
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
  const { totalQty, finalAmount, discountAmount } = getCartDetails();
  if (totalQty === 0) {
    el.cartBar.classList.add('hidden');
    return;
  }
  el.cartBar.classList.remove('hidden');
  el.cartSummaryText.textContent = `${totalQty} item${totalQty > 1 ? 's' : ''} · ₹${finalAmount}`;
  el.cartSubText.textContent =
    discountAmount > 0
      ? `${getTableLabel()} · Saved ₹${discountAmount}`
      : `${getTableLabel()} · Ready to order`;
}

function renderCheckoutList() {
  const { items, subtotalAmount, discountAmount, finalAmount } = getCartDetails();
  el.checkoutSubtotal.textContent = `₹${subtotalAmount}`;
  el.checkoutTotal.textContent = `₹${finalAmount}`;

  if (state.appliedVoucher && discountAmount > 0) {
    el.discountRow.classList.remove('hidden');
    el.discountLabel.textContent = `Voucher (${state.appliedVoucher.code})`;
    el.checkoutDiscount.textContent = `-₹${discountAmount}`;
    el.voucherCodeInput.value = state.appliedVoucher.code;
    el.removeVoucherBtn.classList.remove('hidden');
    el.voucherStatusMsg.style.color = 'var(--green)';
    el.voucherStatusMsg.textContent = `${state.appliedVoucher.code} applied (₹${discountAmount} off)`;
  } else {
    el.discountRow.classList.add('hidden');
    el.removeVoucherBtn.classList.add('hidden');
    if (!el.voucherStatusMsg.textContent.includes('Add ₹')) {
      el.voucherStatusMsg.textContent = '';
    }
  }

  el.cartItemsList.innerHTML = items
    .map(
      (item) => `
      <div class="cart-line">
        <div>
          <strong style="font-weight:600;">${escapeHtml(item.name)}</strong>
          <div class="num" style="font-size:12px; color:var(--ink-muted);">₹${item.price} × ${item.qty}</div>
        </div>
        <strong class="num">₹${item.lineTotal}</strong>
      </div>
    `
    )
    .join('');

  el.placeOrderBtn.textContent =
    state.paymentMethod === 'online'
      ? `Pay Online ₹${finalAmount}`
      : `Place Cash Order · ₹${finalAmount}`;
}

function renderTracker(forceEmptyMessage = false) {
  const orders = state.trackedOrderIds
    .map((id) => state.trackedOrders.get(id))
    .filter(Boolean);

  const activeCount = orders.filter((o) => ['pending', 'preparing', 'ready'].includes(o.status)).length;
  if (activeCount > 0) {
    el.orderNavBadge.textContent = String(activeCount);
    el.orderNavBadge.classList.remove('hidden');
  } else {
    el.orderNavBadge.classList.add('hidden');
  }

  if (orders.length === 0) {
    if (forceEmptyMessage || state.activeTab === 'orders') {
      el.trackerSection.classList.remove('hidden');
      el.trackerSection.innerHTML = `
        <div class="card" style="text-align:center; padding:28px 18px;">
          <h3 style="margin:0 0 6px; font-size:16px;">No Active Orders</h3>
          <p style="margin:0 0 14px; font-size:13px; color:var(--ink-secondary);">
            Place an order from the menu to follow live preparation updates here.
          </p>
          <button class="btn btn-dark" type="button" id="goMenuFromEmptyBtn">Browse Menu</button>
        </div>
      `;
      document.getElementById('goMenuFromEmptyBtn')?.addEventListener('click', () => setActiveTab('menu'));
    } else {
      el.trackerSection.classList.add('hidden');
      el.trackerSection.innerHTML = '';
    }
    return;
  }

  el.trackerSection.classList.remove('hidden');

  const stepsOrder = ['pending', 'preparing', 'ready', 'served'];
  const stepLabels = {
    pending: 'Received',
    preparing: 'Preparing',
    ready: 'Ready',
    served: 'Served'
  };

  el.trackerSection.innerHTML = orders
    .map((order) => {
      const idx = stepsOrder.indexOf(order.status);
      const isReady = order.status === 'ready';
      const isCancelled = order.status === 'cancelled';

      const payBadge =
        order.paymentStatus === 'paid'
          ? `<span class="badge badge-paid">Paid · ${escapeHtml(order.paymentDetails?.method === 'online' ? 'UPI' : 'Cash')}</span>`
          : `<span class="badge badge-cash num">Cash Due ₹${order.totalAmount}</span>`;

      const statusBadge = `<span class="badge badge-${escapeHtml(order.status)}">${escapeHtml(stepLabels[order.status] || order.status)}</span>`;

      const stepperHtml = isCancelled
        ? `<div class="alert-box alert-error" style="margin:10px 0;">This order was cancelled.</div>`
        : `<div class="stepper">
            ${stepsOrder
              .map((step, sIdx) => {
                const cls = sIdx < idx ? 'done' : sIdx === idx ? 'active' : '';
                return `<div class="step-item ${cls}">${stepLabels[step]}</div>`;
              })
              .join('')}
          </div>`;

      const readyCallout = isReady
        ? `<div class="alert-box alert-success" style="margin-bottom:10px; font-weight:600;">
             Order #${order.orderNumber} is ready for Table ${escapeHtml(order.tableNumber)}.
           </div>`
        : '';

      const historyHtml = (order.statusHistory || [])
        .map(
          (entry) => `
          <div class="timeline-row">
            <time>${escapeHtml(formatTime(entry.at))}</time>
            <span>${escapeHtml(entry.message)}</span>
          </div>
        `
        )
        .join('');

      const itemSummary = (order.items || []).map((i) => `${i.qty}× ${i.name}`).join(', ');
      const voucherInfo = order.voucherCode
        ? ` · ${escapeHtml(order.voucherCode)} (-₹${order.discountAmount})`
        : '';

      return `
        <article class="tracker-card ${isReady ? 'ready-highlight' : ''}">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
            <div>
              <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                <strong class="num" style="font-size:15.5px;">Order #${order.orderNumber}</strong>
                <span class="badge badge-neutral num">Table ${escapeHtml(order.tableNumber)}</span>
                ${statusBadge}
                ${payBadge}
              </div>
              <div class="num" style="font-size:12px; color:var(--ink-secondary); margin-top:4px;">
                ${escapeHtml(itemSummary)} · <strong>₹${order.totalAmount}</strong>${voucherInfo} · Est. ${order.estimatedMinutes} min
              </div>
            </div>
            ${
              order.status === 'served' || isCancelled
                ? `<button class="btn btn-outline dismiss-track-btn" data-id="${escapeHtml(order.id)}" style="padding:5px 9px; font-size:11.5px;">Dismiss</button>`
                : `<span class="live-indicator"><span class="live-dot"></span>Live</span>`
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
    const voucherCode = state.appliedVoucher ? state.appliedVoucher.code : null;

    if (state.paymentMethod === 'cash') {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableNumber: state.tableNumber,
          customerName: el.customerName.value,
          customerPhone: el.customerPhone.value,
          notes: el.orderNotes.value,
          items: items.map((i) => ({ id: i.id, qty: i.qty })),
          paymentMethod: 'cash',
          voucherCode
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not place order.');

      state.cart.clear();
      state.appliedVoucher = null;
      el.orderNotes.value = '';
      renderMenu();
      renderVouchers();
      renderCartBar();
      closeCheckout();
      addTrackedOrder(data.order);
      showToast(`Order #${data.order.orderNumber} sent to kitchen`);
      setActiveTab('orders');
      return;
    }

    const intentRes = await fetch('/api/payments/create-intent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tableNumber: state.tableNumber,
        items: items.map((i) => ({ id: i.id, qty: i.qty })),
        voucherCode
      })
    });
    const intentData = await intentRes.json();
    if (!intentRes.ok) throw new Error(intentData.error || 'Could not initialize payment.');

    state.currentIntent = intentData;
    el.upiQrImg.src = intentData.qrDataUrl;
    el.upiAmountText.textContent = `₹${intentData.amount}`;
    el.upiPayeeText.textContent = `${intentData.payeeName} · ${intentData.upiId}`;
    el.upiIntentRef.textContent = `Reference: ${intentData.intentId}${intentData.voucherCode ? ` · ${intentData.voucherCode}` : ''}`;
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
  el.confirmOnlinePayBtn.textContent = 'Verifying Payment...';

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
        customerPhone: el.customerPhone.value,
        notes: el.orderNotes.value,
        items: items.map((i) => ({ id: i.id, qty: i.qty })),
        paymentMethod: 'online',
        paymentIntentId: state.currentIntent.intentId,
        voucherCode: state.currentIntent.voucherCode || null
      })
    });
    const orderData = await orderRes.json();
    if (!orderRes.ok) throw new Error(orderData.error || 'Could not send order after payment.');

    state.currentIntent = null;
    state.cart.clear();
    state.appliedVoucher = null;
    el.orderNotes.value = '';
    renderMenu();
    renderVouchers();
    renderCartBar();
    closeCheckout();
    addTrackedOrder(orderData.order);
    showToast(`Paid · Order #${orderData.order.orderNumber} sent to kitchen`);
    setActiveTab('orders');
  } catch (err) {
    el.onlinePayError.textContent = err.message;
    el.onlinePayError.classList.remove('hidden');
  } finally {
    el.confirmOnlinePayBtn.disabled = false;
    el.confirmOnlinePayBtn.textContent = 'Confirm Payment & Send Order';
  }
}

/* Zone-grouped Table Floor Picker & QR Scanner */
function renderTableFloorGrid() {
  const byZone = new Map();
  for (const t of state.tables) {
    const zone = t.area || 'Main Floor';
    if (!byZone.has(zone)) byZone.set(zone, []);
    byZone.get(zone).push(t);
  }

  el.tableZonesContainer.innerHTML = [...byZone.entries()]
    .map(([zone, tables]) => {
      const cards = tables
        .map((t) => {
          const selected = String(t.id) === String(state.tableNumber);
          const st = state.tableStates[String(t.id)] || { status: 'available' };
          const statusLabel =
            st.status === 'available'
              ? `${t.seats || 4} seats · Open`
              : st.status === 'ready'
                ? `Order #${st.orderNumber} Ready`
                : `Order #${st.orderNumber} Active`;

          return `
            <button type="button" class="table-tile ${selected ? 'selected' : ''}" data-table="${escapeHtml(t.id)}">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <strong class="num" style="font-size:13.5px;">${escapeHtml(t.label)}</strong>
                <span style="font-size:10.5px; opacity:0.75;">${selected ? 'Selected' : 'Select'}</span>
              </div>
              <div class="num" style="font-size:11px; margin-top:4px; opacity:${selected ? '0.85' : '0.7'};">
                ${escapeHtml(statusLabel)}
              </div>
            </button>
          `;
        })
        .join('');

      return `
        <div class="table-zone-group">
          <div class="table-zone-label">${escapeHtml(zone)}</div>
          <div class="table-floor-grid">${cards}</div>
        </div>
      `;
    })
    .join('');

  el.tableZonesContainer.querySelectorAll('.table-tile').forEach((btn) => {
    btn.addEventListener('click', () => lockOntoTable(btn.dataset.table));
  });
}

function lockOntoTable(tableId) {
  state.tableNumber = String(tableId);
  updateTableDisplay();
  renderTableFloorGrid();
  stopScannerCamera();
  el.scannerModal.classList.add('hidden');
  if (navigator.vibrate) navigator.vibrate(80);
  showToast(`Switched to ${getTableLabel()}`);
}

function parseScannedTable(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return null;
  try {
    const parsedUrl = new URL(text);
    const t = parsedUrl.searchParams.get('table');
    if (t) return t.trim();
  } catch {
    // not a full URL
  }
  const match = text.match(/table[=:\s#-]*(\d+)/i) || text.match(/^(\d{1,3})$/);
  return match ? match[1] : null;
}

function stopScannerCamera() {
  if (state.scannerTimer) {
    clearInterval(state.scannerTimer);
    state.scannerTimer = null;
  }
  if (state.scannerStream) {
    state.scannerStream.getTracks().forEach((track) => track.stop());
    state.scannerStream = null;
  }
  el.scannerVideo.srcObject = null;
}

async function startScannerCamera() {
  stopScannerCamera();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    el.scannerStatusText.textContent = 'Camera unavailable — select your table below';
    return;
  }

  el.scannerStatusText.textContent = 'Starting camera...';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false
    });
    state.scannerStream = stream;
    el.scannerVideo.srcObject = stream;
    await el.scannerVideo.play();
    el.scannerStatusText.textContent = 'Align the table QR inside the frame';

    const detector = 'BarcodeDetector' in window ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
    const ctx = el.scannerCanvas.getContext('2d', { willReadFrequently: true });

    state.scannerTimer = setInterval(async () => {
      if (el.scannerVideo.readyState < 2) return;
      try {
        let foundText = '';
        if (detector) {
          const codes = await detector.detect(el.scannerVideo);
          if (codes.length > 0) foundText = codes[0].rawValue;
        } else if (window.jsQR) {
          el.scannerCanvas.width = el.scannerVideo.videoWidth;
          el.scannerCanvas.height = el.scannerVideo.videoHeight;
          ctx.drawImage(el.scannerVideo, 0, 0, el.scannerCanvas.width, el.scannerCanvas.height);
          const imgData = ctx.getImageData(0, 0, el.scannerCanvas.width, el.scannerCanvas.height);
          const decoded = window.jsQR(imgData.data, imgData.width, imgData.height);
          if (decoded && decoded.data) foundText = decoded.data;
        }

        if (foundText) {
          const tableId = parseScannedTable(foundText);
          if (tableId) {
            lockOntoTable(tableId);
          } else {
            el.scannerStatusText.textContent = 'Unrecognized QR — scan a Kettli table code';
          }
        }
      } catch {
        // ignore transient frame read error
      }
    }, 280);
  } catch {
    el.scannerStatusText.textContent = 'Camera access denied — select your table below';
  }
}

function openScannerModal() {
  renderTableFloorGrid();
  el.scannerModal.classList.remove('hidden');
  startScannerCamera();
}

function closeScannerModal() {
  stopScannerCamera();
  el.scannerModal.classList.add('hidden');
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
        showToast(`Order #${order.orderNumber} is ready`);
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
  state.tableStates = data.tableStates || {};
  state.vouchers = data.vouchers || [];
  state.categories = data.categories;
  state.menu = data.menu;

  el.cafeName.textContent = data.cafe.name;
  el.cafeTagline.textContent = data.cafe.tagline;
  updateTableDisplay();
  renderVouchers();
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

  el.searchInput.addEventListener('input', () => {
    state.search = el.searchInput.value;
    renderMenu();
  });

  document.querySelectorAll('.bottom-nav-btn[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
  });

  el.viewAllVouchersBtn.addEventListener('click', () => setActiveTab('vouchers'));
  el.openTablePickerBtn.addEventListener('click', openScannerModal);
  el.heroScanBtn.addEventListener('click', openScannerModal);
  el.navScanBtn.addEventListener('click', openScannerModal);
  el.closeScannerBtn.addEventListener('click', closeScannerModal);
  el.retryCameraBtn.addEventListener('click', startScannerCamera);

  document.querySelectorAll('.pay-tile').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.pay-tile').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      state.paymentMethod = btn.dataset.method;
      renderCheckoutList();
    });
  });

  el.applyVoucherBtn.addEventListener('click', () => handleSelectVoucher(el.voucherCodeInput.value, true));
  el.removeVoucherBtn.addEventListener('click', clearVoucher);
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

  setInterval(fetchTrackedOrders, 20000);
}

init();
