const STORAGE_KEY = 'roadside_cafe_tracked_orders';

const ITEM_ICONS = {
  'masala-chai': '🫖',
  'adrak-chai': '☕',
  'cold-coffee': '🧋',
  'nimbu-soda': '🍋',
  'bun-maska': '🥐',
  'vada-pav': '🍔',
  'samosa-plate': '🥟',
  'masala-maggi': '🍜',
  'cheese-maggi': '🧀',
  'bombay-sandwich': '🥪',
  'peri-peri-fries': '🍟',
  'brownie-icecream': '🍫'
};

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
  appliedVoucher: null, // { code, discountAmount, finalAmount }
  paymentMethod: 'online',
  currentIntent: null,
  trackedOrderIds: [],
  trackedOrders: new Map(),
  scannerStream: null,
  scannerTimer: null
};

const el = {
  toast: document.getElementById('toast'),
  confettiLayer: document.getElementById('confettiLayer'),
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
  tableFloorGrid: document.getElementById('tableFloorGrid')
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

function launchConfetti() {
  const colors = ['#dfa24f', '#c85a26', '#16a34a', '#ffffff', '#f59e0b'];
  el.confettiLayer.innerHTML = '';
  for (let i = 0; i < 24; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left = `${10 + Math.random() * 80}%`;
    piece.style.top = `${10 + Math.random() * 25}%`;
    piece.style.background = colors[i % colors.length];
    piece.style.animationDelay = `${Math.random() * 0.18}s`;
    el.confettiLayer.appendChild(piece);
  }
  setTimeout(() => {
    el.confettiLayer.innerHTML = '';
  }, 1500);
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
    // ignore autoplay restriction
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
  return tableObj ? tableObj.label : `Table ${state.tableNumber}`;
}

function updateTableDisplay() {
  const label = getTableLabel();
  el.tableBadge.textContent = label;
  el.modalTitle.textContent = `Review Order — ${label}`;
  const heroLabel = document.getElementById('desktopHeroTableLabel');
  if (heroLabel) heroLabel.textContent = `${label} Selected`;
  const sideTableSub = document.getElementById('desktopCartTableSub');
  if (sideTableSub) sideTableSub.textContent = `${label} • Ready to order`;
  renderCartBar();
}

function setActiveTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll('.bottom-nav-btn[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
  document.querySelectorAll('.desktop-nav-link[data-tab]').forEach((btn) => {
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
        ? '✓ Applied to cart'
        : needed === 0
          ? 'Tap to apply now'
          : `Add ₹${needed} more to unlock`;

      return `
        <div class="voucher-pill-card ${isApplied ? 'applied' : ''}" data-code="${escapeHtml(v.code)}">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <span class="voucher-code-tag">${escapeHtml(v.code)}</span>
            <span class="badge ${isApplied ? 'badge-paid' : 'badge-popular'}">${escapeHtml(v.badge || 'OFFER')}</span>
          </div>
          <div style="font-weight:800; font-size:13px;">${escapeHtml(v.title)}</div>
          <div style="font-size:11px; color:var(--muted); margin-top:2px;">${escapeHtml(v.description)}</div>
          <div style="font-size:11px; font-weight:800; margin-top:6px; color:${isApplied ? 'var(--green)' : 'var(--accent)'};">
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
  el.voucherStrip.querySelectorAll('.voucher-pill-card').forEach((card) => {
    card.addEventListener('click', () => handleSelectVoucher(card.dataset.code));
  });
}

function renderVouchersTab() {
  el.vouchersView.innerHTML = `
    <div class="card">
      <h2 style="margin:0 0 4px; font-size:18px;">🎟️ Available Cafe Vouchers</h2>
      <p style="margin:0 0 12px; font-size:12px; color:var(--muted);">
        Tap any voucher to apply it to your cart automatically. Works with both Online UPI &amp; Cash orders!
      </p>
      <div style="display:grid; gap:10px;">
        ${renderVoucherCardsHtml(state.vouchers)}
      </div>
    </div>
  `;
  el.vouchersView.querySelectorAll('.voucher-pill-card').forEach((card) => {
    card.addEventListener('click', () => handleSelectVoucher(card.dataset.code));
  });
}

async function handleSelectVoucher(code, fromCheckout = false) {
  const { items, totalQty } = getCartDetails();
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanCode) return;

  if (totalQty === 0) {
    showToast(`Add items to cart first, then tap ${cleanCode}!`);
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
    launchConfetti();
    showToast(`🎉 ${data.voucher.code} applied! You saved ₹${data.discountAmount}`);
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
  renderCartBar(true);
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
    el.menuGrid.innerHTML = '<div class="card">No dishes match your search.</div>';
    return;
  }

  el.menuGrid.innerHTML = filtered
    .map((item, idx) => {
      const qty = state.cart.get(item.id) || 0;
      const icon = ITEM_ICONS[item.id] || '🍽️';
      const actionHtml = !item.available
        ? '<span class="badge badge-cancelled">Sold Out</span>'
        : qty === 0
          ? `<button class="btn btn-primary add-btn" data-id="${escapeHtml(item.id)}" style="padding:7px 13px;">+ Add</button>`
          : `<div class="qty-control">
               <button type="button" class="dec-btn" data-id="${escapeHtml(item.id)}">−</button>
               <span>${qty}</span>
               <button type="button" class="inc-btn" data-id="${escapeHtml(item.id)}">+</button>
             </div>`;

      return `
        <article class="menu-card ${item.available ? '' : 'sold-out'}" style="animation-delay:${Math.min(idx * 25, 220)}ms;">
          <div class="dish-thumb">${icon}</div>
          <div>
            <div style="display:flex; justify-content:space-between; gap:8px; align-items:flex-start;">
              <h3 class="menu-title"><span class="veg-dot" title="Veg"></span>${escapeHtml(item.name)}</h3>
              ${item.popular ? '<span class="badge badge-popular">Bestseller</span>' : ''}
            </div>
            <p class="menu-desc">${escapeHtml(item.description)}</p>
            <div class="menu-bottom">
              <div>
                <div class="price">₹${item.price}</div>
                <div class="prep-time">⏱ ~${item.prepMinutes} mins</div>
              </div>
              ${actionHtml}
            </div>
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

function renderDesktopCartSidebar() {
  const container = document.getElementById('desktopCartBody');
  if (!container) return;
  const { items, totalQty, subtotalAmount, discountAmount, finalAmount } = getCartDetails();

  if (totalQty === 0) {
    container.innerHTML = `
      <div style="text-align:center; padding:18px 8px;">
        <div style="font-size:32px; margin-bottom:6px;">☕</div>
        <div style="font-weight:700; font-size:14px; margin-bottom:4px;">Your order bag is empty</div>
        <p style="margin:0 0 12px; font-size:12px; color:var(--muted);">
          Add chai, snacks or hot bowls from the menu. Apply vouchers at checkout!
        </p>
        <button id="desktopScanQuickBtn" type="button" class="btn btn-outline" style="width:100%; font-size:12px;">
          📷 Scan Table QR / Switch Table
        </button>
      </div>
    `;
    document.getElementById('desktopScanQuickBtn')?.addEventListener('click', openScannerModal);
    return;
  }

  container.innerHTML = `
    <div style="display:grid; gap:8px; max-height:280px; overflow-y:auto; margin-bottom:12px;">
      ${items
        .map(
          (item) => `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 0; border-bottom:1px dashed var(--border);">
            <div style="min-width:0;">
              <div style="font-size:13px; font-weight:700;">${escapeHtml(item.name)}</div>
              <div style="font-size:11px; color:var(--muted);">₹${item.price} × ${item.qty} = ₹${item.lineTotal}</div>
            </div>
            <div class="qty-control">
              <button type="button" class="side-dec-btn" data-id="${escapeHtml(item.id)}">−</button>
              <span>${item.qty}</span>
              <button type="button" class="side-inc-btn" data-id="${escapeHtml(item.id)}">+</button>
            </div>
          </div>
        `
        )
        .join('')}
    </div>
    <div style="display:grid; gap:4px; font-size:12px; margin-bottom:12px;">
      <div style="display:flex; justify-content:space-between; color:var(--muted);">
        <span>Subtotal (${totalQty} item${totalQty > 1 ? 's' : ''})</span>
        <span>₹${subtotalAmount}</span>
      </div>
      ${
        discountAmount > 0
          ? `<div style="display:flex; justify-content:space-between; color:var(--green); font-weight:700;">
               <span>Voucher (${escapeHtml(state.appliedVoucher.code)})</span>
               <span>-₹${discountAmount}</span>
             </div>`
          : ''
      }
      <div style="display:flex; justify-content:space-between; font-size:16px; font-weight:800; padding-top:6px; border-top:1px solid var(--border);">
        <span>Total</span>
        <span>₹${finalAmount}</span>
      </div>
    </div>
    <button id="desktopProceedCheckoutBtn" type="button" class="btn btn-primary" style="width:100%; padding:12px; font-size:14px;">
      Review &amp; Pay ₹${finalAmount} →
    </button>
  `;

  container.querySelectorAll('.side-inc-btn').forEach((btn) => {
    btn.addEventListener('click', () => setCartQty(btn.dataset.id, 1));
  });
  container.querySelectorAll('.side-dec-btn').forEach((btn) => {
    btn.addEventListener('click', () => setCartQty(btn.dataset.id, -1));
  });
  document.getElementById('desktopProceedCheckoutBtn')?.addEventListener('click', openCheckout);
}

function renderCartBar(bump = false) {
  renderDesktopCartSidebar();
  const { totalQty, finalAmount, discountAmount } = getCartDetails();
  if (totalQty === 0) {
    el.cartBar.classList.add('hidden');
    return;
  }
  el.cartBar.classList.remove('hidden');
  el.cartSummaryText.textContent = `${totalQty} item${totalQty > 1 ? 's' : ''} • ₹${finalAmount}`;
  el.cartSubText.textContent =
    discountAmount > 0
      ? `${getTableLabel()} • Saved ₹${discountAmount} with ${state.appliedVoucher.code}`
      : `${getTableLabel()} • Tap to review & pay`;

  if (bump) {
    el.cartBar.classList.remove('bump');
    void el.cartBar.offsetWidth;
    el.cartBar.classList.add('bump');
  }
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
    el.voucherStatusMsg.textContent = `✓ ${state.appliedVoucher.code} applied — saving ₹${discountAmount}`;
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
      ? `Pay Online ₹${finalAmount} →`
      : `Send Cash Order to Cook (₹${finalAmount})`;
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
          <div style="font-size:36px; margin-bottom:8px;">🫖</div>
          <h3 style="margin:0 0 6px;">No Active Orders Yet</h3>
          <p style="margin:0 0 14px; font-size:13px; color:var(--muted);">
            Order your favorite chai or snack from the Menu to track live cook updates right here!
          </p>
          <button class="btn btn-primary" type="button" id="goMenuFromEmptyBtn">Browse Menu</button>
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
    pending: '1. To Cook',
    preparing: '2. Cooking',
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
        ? `<div class="note-box" style="background:var(--red-soft); color:var(--red); margin:10px 0;">This order was cancelled.</div>`
        : `<div class="stepper">
            ${stepsOrder
              .map((step, sIdx) => {
                const cls = sIdx < idx ? 'done' : sIdx === idx ? 'active' : '';
                return `<div class="step-box ${cls}">${stepLabels[step]}</div>`;
              })
              .join('')}
          </div>`;

      const readyCallout = isReady
        ? `<div class="note-box" style="background:var(--green-soft); color:var(--green); font-weight:800; margin-bottom:10px;">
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

      const itemSummary = (order.items || []).map((i) => `${i.qty}× ${i.name}`).join(', ');
      const voucherInfo = order.voucherCode
        ? ` • <span style="color:var(--green); font-weight:700;">${escapeHtml(order.voucherCode)} (-₹${order.discountAmount})</span>`
        : '';

      return `
        <article class="tracker-card ${isReady ? 'ready-glow' : ''}">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
            <div>
              <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                <strong style="font-size:16px;">Order #${order.orderNumber}</strong>
                <span class="table-pill">Table ${escapeHtml(order.tableNumber)}</span>
                ${statusBadge}
                ${payBadge}
              </div>
              <div style="font-size:12px; color:var(--muted); margin-top:4px;">
                ${escapeHtml(itemSummary)} • <strong>₹${order.totalAmount}</strong>${voucherInfo} • ~${order.estimatedMinutes}m
              </div>
            </div>
            ${
              order.status === 'served' || isCancelled
                ? `<button class="btn btn-outline dismiss-track-btn" data-id="${escapeHtml(order.id)}" style="padding:5px 9px; font-size:11px;">Hide</button>`
                : `<span style="font-size:11px; color:var(--green); font-weight:800;"><span class="live-dot"></span>Live</span>`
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
      launchConfetti();
      showToast(`✅ Order #${data.order.orderNumber} sent to cook!`);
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
    if (!intentRes.ok) throw new Error(intentData.error || 'Could not start online payment.');

    state.currentIntent = intentData;
    el.upiQrImg.src = intentData.qrDataUrl;
    el.upiAmountText.textContent = `₹${intentData.amount}`;
    el.upiPayeeText.textContent = `${intentData.payeeName} • UPI ID: ${intentData.upiId}`;
    el.upiIntentRef.textContent = `Ref: ${intentData.intentId}${intentData.voucherCode ? ` • Voucher ${intentData.voucherCode} applied` : ''}`;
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
  el.confirmOnlinePayBtn.textContent = 'Verifying & Sending to Cook...';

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
    launchConfetti();
    showToast(`🎉 Paid! Order #${orderData.order.orderNumber} sent to cook`);
    setActiveTab('orders');
  } catch (err) {
    el.onlinePayError.textContent = err.message;
    el.onlinePayError.classList.remove('hidden');
  } finally {
    el.confirmOnlinePayBtn.disabled = false;
    el.confirmOnlinePayBtn.textContent = '✓ Complete Payment & Send to Cook';
  }
}

/* Premium In-App QR Scanner & Visual Table Selector */
function renderTableFloorGrid() {
  el.tableFloorGrid.innerHTML = state.tables
    .map((t) => {
      const selected = String(t.id) === String(state.tableNumber);
      const st = state.tableStates[String(t.id)] || { status: 'available' };
      const statusText =
        st.status === 'available'
          ? 'Ready to seat'
          : st.status === 'ready'
            ? `Order #${st.orderNumber} Ready!`
            : `Active #${st.orderNumber}`;

      return `
        <button type="button" class="table-floor-card ${selected ? 'selected' : ''}" data-table="${escapeHtml(t.id)}">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong style="font-size:14px;">${escapeHtml(t.label)}</strong>
            <span style="font-size:10px; opacity:0.8;">${selected ? '✓ Selected' : 'Select'}</span>
          </div>
          <div style="font-size:11px; opacity:0.75; margin-top:2px;">${escapeHtml(t.area || '')}</div>
          <div style="font-size:10px; margin-top:5px; color:${selected ? 'var(--gold)' : 'var(--accent)'}; font-weight:700;">
            ${escapeHtml(statusText)}
          </div>
        </button>
      `;
    })
    .join('');

  el.tableFloorGrid.querySelectorAll('.table-floor-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      lockOntoTable(btn.dataset.table);
    });
  });
}

function lockOntoTable(tableId) {
  state.tableNumber = String(tableId);
  updateTableDisplay();
  renderTableFloorGrid();
  stopScannerCamera();
  el.scannerModal.classList.add('hidden');
  if (navigator.vibrate) navigator.vibrate(90);
  showToast(`✓ Locked onto ${getTableLabel()}`);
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
    el.scannerStatusText.textContent = 'Camera unavailable in this browser — pick your table below.';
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
    el.scannerStatusText.textContent = 'Align the Table QR inside the gold corners...';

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
            el.scannerStatusText.textContent = `Scanned QR (${foundText.slice(0, 32)}) — not a cafe table QR.`;
          }
        }
      } catch {
        // ignore single frame error
      }
    }, 280);
  } catch {
    el.scannerStatusText.textContent = 'Camera permission denied or unavailable — select your table below.';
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
        showToast(`🔔 Order #${order.orderNumber} is READY!`);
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
  document.querySelectorAll('.desktop-nav-link[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
  });
  document.getElementById('desktopTableSwitchBtn')?.addEventListener('click', openScannerModal);

  el.viewAllVouchersBtn.addEventListener('click', () => setActiveTab('vouchers'));
  el.openTablePickerBtn.addEventListener('click', openScannerModal);
  el.heroScanBtn.addEventListener('click', openScannerModal);
  el.navScanBtn.addEventListener('click', openScannerModal);
  el.closeScannerBtn.addEventListener('click', closeScannerModal);
  el.retryCameraBtn.addEventListener('click', startScannerCamera);

  document.querySelectorAll('.pay-option').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.pay-option').forEach((b) => b.classList.remove('selected'));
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
