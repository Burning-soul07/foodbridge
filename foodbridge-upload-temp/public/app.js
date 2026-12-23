const API = '/api';
let token = localStorage.getItem('fb_token');
let user = JSON.parse(localStorage.getItem('fb_user') || 'null');
let activeStatus = '';
let allListings = [];

const navActions = document.getElementById('nav-actions');
const authSection = document.getElementById('auth-section');
const donorSection = document.getElementById('donor-section');
const listingsGrid = document.getElementById('listings-grid');
const feedCount = document.getElementById('feed-count');
const searchInput = document.getElementById('search-input');
const toastEl = document.getElementById('toast');

let toastTimer;
function showToast(message, isError = false) {
  clearTimeout(toastTimer);
  toastEl.textContent = message;
  toastEl.className = isError ? 'toast error' : 'toast';
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 3200);
}

function renderNav() {
  if (user) {
    navActions.innerHTML = `
      <div class="user-pill">
        <span>${user.organization}</span>
        <span class="role-tag">${user.role}</span>
      </div>
      <button class="btn-outline" id="logout-btn">Sign Out</button>
    `;
    document.getElementById('logout-btn').addEventListener('click', logout);
    authSection.classList.add('hidden');
    donorSection.classList.toggle('hidden', user.role !== 'donor');
  } else {
    navActions.innerHTML = `<button class="btn-primary" id="open-auth-btn">Sign In / Register</button>`;
    document.getElementById('open-auth-btn').addEventListener('click', () => {
      authSection.classList.toggle('hidden');
    });
    donorSection.classList.add('hidden');
  }
}

function logout() {
  localStorage.removeItem('fb_token');
  localStorage.removeItem('fb_user');
  token = null;
  user = null;
  renderNav();
  renderListings();
  showToast('Signed out.');
}

async function loadStats() {
  const res = await fetch(`${API}/listings/stats`);
  const data = await res.json();
  document.getElementById('stat-meals').textContent = data.mealsRescued;
  document.getElementById('stat-active').textContent = data.activeListings;
  document.getElementById('stat-ngos').textContent = data.partnerNgos;
}

async function loadListings() {
  const url = activeStatus ? `${API}/listings?status=${activeStatus}` : `${API}/listings`;
  const res = await fetch(url);
  allListings = await res.json();
  renderListings();
}

function renderListings() {
  const q = searchInput.value.trim().toLowerCase();
  const filtered = allListings.filter(item => {
    if (!q) return true;
    return (
      item.food_title.toLowerCase().includes(q) ||
      item.donor_org.toLowerCase().includes(q) ||
      item.pickup_address.toLowerCase().includes(q)
    );
  });

  feedCount.textContent = `${filtered.length} ${filtered.length === 1 ? 'listing' : 'listings'} shown`;

  if (!filtered.length) {
    listingsGrid.innerHTML = `<div class="empty-state">No food listings match your current filter.</div>`;
    return;
  }

  listingsGrid.innerHTML = filtered.map(item => {
    const expires = new Date(item.expires_at).toLocaleString([], {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    const catClass = item.category.toLowerCase();

    let footerHtml = '';
    if (user && user.role === 'ngo' && item.status === 'available') {
      footerHtml = `<div class="card-footer"><button class="btn-primary" onclick="claimListing(${item.id})">Claim Pickup</button></div>`;
    } else if (user && item.status === 'claimed') {
      footerHtml = `<div class="card-footer"><button class="btn-outline" onclick="completeListing(${item.id})">Mark Pickup Completed</button></div>`;
    }

    return `
      <article class="card">
        <div class="card-body">
          <div class="card-top">
            <span class="category-tag">
              <span class="cat-dot ${catClass}"></span>
              ${item.category}
            </span>
            <span class="badge ${item.status}">${item.status}</span>
          </div>
          <h3 class="card-title">${item.food_title}</h3>
          <div class="servings-line">${item.servings} servings available</div>
          <div class="meta-list">
            <div class="meta-row">
              <span class="meta-key">Donor</span>
              <span class="meta-val">${item.donor_org}</span>
            </div>
            <div class="meta-row">
              <span class="meta-key">Contact</span>
              <span class="meta-val">${item.donor_phone}</span>
            </div>
            <div class="meta-row">
              <span class="meta-key">Pickup</span>
              <span class="meta-val">${item.pickup_address}</span>
            </div>
            <div class="meta-row">
              <span class="meta-key">Best before</span>
              <span class="meta-val">${expires}</span>
            </div>
            ${item.ngo_org ? `
            <div class="meta-row">
              <span class="meta-key">Claimed by</span>
              <span class="meta-val">${item.ngo_org}</span>
            </div>` : ''}
          </div>
        </div>
        ${footerHtml}
      </article>
    `;
  }).join('');
}

async function claimListing(id) {
  const res = await fetch(`${API}/listings/${id}/claim`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` }
  });
  if (res.ok) {
    showToast('Pickup claimed successfully.');
    loadListings();
    loadStats();
  } else {
    const data = await res.json();
    showToast(data.error || 'Could not claim listing', true);
  }
}

async function completeListing(id) {
  const res = await fetch(`${API}/listings/${id}/complete`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` }
  });
  if (res.ok) {
    showToast('Pickup marked as completed.');
    loadListings();
    loadStats();
  }
}

document.getElementById('close-auth-btn').addEventListener('click', () => {
  authSection.classList.add('hidden');
});

document.getElementById('tab-login').addEventListener('click', () => {
  document.getElementById('tab-login').classList.add('active');
  document.getElementById('tab-register').classList.remove('active');
  document.getElementById('login-form').classList.remove('hidden');
  document.getElementById('register-form').classList.add('hidden');
});

document.getElementById('tab-register').addEventListener('click', () => {
  document.getElementById('tab-register').classList.add('active');
  document.getElementById('tab-login').classList.remove('active');
  document.getElementById('register-form').classList.remove('hidden');
  document.getElementById('login-form').classList.add('hidden');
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
    showToast(data.error, true);
    return;
  }
  token = data.token;
  user = data.user;
  localStorage.setItem('fb_token', token);
  localStorage.setItem('fb_user', JSON.stringify(user));
  e.target.reset();
  renderNav();
  renderListings();
  showToast(`Welcome back, ${user.name}.`);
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
    showToast(data.error, true);
    return;
  }
  token = data.token;
  user = data.user;
  localStorage.setItem('fb_token', token);
  localStorage.setItem('fb_user', JSON.stringify(user));
  e.target.reset();
  renderNav();
  renderListings();
  loadStats();
  showToast('Account created.');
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
    showToast(data.error, true);
    return;
  }
  e.target.reset();
  showToast('Surplus food listing published.');
  loadListings();
  loadStats();
});

document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    activeStatus = btn.dataset.status;
    loadListings();
  });
});

searchInput.addEventListener('input', renderListings);

renderNav();
loadStats();
loadListings();