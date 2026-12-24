const API = '/api';

let token = localStorage.getItem('fb_token');
let user = JSON.parse(localStorage.getItem('fb_user') || 'null');
let allListings = [];
let activeStatus = '';
let activeCategory = '';
let activeSort = 'newest';
let viewMode = localStorage.getItem('fb_view') || 'grid';

const navActions = document.getElementById('nav-actions');
const heroActions = document.getElementById('hero-actions');
const listingsContainer = document.getElementById('listings-container');
const feedSummary = document.getElementById('feed-summary');
const searchInput = document.getElementById('search-input');
const categoryFilter = document.getElementById('category-filter');
const sortSelect = document.getElementById('sort-select');
const toastEl = document.getElementById('toast');
const backdrop = document.getElementById('drawer-backdrop');
const authDrawer = document.getElementById('auth-drawer');
const postDrawer = document.getElementById('post-drawer');
const themeToggle = document.getElementById('theme-toggle');
const themeLabel = document.getElementById('theme-label');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function initTheme() {
  const saved = localStorage.getItem('fb_theme');
  const preferred = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  applyTheme(saved || preferred);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('fb_theme', theme);
  themeLabel.textContent = theme === 'dark' ? 'Light' : 'Dark';
}

themeToggle.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');
});

let toastTimer;
function showToast(message, isError = false) {
  clearTimeout(toastTimer);
  toastEl.textContent = message;
  toastEl.className = isError ? 'toast error' : 'toast';
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 3400);
}

function openDrawer(drawer) {
  closeDrawers();
  backdrop.classList.remove('hidden');
  drawer.classList.remove('hidden');
  if (drawer === postDrawer) {
    setDefaultExpiry();
  }
}

function closeDrawers() {
  backdrop.classList.add('hidden');
  authDrawer.classList.add('hidden');
  postDrawer.classList.add('hidden');
}

function setDefaultExpiry() {
  const input = document.getElementById('food-expires');
  if (input.value) return;
  const dt = new Date(Date.now() + 3 * 60 * 60 * 1000);
  dt.setMinutes(dt.getMinutes() - dt.getTimezoneOffset());
  input.value = dt.toISOString().slice(0, 16);
}

backdrop.addEventListener('click', closeDrawers);
document.querySelectorAll('[data-close-drawer]').forEach(btn => {
  btn.addEventListener('click', closeDrawers);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeDrawers();
});

function switchAuthTab(mode) {
  const isLogin = mode === 'login';
  document.getElementById('tab-login').classList.toggle('active', isLogin);
  document.getElementById('tab-register').classList.toggle('active', !isLogin);
  document.getElementById('login-form').classList.toggle('hidden', !isLogin);
  document.getElementById('register-form').classList.toggle('hidden', isLogin);
  document.getElementById('auth-drawer-title').textContent = isLogin ? 'Sign In' : 'Register Organization';
}

document.getElementById('tab-login').addEventListener('click', () => switchAuthTab('login'));
document.getElementById('tab-register').addEventListener('click', () => switchAuthTab('register'));

function renderChrome() {
  if (user) {
    navActions.innerHTML = `
      <div class="user-badge">
        <span>${escapeHtml(user.organization)}</span>
        <span class="role-chip">${escapeHtml(user.role)}</span>
      </div>
      ${user.role === 'donor' ? '<button type="button" class="btn-primary" id="nav-post-btn">Log Batch</button>' : ''}
      <button type="button" class="btn-outline" id="logout-btn">Sign Out</button>
    `;
    document.getElementById('logout-btn').addEventListener('click', logout);
    const navPost = document.getElementById('nav-post-btn');
    if (navPost) navPost.addEventListener('click', () => openDrawer(postDrawer));

    heroActions.innerHTML = user.role === 'donor'
      ? `<button type="button" class="btn-primary" id="hero-post-btn">Log Surplus Batch</button>`
      : `<button type="button" class="btn-secondary" id="hero-browse-btn">View Available Pickups</button>`;

    const heroPost = document.getElementById('hero-post-btn');
    if (heroPost) heroPost.addEventListener('click', () => openDrawer(postDrawer));
    const heroBrowse = document.getElementById('hero-browse-btn');
    if (heroBrowse) {
      heroBrowse.addEventListener('click', () => {
        setStatusFilter('available');
        document.querySelector('.dispatch-section').scrollIntoView({ behavior: 'smooth' });
      });
    }
  } else {
    navActions.innerHTML = `<button type="button" class="btn-primary" id="open-auth-btn">Partner Sign In</button>`;
    document.getElementById('open-auth-btn').addEventListener('click', () => {
      switchAuthTab('login');
      openDrawer(authDrawer);
    });

    heroActions.innerHTML = `
      <button type="button" class="btn-primary" id="hero-register-btn">Register Kitchen or NGO</button>
      <button type="button" class="btn-secondary" id="hero-signin-btn">Partner Sign In</button>
    `;
    document.getElementById('hero-register-btn').addEventListener('click', () => {
      switchAuthTab('register');
      openDrawer(authDrawer);
    });
    document.getElementById('hero-signin-btn').addEventListener('click', () => {
      switchAuthTab('login');
      openDrawer(authDrawer);
    });
  }
}

function logout() {
  localStorage.removeItem('fb_token');
  localStorage.removeItem('fb_user');
  token = null;
  user = null;
  renderChrome();
  renderListings();
  showToast('Signed out of partner portal.');
}

function formatTimeLeft(dateStr, status) {
  if (status === 'completed') return { text: 'Handover complete', cls: 'expired' };
  const diffMs = new Date(dateStr).getTime() - Date.now();
  if (diffMs <= 0) return { text: 'Window elapsed', cls: 'expired' };
  const totalMins = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  const text = hours > 0 ? `${hours}h ${mins}m remaining` : `${mins}m remaining`;
  return { text, cls: totalMins <= 90 ? 'urgent' : '' };
}

function formatDateTime(dateStr) {
  return new Date(dateStr).toLocaleString([], {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}

function renderSkeletons() {
  listingsContainer.className = 'listings-grid';
  listingsContainer.innerHTML = `
    <div class="skeleton-card"></div>
    <div class="skeleton-card"></div>
    <div class="skeleton-card"></div>
  `;
}

async function loadStats() {
  try {
    const res = await fetch(`${API}/listings/stats`);
    const data = await res.json();
    document.getElementById('stat-meals').textContent = data.mealsRescued;
    document.getElementById('stat-active').textContent = data.activeListings;
    document.getElementById('stat-ngos').textContent = data.partnerNgos;
  } catch {
    showToast('Unable to load network metrics.', true);
  }
}

async function loadListings() {
  try {
    const res = await fetch(`${API}/listings`);
    allListings = await res.json();
    updateCounts();
    renderListings();
  } catch {
    showToast('Unable to sync dispatch board.', true);
  }
}

function updateCounts() {
  const counts = { all: allListings.length, available: 0, claimed: 0, completed: 0 };
  let readyServings = 0;
  allListings.forEach(item => {
    if (counts[item.status] !== undefined) counts[item.status]++;
    if (item.status === 'available') readyServings += Number(item.servings || 0);
  });
  document.getElementById('cnt-all').textContent = counts.all;
  document.getElementById('cnt-available').textContent = counts.available;
  document.getElementById('cnt-claimed').textContent = counts.claimed;
  document.getElementById('cnt-completed').textContent = counts.completed;
  document.getElementById('stat-ready').textContent = readyServings;
}

function getFilteredListings() {
  const query = searchInput.value.trim().toLowerCase();
  const filtered = allListings.filter(item => {
    if (activeStatus && item.status !== activeStatus) return false;
    if (activeCategory && item.category !== activeCategory) return false;
    if (!query) return true;
    return (
      item.food_title.toLowerCase().includes(query) ||
      item.donor_org.toLowerCase().includes(query) ||
      item.pickup_address.toLowerCase().includes(query)
    );
  });

  if (activeSort === 'expiring') {
    filtered.sort((a, b) => new Date(a.expires_at) - new Date(b.expires_at));
  } else if (activeSort === 'servings') {
    filtered.sort((a, b) => Number(b.servings) - Number(a.servings));
  } else {
    filtered.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
  return filtered;
}

function getActionButton(item, fullWidth = true) {
  const cls = fullWidth ? ' btn-full' : '';
  if (user && user.role === 'ngo' && item.status === 'available') {
    return `<button type="button" class="btn-primary${cls}" data-claim="${item.id}">Claim Pickup</button>`;
  }
  if (user && item.status === 'claimed') {
    return `<button type="button" class="btn-outline${cls}" data-complete="${item.id}">Confirm Handover</button>`;
  }
  return '';
}

function renderListings() {
  const items = getFilteredListings();
  feedSummary.textContent = `Showing ${items.length} of ${allListings.length} logged batches`;

  if (!items.length) {
    listingsContainer.className = 'listings-grid';
    listingsContainer.innerHTML = `
      <div class="empty-state">
        <h3>No batches match this filter</h3>
        <p>Adjust your search terms or switch status tabs to view other dispatches.</p>
      </div>
    `;
    return;
  }

  if (viewMode === 'table') {
    listingsContainer.className = '';
    listingsContainer.innerHTML = `
      <div class="table-wrap">
        <table class="dispatch-table">
          <thead>
            <tr>
              <th>Batch</th>
              <th>Category</th>
              <th>Servings</th>
              <th>Pickup Location</th>
              <th>Window</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${items.map(item => {
              const timer = formatTimeLeft(item.expires_at, item.status);
              const action = getActionButton(item, false);
              return `
                <tr>
                  <td>
                    <div class="table-title">${escapeHtml(item.food_title)}</div>
                    <div class="table-sub">${escapeHtml(item.donor_org)} · ${escapeHtml(item.donor_phone)}</div>
                  </td>
                  <td>
                    <span class="cat-label">
                      <span class="cat-dot ${item.category.toLowerCase()}"></span>
                      ${escapeHtml(item.category)}
                    </span>
                  </td>
                  <td class="mono">${item.servings}</td>
                  <td>${escapeHtml(item.pickup_address)}</td>
                  <td class="mono"><span class="countdown ${timer.cls}">${timer.text}</span></td>
                  <td><span class="badge ${item.status}">${escapeHtml(item.status)}</span></td>
                  <td>${action || '<span class="table-sub">—</span>'}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  } else {
    listingsContainer.className = 'listings-grid';
    listingsContainer.innerHTML = items.map(item => {
      const timer = formatTimeLeft(item.expires_at, item.status);
      const action = getActionButton(item, true);
      return `
        <article class="card">
          <div class="card-main">
            <div class="card-meta-top">
              <span class="cat-label">
                <span class="cat-dot ${item.category.toLowerCase()}"></span>
                ${escapeHtml(item.category)}
              </span>
              <span class="badge ${item.status}">${escapeHtml(item.status)}</span>
            </div>
            <h3 class="card-title">${escapeHtml(item.food_title)}</h3>
            <div class="card-highlight">
              <span class="servings-text">${item.servings} servings</span>
              <span class="countdown ${timer.cls}">${timer.text}</span>
            </div>
            <div class="detail-list">
              <div class="detail-row">
                <span class="detail-key">Donor</span>
                <span class="detail-val">${escapeHtml(item.donor_org)}</span>
              </div>
              <div class="detail-row">
                <span class="detail-key">Contact</span>
                <span class="detail-val mono">${escapeHtml(item.donor_phone)}</span>
              </div>
              <div class="detail-row">
                <span class="detail-key">Pickup</span>
                <span class="detail-val">${escapeHtml(item.pickup_address)}</span>
              </div>
              <div class="detail-row">
                <span class="detail-key">Best Before</span>
                <span class="detail-val mono">${formatDateTime(item.expires_at)}</span>
              </div>
              ${item.ngo_org ? `
              <div class="detail-row">
                <span class="detail-key">Assigned NGO</span>
                <span class="detail-val">${escapeHtml(item.ngo_org)}</span>
              </div>` : ''}
            </div>
          </div>
          ${action ? `<div class="card-foot">${action}</div>` : ''}
        </article>
      `;
    }).join('');
  }

  listingsContainer.querySelectorAll('[data-claim]').forEach(btn => {
    btn.addEventListener('click', () => claimListing(btn.dataset.claim));
  });
  listingsContainer.querySelectorAll('[data-complete]').forEach(btn => {
    btn.addEventListener('click', () => completeListing(btn.dataset.complete));
  });
}

async function claimListing(id) {
  const res = await fetch(`${API}/listings/${id}/claim`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` }
  });
  if (res.ok) {
    showToast('Pickup locked for your organization.');
    await Promise.all([loadListings(), loadStats()]);
  } else {
    const data = await res.json();
    showToast(data.error || 'Could not claim batch.', true);
  }
}

async function completeListing(id) {
  const res = await fetch(`${API}/listings/${id}/complete`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` }
  });
  if (res.ok) {
    showToast('Handover confirmed. Impact ledger updated.');
    await Promise.all([loadListings(), loadStats()]);
  } else {
    const data = await res.json();
    showToast(data.error || 'Could not update batch.', true);
  }
}

function setStatusFilter(status) {
  activeStatus = status;
  document.querySelectorAll('.status-tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.status === status);
  });
  renderListings();
}

document.querySelectorAll('.status-tab').forEach(tab => {
  tab.addEventListener('click', () => setStatusFilter(tab.dataset.status));
});

document.querySelectorAll('.view-btn').forEach(btn => {
  btn.classList.toggle('active', btn.dataset.view === viewMode);
  btn.addEventListener('click', () => {
    viewMode = btn.dataset.view;
    localStorage.setItem('fb_view', viewMode);
    document.querySelectorAll('.view-btn').forEach(b => b.classList.toggle('active', b === btn));
    renderListings();
  });
});

searchInput.addEventListener('input', renderListings);
categoryFilter.addEventListener('change', e => {
  activeCategory = e.target.value;
  renderListings();
});
sortSelect.addEventListener('change', e => {
  activeSort = e.target.value;
  renderListings();
});

document.getElementById('login-form').addEventListener('submit', async e => {
  e.preventDefault();
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: document.getElementById('login-email').value,
      password: document.getElementById('login-password').value
    })
  });
  const data = await res.json();
  if (!res.ok) {
    showToast(data.error || 'Sign in failed.', true);
    return;
  }
  token = data.token;
  user = data.user;
  localStorage.setItem('fb_token', token);
  localStorage.setItem('fb_user', JSON.stringify(user));
  e.target.reset();
  closeDrawers();
  renderChrome();
  renderListings();
  showToast(`Signed in as ${user.organization}.`);
});

document.getElementById('register-form').addEventListener('submit', async e => {
  e.preventDefault();
  const res = await fetch(`${API}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: document.getElementById('reg-name').value,
      email: document.getElementById('reg-email').value,
      password: document.getElementById('reg-password').value,
      role: document.getElementById('reg-role').value,
      organization: document.getElementById('reg-org').value,
      phone: document.getElementById('reg-phone').value,
      address: document.getElementById('reg-address').value
    })
  });
  const data = await res.json();
  if (!res.ok) {
    showToast(data.error || 'Registration failed.', true);
    return;
  }
  token = data.token;
  user = data.user;
  localStorage.setItem('fb_token', token);
  localStorage.setItem('fb_user', JSON.stringify(user));
  e.target.reset();
  closeDrawers();
  renderChrome();
  await Promise.all([loadListings(), loadStats()]);
  showToast('Partner account registered.');
});

document.getElementById('listing-form').addEventListener('submit', async e => {
  e.preventDefault();
  const res = await fetch(`${API}/listings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      foodTitle: document.getElementById('food-title').value,
      category: document.getElementById('food-category').value,
      servings: Number(document.getElementById('food-servings').value),
      pickupAddress: document.getElementById('food-address').value,
      expiresAt: document.getElementById('food-expires').value.replace('T', ' ') + ':00'
    })
  });
  const data = await res.json();
  if (!res.ok) {
    showToast(data.error || 'Failed to publish batch.', true);
    return;
  }
  e.target.reset();
  closeDrawers();
  showToast('Surplus batch published to live board.');
  await Promise.all([loadListings(), loadStats()]);
});

initTheme();
renderChrome();
renderSkeletons();
loadStats();
loadListings();
setInterval(renderListings, 60000);