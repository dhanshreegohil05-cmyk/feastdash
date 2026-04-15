/* ===========================
   FeastDash - Main Application
   SPA with Hash-based Routing
   =========================== */

// ─── State ──────────────────────────────────────────
const state = {
  user: null,
  token: localStorage.getItem('feastdash_token'),
  cartCount: 0,
  currentCuisine: 'All',
  currentSort: 'rating',
  searchQuery: '',
  userDropdownOpen: false,
};

// ─── API Helper ─────────────────────────────────────
const API = {
  async request(url, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...options.headers };
    if (state.token) {
      headers['Authorization'] = `Bearer ${state.token}`;
    }
    try {
      const res = await fetch(url, { ...options, headers });
      const data = await res.json();
      if (!res.ok) throw { status: res.status, ...data };
      return data;
    } catch (err) {
      if (err.status === 401) {
        logout();
      }
      throw err;
    }
  },
  get: (url) => API.request(url),
  post: (url, body) => API.request(url, { method: 'POST', body: JSON.stringify(body) }),
  put: (url, body) => API.request(url, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (url) => API.request(url, { method: 'DELETE' }),
};

// ─── Router ─────────────────────────────────────────
function navigateTo(path) {
  window.location.hash = path;
}

function getRoute() {
  const hash = window.location.hash.slice(1) || '/';
  const parts = hash.split('/').filter(Boolean);
  return { path: hash, parts };
}

async function handleRoute() {
  const { path, parts } = getRoute();
  const app = document.getElementById('app');
  
  // Close dropdown on navigation
  state.userDropdownOpen = false;

  if (path === '/' || path === '') {
    await renderHomePage(app);
  } else if (parts[0] === 'restaurant' && parts[1]) {
    await renderRestaurantPage(app, parts[1]);
  } else if (parts[0] === 'cart') {
    await renderCartPage(app);
  } else if (parts[0] === 'orders') {
    if (parts[1]) {
      await renderOrderDetailPage(app, parts[1]);
    } else {
      await renderOrdersPage(app);
    }
  } else if (parts[0] === 'order-success' && parts[1]) {
    await renderOrderSuccessPage(app, parts[1]);
  } else {
    app.innerHTML = `
      <div class="cart-empty" style="padding-top:120px">
        <div class="cart-empty-icon">🔍</div>
        <h3>Page Not Found</h3>
        <p>The page you're looking for doesn't exist.</p>
        <button class="btn btn-primary" onclick="navigateTo('/')">Go Home</button>
      </div>`;
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

window.addEventListener('hashchange', handleRoute);

// ─── Init ───────────────────────────────────────────
async function init() {
  if (state.token) {
    try {
      const data = await API.get('/api/auth/me');
      state.user = data.user;
      updateAuthUI();
      updateCartBadge();
    } catch {
      state.token = null;
      localStorage.removeItem('feastdash_token');
    }
  }
  handleRoute();

  // Nav search
  const navSearch = document.getElementById('nav-search');
  let debounce;
  navSearch.addEventListener('input', (e) => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      state.searchQuery = e.target.value;
      if (getRoute().path === '/' || getRoute().path === '') {
        renderRestaurantSection();
      } else {
        navigateTo('/');
      }
    }, 300);
  });

  // Close dropdown when clicking outside
  document.addEventListener('click', (e) => {
    if (state.userDropdownOpen && !e.target.closest('.user-menu')) {
      state.userDropdownOpen = false;
      const dropdown = document.getElementById('user-dropdown');
      if (dropdown) dropdown.remove();
    }
  });
}

document.addEventListener('DOMContentLoaded', init);

// ─── Auth ───────────────────────────────────────────
function showAuthModal() {
  if (state.user) {
    toggleUserDropdown();
    return;
  }
  document.getElementById('auth-modal').style.display = 'flex';
  document.getElementById('login-email').focus();
}

function hideAuthModal() {
  document.getElementById('auth-modal').style.display = 'none';
  document.getElementById('login-error').textContent = '';
  document.getElementById('register-error').textContent = '';
}

function switchAuthTab(tab) {
  document.getElementById('login-tab').classList.toggle('active', tab === 'login');
  document.getElementById('register-tab').classList.toggle('active', tab === 'register');
  document.getElementById('login-form').style.display = tab === 'login' ? 'flex' : 'none';
  document.getElementById('register-form').style.display = tab === 'register' ? 'flex' : 'none';
}

async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;
  const btn = document.getElementById('login-submit');
  const err = document.getElementById('login-error');
  
  btn.disabled = true;
  btn.textContent = 'Signing in...';
  err.textContent = '';

  try {
    const data = await API.post('/api/auth/login', { email, password });
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem('feastdash_token', data.token);
    updateAuthUI();
    updateCartBadge();
    hideAuthModal();
    showToast('Welcome back, ' + data.user.name + '! 👋', 'success');
  } catch (error) {
    err.textContent = error.error || 'Login failed';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Sign In';
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const name = document.getElementById('register-name').value;
  const email = document.getElementById('register-email').value;
  const password = document.getElementById('register-password').value;
  const phone = document.getElementById('register-phone').value;
  const address = document.getElementById('register-address').value;
  const btn = document.getElementById('register-submit');
  const err = document.getElementById('register-error');
  
  btn.disabled = true;
  btn.textContent = 'Creating account...';
  err.textContent = '';

  try {
    const data = await API.post('/api/auth/register', { name, email, password, phone, address });
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem('feastdash_token', data.token);
    updateAuthUI();
    hideAuthModal();
    showToast('Welcome to FeastDash, ' + data.user.name + '! 🎉', 'success');
  } catch (error) {
    err.textContent = error.error || 'Registration failed';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Create Account';
  }
}

function logout() {
  state.token = null;
  state.user = null;
  state.cartCount = 0;
  localStorage.removeItem('feastdash_token');
  updateAuthUI();
  updateCartBadge();
  navigateTo('/');
  showToast('Signed out successfully', 'success');
}

function updateAuthUI() {
  const trigger = document.getElementById('auth-trigger');
  const label = document.getElementById('auth-label');
  
  if (state.user) {
    label.textContent = state.user.name.split(' ')[0];
    trigger.classList.remove('auth-btn');
    trigger.onclick = () => toggleUserDropdown();
  } else {
    label.textContent = 'Sign In';
    trigger.classList.add('auth-btn');
    trigger.onclick = () => showAuthModal();
  }
}

function toggleUserDropdown() {
  const existing = document.getElementById('user-dropdown');
  if (existing) {
    existing.remove();
    state.userDropdownOpen = false;
    return;
  }

  state.userDropdownOpen = true;
  const container = document.getElementById('nav-user');
  container.classList.add('user-menu');
  
  const dropdown = document.createElement('div');
  dropdown.id = 'user-dropdown';
  dropdown.className = 'user-dropdown';
  dropdown.innerHTML = `
    <div class="user-dropdown-header">
      <div class="user-dropdown-name">${state.user.name}</div>
      <div class="user-dropdown-email">${state.user.email}</div>
    </div>
    <a href="#/orders">📦 My Orders</a>
    <button class="logout-btn" onclick="logout()">🚪 Sign Out</button>
  `;
  container.appendChild(dropdown);
}

async function updateCartBadge() {
  const badge = document.getElementById('cart-badge');
  if (!state.token) {
    badge.style.display = 'none';
    state.cartCount = 0;
    return;
  }
  try {
    const data = await API.get('/api/cart');
    state.cartCount = data.summary.item_count;
    if (state.cartCount > 0) {
      badge.textContent = state.cartCount;
      badge.style.display = 'flex';
    } else {
      badge.style.display = 'none';
    }
  } catch {
    badge.style.display = 'none';
  }
}

// ─── Toast ──────────────────────────────────────────
function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `
    <span class="toast-icon">${type === 'success' ? '✅' : '❌'}</span>
    <span class="toast-message">${message}</span>
  `;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.animation = 'toastOut 0.3s ease forwards';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ─── Home Page ──────────────────────────────────────
async function renderHomePage(app) {
  app.innerHTML = `
    <!-- Hero -->
    <section class="hero">
      <div class="hero-content">
        <div class="hero-badge">
          <span class="dot"></span>
          Now delivering in your area
        </div>
        <h1>
          Delicious Food,<br>
          <span class="gradient-text">Delivered Fast</span>
        </h1>
        <p>Order from the best local restaurants with easy pickup and delivery.</p>
        <div class="hero-search">
          <svg class="search-icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          <input type="text" id="hero-search-input" placeholder="Search for restaurants or cuisines..." oninput="handleHeroSearch(this.value)">
          <button class="btn-search" onclick="handleHeroSearch(document.getElementById('hero-search-input').value)">Search</button>
        </div>
        <div class="hero-stats">
          <div class="hero-stat">
            <div class="stat-value">10+</div>
            <div class="stat-label">Restaurants</div>
          </div>
          <div class="hero-stat">
            <div class="stat-value">80+</div>
            <div class="stat-label">Menu Items</div>
          </div>
          <div class="hero-stat">
            <div class="stat-value">4.6★</div>
            <div class="stat-label">Avg. Rating</div>
          </div>
        </div>
      </div>
    </section>

    <!-- Restaurants Section -->
    <section class="section" id="restaurants-section">
      <div class="section-header">
        <div>
          <h2 class="section-title">Popular Restaurants</h2>
          <p class="section-subtitle">Choose from the best restaurants near you</p>
        </div>
        <select class="sort-select" id="sort-select" onchange="handleSort(this.value)">
          <option value="rating">Top Rated</option>
          <option value="name">Name A-Z</option>
          <option value="delivery_time">Fastest Delivery</option>
          <option value="delivery_fee">Lowest Fee</option>
        </select>
      </div>
      <div class="cuisine-filters" id="cuisine-filters"></div>
      <div class="restaurant-grid" id="restaurant-grid">
        <div class="loading-container"><div class="spinner"></div></div>
      </div>
    </section>
  `;

  await loadCuisines();
  await renderRestaurantSection();
}

function handleHeroSearch(value) {
  state.searchQuery = value;
  document.getElementById('nav-search').value = value;
  renderRestaurantSection();
  // Scroll to restaurants
  document.getElementById('restaurants-section').scrollIntoView({ behavior: 'smooth' });
}

function handleSort(value) {
  state.currentSort = value;
  renderRestaurantSection();
}

async function loadCuisines() {
  try {
    const data = await API.get('/api/restaurants/cuisines');
    const container = document.getElementById('cuisine-filters');
    const cuisines = ['All', ...data.cuisines];
    container.innerHTML = cuisines.map(c => `
      <button class="cuisine-chip ${c === state.currentCuisine ? 'active' : ''}" onclick="filterCuisine('${c}')">
        ${c === 'All' ? '🍽️ All' : getCuisineEmoji(c) + ' ' + c}
      </button>
    `).join('');
  } catch (err) {
    console.error('Failed to load cuisines:', err);
  }
}

function getCuisineEmoji(cuisine) {
  const emojis = {
    'North Indian': '🍛', 'South Indian': '🥙', 'Japanese': '🍜', 'Italian': '🍝',
    'American': '🍔', 'Chinese': '🥡', 'Mexican': '🌮', 'Desserts': '🧁',
    'Healthy': '🥗', 'Pizza': '🍕'
  };
  return emojis[cuisine] || '🍽️';
}

function filterCuisine(cuisine) {
  state.currentCuisine = cuisine;
  // Update chips
  document.querySelectorAll('.cuisine-chip').forEach(chip => {
    chip.classList.toggle('active', chip.textContent.includes(cuisine === 'All' ? 'All' : cuisine));
  });
  renderRestaurantSection();
}

async function renderRestaurantSection() {
  const grid = document.getElementById('restaurant-grid');
  if (!grid) return;

  grid.innerHTML = '<div class="loading-container"><div class="spinner"></div></div>';

  try {
    let url = `/api/restaurants?sort=${state.currentSort}`;
    if (state.currentCuisine !== 'All') url += `&cuisine=${encodeURIComponent(state.currentCuisine)}`;
    if (state.searchQuery) url += `&search=${encodeURIComponent(state.searchQuery)}`;

    const data = await API.get(url);

    if (data.restaurants.length === 0) {
      grid.innerHTML = `
        <div class="cart-empty" style="grid-column: 1 / -1; padding: 40px">
          <div class="cart-empty-icon">🔍</div>
          <h3>No restaurants found</h3>
          <p>Try adjusting your search or filters</p>
        </div>`;
      return;
    }

    grid.innerHTML = data.restaurants.map(r => `
      <div class="restaurant-card" onclick="navigateTo('/restaurant/${r.id}')" id="restaurant-${r.id}">
        <div class="restaurant-card-image">
          <span class="emoji-bg">${r.image}</span>
          ${r.delivery_fee <= 19 ? '<span class="restaurant-card-tag">Free Delivery</span>' : ''}
        </div>
        <div class="restaurant-card-body">
          <div class="restaurant-card-name">${r.name}</div>
          <div class="restaurant-card-cuisine">${r.cuisine_type}</div>
          <div class="restaurant-card-meta">
            <span class="meta-item"><span class="star">★</span> ${r.rating} (${r.review_count})</span>
            <span class="meta-item">🕐 ${r.delivery_time}</span>
            <span class="meta-item">💰 ₹${r.delivery_fee}</span>
          </div>
        </div>
      </div>
    `).join('');
  } catch (err) {
    grid.innerHTML = '<p style="text-align:center; color:var(--text-muted); grid-column:1/-1">Failed to load restaurants</p>';
  }
}

// ─── Restaurant Detail Page ─────────────────────────
async function renderRestaurantPage(app, id) {
  app.innerHTML = '<div class="loading-container" style="padding-top:120px"><div class="spinner"></div></div>';

  try {
    const data = await API.get(`/api/restaurants/${id}/menu`);
    const r = data.restaurant;
    const menu = data.menu;

    app.innerHTML = `
      <section class="restaurant-hero">
        <button class="back-btn" onclick="history.back()">← Back</button>
        <span class="restaurant-emoji-large">${r.image}</span>
        <h1 class="restaurant-detail-name">${r.name}</h1>
        <p class="restaurant-detail-desc">${r.description}</p>
        <div class="restaurant-detail-meta">
          <span class="detail-meta-chip"><span class="star">★</span> ${r.rating} (${r.review_count} reviews)</span>
          <span class="detail-meta-chip">🕐 ${r.delivery_time}</span>
          <span class="detail-meta-chip">💰 ₹${r.delivery_fee} delivery</span>
          <span class="detail-meta-chip">📋 Min. ₹${r.min_order}</span>
        </div>
      </section>

      <section class="menu-section" id="menu-section">
        ${Object.entries(menu).map(([category, items]) => `
          <div class="menu-category">
            <h2 class="menu-category-title">${category}</h2>
            ${items.map(item => `
              <div class="menu-item-card" id="menu-item-${item.id}">
                <div class="menu-item-emoji">${item.image}</div>
                <div class="menu-item-info">
                  <div class="menu-item-header">
                    <span class="menu-item-name">${item.name}</span>
                    <div class="menu-item-badges">
                      ${item.is_popular ? '<span class="badge badge-popular">Popular</span>' : ''}
                      ${item.is_vegetarian ? '<span class="badge badge-veg">Veg</span>' : ''}
                      ${item.spice_level >= 2 ? '<span class="badge badge-spicy">🌶️ Spicy</span>' : ''}
                    </div>
                  </div>
                  <p class="menu-item-desc">${item.description}</p>
                </div>
                <div class="menu-item-action">
                  <span class="menu-item-price">₹${item.price}</span>
                  <button class="btn-add" onclick="addToCart(${item.id}, '${item.name.replace(/'/g, "\\'")}')">+ Add</button>
                </div>
              </div>
            `).join('')}
          </div>
        `).join('')}
      </section>
    `;
  } catch (err) {
    app.innerHTML = `
      <div class="cart-empty" style="padding-top:120px">
        <div class="cart-empty-icon">😕</div>
        <h3>Restaurant not found</h3>
        <p>This restaurant may no longer be available.</p>
        <button class="btn btn-primary" onclick="navigateTo('/')">Browse Restaurants</button>
      </div>`;
  }
}

// ─── Cart Functions ─────────────────────────────────
let pendingCartItem = null;

async function addToCart(menuItemId, itemName) {
  if (!state.token) {
    showAuthModal();
    return;
  }

  try {
    const data = await API.post('/api/cart', { menu_item_id: menuItemId, quantity: 1 });
    state.cartCount = data.cart_count;
    updateCartBadge();
    showToast(`${itemName} added to cart`, 'success');
  } catch (err) {
    if (err.conflict) {
      pendingCartItem = menuItemId;
      document.getElementById('clear-cart-modal').style.display = 'flex';
      document.getElementById('clear-cart-confirm').onclick = async () => {
        await API.delete('/api/cart');
        hideClearCartModal();
        addToCart(pendingCartItem, itemName);
      };
    } else {
      showToast(err.error || 'Failed to add item', 'error');
    }
  }
}

function hideClearCartModal() {
  document.getElementById('clear-cart-modal').style.display = 'none';
  pendingCartItem = null;
}

// ─── Cart Page ──────────────────────────────────────
async function renderCartPage(app) {
  if (!state.token) {
    app.innerHTML = `
      <div class="cart-empty" style="padding-top:120px">
        <div class="cart-empty-icon">🔒</div>
        <h3>Sign in to view your cart</h3>
        <p>You need to be logged in to add items and place orders.</p>
        <button class="btn btn-primary" onclick="showAuthModal()">Sign In</button>
      </div>`;
    return;
  }

  app.innerHTML = '<div class="loading-container" style="padding-top:120px"><div class="spinner"></div></div>';

  try {
    const data = await API.get('/api/cart');
    const { items, summary } = data;

    if (items.length === 0) {
      app.innerHTML = `
        <div class="cart-container">
          <div class="cart-empty">
            <div class="cart-empty-icon">🛒</div>
            <h3>Your cart is empty</h3>
            <p>Add items from a restaurant to get started</p>
            <button class="btn btn-primary" onclick="navigateTo('/')">Browse Restaurants</button>
          </div>
        </div>`;
      return;
    }

    app.innerHTML = `
      <div class="cart-container">
        <div class="cart-header">
          <h1 class="cart-title">Your Cart</h1>
          <button class="btn btn-danger btn-sm" onclick="clearCart()">Clear Cart</button>
        </div>
        <div class="cart-layout">
          <div class="cart-items" id="cart-items-list">
            ${items.map(item => `
              <div class="cart-item" id="cart-item-${item.id}">
                <div class="cart-item-emoji">${item.image}</div>
                <div class="cart-item-info">
                  <div class="cart-item-name">${item.name}</div>
                  <div class="cart-item-restaurant">${item.restaurant_name}</div>
                </div>
                <div class="cart-item-controls">
                  <div class="qty-controls">
                    <button class="qty-btn" onclick="updateCartQty(${item.id}, ${item.quantity - 1})">−</button>
                    <span class="qty-value">${item.quantity}</span>
                    <button class="qty-btn" onclick="updateCartQty(${item.id}, ${item.quantity + 1})">+</button>
                  </div>
                  <span class="cart-item-price">₹${(item.price * item.quantity)}</span>
                  <button class="cart-item-remove" onclick="removeCartItem(${item.id})" title="Remove">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                  </button>
                </div>
              </div>
            `).join('')}
          </div>
          <div class="cart-summary">
            <h3>Order Summary</h3>
            <div class="summary-row">
              <span>Subtotal (${summary.item_count} items)</span>
              <span>₹${summary.subtotal.toFixed(2)}</span>
            </div>
            <div class="summary-row">
              <span>Delivery Fee</span>
              <span>₹${summary.delivery_fee.toFixed(2)}</span>
            </div>
            <div class="summary-row">
              <span>GST (5%)</span>
              <span>₹${summary.tax.toFixed(2)}</span>
            </div>
            <div class="summary-row total">
              <span>Total</span>
              <span class="summary-value">₹${summary.total.toFixed(2)}</span>
            </div>
            <div class="checkout-form" id="checkout-form">
              <label for="checkout-address">Delivery Address</label>
              <input type="text" id="checkout-address" placeholder="Enter delivery address" value="${state.user?.address || ''}">
              <label for="checkout-payment">Payment Method</label>
              <select id="checkout-payment">
                <option value="upi">📱 UPI (GPay / PhonePe / Paytm)</option>
                <option value="card">💳 Credit / Debit Card</option>
                <option value="cash">💵 Cash on Delivery</option>
              </select>
              <button class="btn btn-primary btn-full" id="place-order-btn" onclick="placeOrder()" style="margin-top:8px">
                🛍️ Place Order — ₹${summary.total.toFixed(2)}
              </button>
            </div>
          </div>
        </div>
      </div>`;
  } catch (err) {
    app.innerHTML = '<p style="text-align:center;padding-top:120px;color:var(--text-muted)">Failed to load cart</p>';
  }
}

async function updateCartQty(cartItemId, newQty) {
  try {
    if (newQty <= 0) {
      await API.delete(`/api/cart/${cartItemId}`);
    } else {
      await API.put(`/api/cart/${cartItemId}`, { quantity: newQty });
    }
    await updateCartBadge();
    await renderCartPage(document.getElementById('app'));
  } catch (err) {
    showToast('Failed to update cart', 'error');
  }
}

async function removeCartItem(cartItemId) {
  try {
    await API.delete(`/api/cart/${cartItemId}`);
    await updateCartBadge();
    await renderCartPage(document.getElementById('app'));
    showToast('Item removed', 'success');
  } catch (err) {
    showToast('Failed to remove item', 'error');
  }
}

async function clearCart() {
  try {
    await API.delete('/api/cart');
    state.cartCount = 0;
    updateCartBadge();
    await renderCartPage(document.getElementById('app'));
    showToast('Cart cleared', 'success');
  } catch (err) {
    showToast('Failed to clear cart', 'error');
  }
}

async function placeOrder() {
  const address = document.getElementById('checkout-address').value;
  const payment = document.getElementById('checkout-payment').value;
  const btn = document.getElementById('place-order-btn');

  if (!address.trim()) {
    showToast('Please enter a delivery address', 'error');
    document.getElementById('checkout-address').focus();
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Placing order...';

  try {
    const data = await API.post('/api/orders', {
      delivery_address: address,
      payment_method: payment
    });
    state.cartCount = 0;
    updateCartBadge();
    navigateTo(`/order-success/${data.order.id}`);
  } catch (err) {
    showToast(err.error || 'Failed to place order', 'error');
    btn.disabled = false;
    btn.textContent = '🛍️ Place Order';
  }
}

// ─── Order Success Page ─────────────────────────────
async function renderOrderSuccessPage(app, orderId) {
  try {
    const data = await API.get(`/api/orders/${orderId}`);
    const order = data.order;
    const items = data.items;

    app.innerHTML = `
      <div class="order-success">
        <span class="order-success-icon">🎉</span>
        <h2>Order Placed Successfully!</h2>
        <p>Your order #${order.id} has been confirmed and is being prepared.</p>
        <div class="order-details-card">
          <div class="order-detail-row">
            <span class="label">Restaurant</span>
            <span class="value">${order.restaurant_image} ${order.restaurant_name}</span>
          </div>
          <div class="order-detail-row">
            <span class="label">Items</span>
            <span class="value">${items.map(i => `${i.quantity}x ${i.name}`).join(', ')}</span>
          </div>
          <div class="order-detail-row">
            <span class="label">Delivery To</span>
            <span class="value">${order.delivery_address}</span>
          </div>
          <div class="order-detail-row">
            <span class="label">Payment</span>
            <span class="value">${order.payment_method === 'card' ? '💳 Card' : order.payment_method === 'cash' ? '💵 Cash' : '📱 UPI'}</span>
          </div>
          <div class="order-detail-row">
            <span class="label">Est. Delivery</span>
            <span class="value">${order.estimated_delivery}</span>
          </div>
          <div class="order-detail-row highlight">
            <span class="label">Total</span>
            <span class="value">₹${order.total_amount.toFixed(2)}</span>
          </div>
        </div>
        <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap">
          <button class="btn btn-primary" onclick="navigateTo('/orders')">📦 View Orders</button>
          <button class="btn btn-ghost" onclick="navigateTo('/')">🏠 Back to Home</button>
        </div>
      </div>`;
  } catch (err) {
    app.innerHTML = `
      <div class="cart-empty" style="padding-top:120px">
        <div class="cart-empty-icon">😕</div>
        <h3>Order not found</h3>
        <button class="btn btn-primary" onclick="navigateTo('/')">Go Home</button>
      </div>`;
  }
}

// ─── Orders Page ────────────────────────────────────
async function renderOrdersPage(app) {
  if (!state.token) {
    app.innerHTML = `
      <div class="cart-empty" style="padding-top:120px">
        <div class="cart-empty-icon">🔒</div>
        <h3>Sign in to view orders</h3>
        <p>You need to be logged in to see your order history.</p>
        <button class="btn btn-primary" onclick="showAuthModal()">Sign In</button>
      </div>`;
    return;
  }

  app.innerHTML = '<div class="loading-container" style="padding-top:120px"><div class="spinner"></div></div>';

  try {
    const data = await API.get('/api/orders');

    if (data.orders.length === 0) {
      app.innerHTML = `
        <div class="orders-container">
          <div class="cart-empty">
            <div class="cart-empty-icon">📦</div>
            <h3>No orders yet</h3>
            <p>Your order history will appear here</p>
            <button class="btn btn-primary" onclick="navigateTo('/')">Order Now</button>
          </div>
        </div>`;
      return;
    }

    app.innerHTML = `
      <div class="orders-container">
        <h1 class="orders-title">My Orders</h1>
        ${data.orders.map(order => {
          const date = new Date(order.created_at).toLocaleDateString('en-IN', {
            month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'
          });
          const statusClass = order.status === 'confirmed' ? 'status-confirmed' : 
                             order.status === 'preparing' ? 'status-preparing' : 'status-delivered';
          return `
            <div class="order-card" onclick="navigateTo('/orders/${order.id}')">
              <div class="order-card-header">
                <div class="order-restaurant">
                  <span class="order-restaurant-emoji">${order.restaurant_image}</span>
                  <div>
                    <div class="order-restaurant-name">${order.restaurant_name}</div>
                    <div class="order-restaurant-date">${date}</div>
                  </div>
                </div>
                <span class="order-status ${statusClass}">${order.status}</span>
              </div>
              <div class="order-card-footer">
                <span class="order-items-preview">Order #${order.id}</span>
                <span class="order-total">₹${order.total_amount.toFixed(2)}</span>
              </div>
            </div>`;
        }).join('')}
      </div>`;
  } catch (err) {
    app.innerHTML = '<p style="text-align:center;padding-top:120px;color:var(--text-muted)">Failed to load orders</p>';
  }
}

// ─── Order Detail Page ──────────────────────────────
async function renderOrderDetailPage(app, orderId) {
  if (!state.token) {
    app.innerHTML = `
      <div class="cart-empty" style="padding-top:120px">
        <div class="cart-empty-icon">🔒</div>
        <h3>Sign in to view order details</h3>
        <button class="btn btn-primary" onclick="showAuthModal()">Sign In</button>
      </div>`;
    return;
  }

  app.innerHTML = '<div class="loading-container" style="padding-top:120px"><div class="spinner"></div></div>';

  try {
    const data = await API.get(`/api/orders/${orderId}`);
    const order = data.order;
    const items = data.items;
    const date = new Date(order.created_at).toLocaleDateString('en-IN', {
      weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    const statusClass = order.status === 'confirmed' ? 'status-confirmed' : 
                        order.status === 'preparing' ? 'status-preparing' : 'status-delivered';
    const subtotal = items.reduce((sum, i) => sum + (i.price * i.quantity), 0);

    app.innerHTML = `
      <div class="orders-container">
        <button class="btn btn-ghost btn-sm" onclick="navigateTo('/orders')" style="margin-bottom:24px">← Back to Orders</button>
        <div style="display:flex;align-items:center;gap:16px;margin-bottom:32px">
          <span style="font-size:48px">${order.restaurant_image}</span>
          <div>
            <h1 style="font-size:24px;font-weight:700">Order #${order.id}</h1>
            <p style="color:var(--text-muted);font-size:14px">${order.restaurant_name} · ${date}</p>
          </div>
          <span class="order-status ${statusClass}" style="margin-left:auto">${order.status}</span>
        </div>

        <div class="order-details-card" style="margin-bottom:24px">
          <h3 style="margin-bottom:16px;font-size:16px;font-weight:600">Order Items</h3>
          ${items.map(item => `
            <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border-color)">
              <span style="color:var(--text-secondary)">${item.quantity}x ${item.name}</span>
              <span style="font-weight:600">₹${(item.price * item.quantity).toFixed(2)}</span>
            </div>
          `).join('')}
          <div style="margin-top:16px">
            <div class="summary-row"><span>Subtotal</span><span>₹${subtotal.toFixed(2)}</span></div>
            <div class="summary-row"><span>Delivery Fee</span><span>₹${order.delivery_fee.toFixed(2)}</span></div>
            <div class="summary-row"><span>GST (5%)</span><span>₹${order.tax.toFixed(2)}</span></div>
            <div class="summary-row total"><span>Total</span><span class="summary-value">₹${order.total_amount.toFixed(2)}</span></div>
          </div>
        </div>

        <div class="order-details-card">
          <div class="order-detail-row">
            <span class="label">Delivery Address</span>
            <span class="value">${order.delivery_address}</span>
          </div>
          <div class="order-detail-row">
            <span class="label">Payment Method</span>
            <span class="value">${order.payment_method === 'card' ? '💳 Card' : order.payment_method === 'cash' ? '💵 Cash' : '📱 UPI'}</span>
          </div>
          <div class="order-detail-row">
            <span class="label">Estimated Delivery</span>
            <span class="value">${order.estimated_delivery || 'N/A'}</span>
          </div>
        </div>
      </div>`;
  } catch (err) {
    app.innerHTML = `
      <div class="cart-empty" style="padding-top:120px">
        <div class="cart-empty-icon">😕</div>
        <h3>Order not found</h3>
        <button class="btn btn-primary" onclick="navigateTo('/orders')">View Orders</button>
      </div>`;
  }
}
