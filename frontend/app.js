/* Veloce Fleet — Vanilla JS SPA Frontend
 * Auth tokens are kept strictly in JS memory (never localStorage/sessionStorage).
 * All user-entered strings are escaped via esc() before rendering HTML.
 */

const state = {
  token: null,
  user: null,
  vehicles: [],
  filters: {
    type: '',
    category: '',
    comfortLevel: '',
    fuel: '',
    brand: '',
    minSeats: '',
    minPrice: '',
    maxPrice: '',
    sort: ''
  },
  adminTab: 'overview',
  editingVehicleId: null
};

const PLACEHOLDER_SVG =
  'data:image/svg+xml;charset=UTF-8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480">` +
      `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
      `<stop offset="0%" stop-color="#181c28"/><stop offset="100%" stop-color="#0d1017"/>` +
      `</linearGradient></defs>` +
      `<rect width="640" height="480" fill="url(#g)"/>` +
      `<g fill="none" stroke="#394154" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">` +
      `<path d="M130 285h380l-34-82c-8-19-26-31-47-31H220c-22 0-41 13-48 33l-42 80z"/>` +
      `<circle cx="215" cy="300" r="34" fill="#0d1017"/>` +
      `<circle cx="430" cy="300" r="34" fill="#0d1017"/>` +
      `<path d="M195 210h245" stroke="#2c3345" stroke-width="4"/>` +
      `</g>` +
      `<text x="320" y="382" text-anchor="middle" fill="#6f7887" font-family="sans-serif" font-size="22">No image uploaded</text>` +
      `</svg>`
  );

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeImageUrl(raw) {
  if (!raw || typeof raw !== 'string') return PLACEHOLDER_SVG;
  if (raw.startsWith('/uploads/vehicles/')) return raw;
  return PLACEHOLDER_SVG;
}

function formatINR(num) {
  return `₹${Number(num || 0).toLocaleString('en-IN')}`;
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toISOString().slice(0, 10);
}

function todayInputDate() {
  return new Date().toISOString().slice(0, 10);
}

function addDaysInputDate(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function showToast(message, type = 'info') {
  const stack = document.getElementById('toast-stack');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 4000);
}

function openModal(title, contentBuilder) {
  const backdrop = document.getElementById('modal-backdrop');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');
  titleEl.textContent = title;
  bodyEl.innerHTML = '';
  contentBuilder(bodyEl);
  backdrop.hidden = false;
}

function closeModal() {
  const backdrop = document.getElementById('modal-backdrop');
  const bodyEl = document.getElementById('modal-body');
  backdrop.hidden = true;
  // Clean up any object URLs inside modal
  bodyEl.querySelectorAll('img[data-blob], iframe[data-blob]').forEach((el) => {
    URL.revokeObjectURL(el.src);
  });
  bodyEl.innerHTML = '';
}

async function apiFetch(url, options = {}) {
  const headers = new Headers(options.headers || {});
  if (state.token) {
    headers.set('Authorization', `Bearer ${state.token}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(url, { ...options, headers });
  const contentType = response.headers.get('content-type') || '';

  if (!response.ok) {
    let errMsg = `Request failed (${response.status})`;
    if (contentType.includes('application/json')) {
      const data = await response.json().catch(() => ({}));
      if (data.message) errMsg = data.message;
    } else if (url.startsWith('/api/')) {
      errMsg = 'Backend API is not connected in this preview. Set MONGO_URI and JWT_SECRET in .env and run npm start to connect MongoDB Atlas.';
    }
    const err = new Error(errMsg);
    err.status = response.status;
    throw err;
  }

  if (contentType.includes('application/json')) {
    return response.json();
  }
  if (url.startsWith('/api/') && contentType.includes('text/html')) {
    throw new Error('Backend API is not connected in this preview. Set MONGO_URI and JWT_SECRET in .env and run npm start to connect MongoDB Atlas.');
  }
  return response;
}

function uploadWithProgress(url, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    if (state.token) {
      xhr.setRequestHeader('Authorization', `Bearer ${state.token}`);
    }
    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    });
    xhr.addEventListener('load', () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText || '{}'); } catch { /* ignore */ }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
      } else {
        reject(new Error(data.message || `Upload failed (${xhr.status})`));
      }
    });
    xhr.addEventListener('error', () => reject(new Error('Network error during upload')));
    xhr.send(formData);
  });
}

async function downloadProtectedFile(url, fallbackName) {
  try {
    const res = await apiFetch(url);
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    const disposition = res.headers.get('content-disposition') || '';
    const match = disposition.match(/filename="?([^"]+)"?/i);
    a.download = match ? match[1] : fallbackName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
    showToast('Download started.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function previewProtectedFile(url, title) {
  try {
    const res = await apiFetch(url);
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    openModal(title, (body) => {
      if (blob.type === 'application/pdf') {
        const iframe = document.createElement('iframe');
        iframe.src = objUrl;
        iframe.dataset.blob = '1';
        iframe.title = title;
        body.appendChild(iframe);
      } else {
        const img = document.createElement('img');
        img.src = objUrl;
        img.dataset.blob = '1';
        img.alt = title;
        body.appendChild(img);
      }
    });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function updateNav() {
  const navMy = document.getElementById('nav-my-rentals');
  const navAdmin = document.getElementById('nav-admin');
  const authBtn = document.getElementById('nav-auth-btn');
  const logoutBtn = document.getElementById('nav-logout-btn');

  const isLoggedIn = Boolean(state.user && state.token);
  const isCustomer = isLoggedIn && state.user.role === 'customer';
  const isAdmin = isLoggedIn && state.user.role === 'admin';

  navMy.hidden = !isCustomer;
  navAdmin.hidden = isCustomer;
  document.getElementById('footer-admin').hidden = isCustomer;

  const profile = document.getElementById('nav-profile');
  profile.hidden = !isLoggedIn;
  if (isLoggedIn) {
    profile.textContent = state.user.name;
    profile.setAttribute('href', isAdmin ? '#/admin' : '#/my-rentals');
  }
  navAdmin.setAttribute('href', isAdmin ? '#/admin' : '#/admin-auth');
  authBtn.hidden = isLoggedIn;
  logoutBtn.hidden = !isLoggedIn;

  const hash = location.hash || '#/';
  document.querySelectorAll('.nav-links a').forEach((a) => {
    const target = a.getAttribute('href');
    let active = false;
    if (target === '#/') {
      active = hash === '#/' || hash === '';
    } else if (a.id === 'nav-admin') {
      active = hash.startsWith('#/admin');
    } else {
      active = hash.startsWith(target);
    }
    a.classList.toggle('active', active);
  });
}

function observeReveals() {
  const nodes = document.querySelectorAll('.reveal');
  if (!nodes.length) return;
  if (!('IntersectionObserver' in window)) {
    nodes.forEach((n) => n.classList.add('visible'));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('visible');
          io.unobserve(e.target);
        }
      });
    },
    { threshold: 0.12 }
  );
  nodes.forEach((n) => io.observe(n));
}

function bindImageFallbacks(container) {
  container.querySelectorAll('img[data-fallback]').forEach((img) => {
    img.addEventListener('error', () => {
      if (img.src !== PLACEHOLDER_SVG) img.src = PLACEHOLDER_SVG;
    });
  });
}

/* ---------- Views ---------- */

function renderLanding(main) {
  main.innerHTML = `
    <section class="hero">
      <div>
        <div class="hero-kicker">Curated urban and touring fleet</div>
        <h1 class="hero-title">Book verified vehicles with transparent daily pricing</h1>
        <p class="hero-copy">
          Browse hatchbacks, sedans, SUVs, MUVs, sports cars, bikes, and vans.
          Filter live by comfort, fuel, seats, and budget — with server-verified bookings and instant invoice downloads.
        </p>
        <div class="hero-actions">
          <a href="#/vehicles" class="btn btn-primary">Explore Fleet</a>
          <a href="#/auth" class="btn btn-secondary">${state.user ? 'Go to Account' : 'Create Account'}</a>
        </div>
      </div>
      <div class="hero-visual">
        <svg viewBox="0 0 640 340" aria-label="Stylised silhouette of a touring SUV">
          <defs>
            <linearGradient id="carGlow" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#64D2FF" stop-opacity="0.1"/>
              <stop offset="50%" stop-color="#0A84FF" stop-opacity="0.9"/>
              <stop offset="100%" stop-color="#5E5CE6" stop-opacity="0.1"/>
            </linearGradient>
            <linearGradient id="carBody" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#222534"/>
              <stop offset="100%" stop-color="#11131C"/>
            </linearGradient>
          </defs>
          <path d="M70 250h500" stroke="url(#carGlow)" stroke-width="2.5"/>
          <path d="M105 220h430c18 0 32-12 32-28 0-22-18-38-42-42l-74-12-56-62c-10-11-24-18-40-18H230c-22 0-42 12-52 32l-30 56-48 16c-14 5-23 18-23 32 0 15 12 26 28 26z" fill="url(#carBody)" stroke="rgba(255,255,255,0.2)" stroke-width="2"/>
          <path d="M214 146l24-44c6-10 17-16 28-16h78c10 0 19 5 25 13l34 47H214z" fill="#090c14" stroke="#64D2FF" stroke-opacity="0.7" stroke-width="1.6"/>
          <circle cx="195" cy="222" r="38" fill="#07090f" stroke="#3c445c" stroke-width="6"/>
          <circle cx="195" cy="222" r="16" fill="none" stroke="#0A84FF" stroke-width="2.2"/>
          <circle cx="445" cy="222" r="38" fill="#07090f" stroke="#3c445c" stroke-width="6"/>
          <circle cx="445" cy="222" r="16" fill="none" stroke="#0A84FF" stroke-width="2.2"/>
          <path d="M518 166h26" stroke="#64D2FF" stroke-width="4.5" stroke-linecap="round"/>
          <path d="M92 178h16" stroke="#FF453A" stroke-width="3.5" stroke-linecap="round"/>
        </svg>
        <div class="hero-caption">
          <span>Starting from</span>
          <strong>₹400 / day</strong>
        </div>
      </div>
    </section>

    <section class="landing-strip reveal">
      <div class="strip-item">
        <h3>1. Upload &amp; verify licence</h3>
        <p>Submit a PDF or JPG driving licence (max 2 MB). Files are verified privately by an admin before booking unlocks.</p>
      </div>
      <div class="strip-item">
        <h3>2. Overlap-safe bookings</h3>
        <p>Every reservation runs inside a database transaction that checks date conflicts and computes totals on the server.</p>
      </div>
      <div class="strip-item">
        <h3>3. Track &amp; download invoices</h3>
        <p>Follow booking status from pending to completed, download receipts anytime, and review vehicles after your trip.</p>
      </div>
    </section>

    <section class="category-showcase reveal">
      <div class="section-heading">
        <h2>Browse by category</h2>
        <a href="#/vehicles" class="btn btn-ghost btn-sm">View all vehicles</a>
      </div>
      <div class="category-grid">
        <a href="#/vehicles?category=hatchback" class="category-tile">
          <strong>Hatchback</strong>
          <span>City-friendly · from ₹1,200/day</span>
        </a>
        <a href="#/vehicles?category=sedan" class="category-tile">
          <strong>Sedan</strong>
          <span>Comfort touring · from ₹1,800/day</span>
        </a>
        <a href="#/vehicles?category=suv" class="category-tile">
          <strong>SUV</strong>
          <span>All-terrain · from ₹2,800/day</span>
        </a>
        <a href="#/vehicles?category=sports" class="category-tile">
          <strong>Sports</strong>
          <span>Performance · from ₹5,000/day</span>
        </a>
      </div>
    </section>
  `;
  observeReveals();
}

function renderAuth(main) {
  if (state.user) {
    location.hash = state.user.role === 'admin' ? '#/admin' : '#/my-rentals';
    return;
  }

  let mode = 'login';

  function draw() {
    main.innerHTML = `
      <div class="auth-wrap">
        <div class="glass-panel">
          <div class="segmented-tabs" role="tablist">
            <button type="button" class="tab-btn ${mode === 'login' ? 'active' : ''}" data-mode="login">Sign In</button>
            <button type="button" class="tab-btn ${mode === 'register' ? 'active' : ''}" data-mode="register">Create Account</button>
          </div>
          <h1 class="page-title" style="font-size:1.65rem;margin-bottom:6px">${mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
          <p class="page-subtitle" style="margin-bottom:22px">${mode === 'login' ? 'Sign in to manage bookings, driving licence uploads, or fleet operations.' : 'Register as a customer. Your session token is kept safely in memory while this tab is open.'}</p>

          <form id="auth-form" class="form-stack">
            ${mode === 'register' ? `
              <div class="field">
                <label for="auth-name">Full name</label>
                <input class="input" id="auth-name" name="name" type="text" required maxlength="100" placeholder="Aarav Sharma" />
              </div>
            ` : ''}
            <div class="field">
              <label for="auth-email">Email</label>
              <input class="input" id="auth-email" name="email" type="email" required placeholder="you@example.com" />
            </div>
            <div class="field">
              <label for="auth-password">Password</label>
              <input class="input" id="auth-password" name="password" type="password" required minlength="6" placeholder="At least 6 characters" />
            </div>
            <p class="inline-error" id="auth-error" hidden></p>
            <button type="submit" class="btn btn-primary" id="auth-submit">${mode === 'login' ? 'Sign In' : 'Register'}</button>
          </form>
          <p class="inline-note" style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border);text-align:center">
            Managing the fleet? <a href="#/admin-auth" style="color:var(--accent);font-weight:600">Open Admin Portal &rarr;</a>
          </p>
        </div>
      </div>
    `;

    main.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        draw();
      });
    });

    const form = document.getElementById('auth-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = document.getElementById('auth-error');
      const submitBtn = document.getElementById('auth-submit');
      errEl.hidden = true;
      submitBtn.disabled = true;

      const payload = {
        email: form.email.value.trim(),
        password: form.password.value
      };
      if (mode === 'register') payload.name = form.name.value.trim();

      try {
        const data = await apiFetch(mode === 'login' ? '/api/auth/login' : '/api/auth/register', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        state.token = data.token;
        state.user = data.user;
        updateNav();
        showToast(mode === 'login' ? 'Signed in successfully.' : 'Account created!', 'success');
        location.hash = data.user.role === 'admin' ? '#/admin' : '#/vehicles';
      } catch (err) {
        errEl.textContent = err.message;
        errEl.hidden = false;
      } finally {
        submitBtn.disabled = false;
      }
    });
  }

  draw();
}

function skeletonCards(count = 6) {
  return Array.from({ length: count })
    .map(
      () => `
      <div class="vehicle-card" aria-hidden="true">
        <div class="skeleton skeleton-media"></div>
        <div class="vehicle-body">
          <div class="skeleton skeleton-line short"></div>
          <div class="skeleton skeleton-line title"></div>
          <div class="skeleton skeleton-line"></div>
          <div class="skeleton skeleton-line short"></div>
        </div>
      </div>`
    )
    .join('');
}

function vehicleCardHtml(v) {
  const unavailable = v.status !== 'available';
  const metaParts = [v.type, v.category, v.comfortLevel].filter(Boolean).map(esc).join(' <span class="sep">·</span> ');
  return `
    <article class="vehicle-card">
      <a href="#/vehicles/${esc(v._id)}" class="vehicle-media">
        <img src="${esc(safeImageUrl(v.image))}" alt="${esc(`${v.brand} ${v.model}`)}" loading="lazy" data-fallback="1" />
      </a>
      <div class="vehicle-body">
        <div class="vehicle-kicker">${metaParts}</div>
        <h3 class="vehicle-name">${esc(v.brand)} ${esc(v.model)}</h3>
        <div class="vehicle-specs">
          <span>${esc(v.fuel)}</span>
          <span class="sep">·</span>
          <span>${esc(v.mileage)} km/l</span>
          <span class="sep">·</span>
          <span>${esc(v.seats)} seats</span>
          <span class="sep">·</span>
          <span class="vehicle-status-${esc(v.status)}">${esc(v.status)}</span>
        </div>
        <div class="vehicle-foot">
          <div class="price-block">
            <span class="price-value">${esc(formatINR(v.pricePerDay))}</span>
            <span class="price-label">per day</span>
          </div>
          <div class="card-actions">
            ${unavailable
              ? `<button type="button" class="btn btn-secondary btn-sm" disabled>Unavailable</button>`
              : `<a href="#/vehicles/${esc(v._id)}" class="btn btn-primary btn-sm">Book</a>`}
          </div>
        </div>
      </div>
    </article>
  `;
}

async function renderVehicles(main, queryString) {
  // Seed filters from optional hash query params (e.g. #/vehicles?category=suv)
  const params = new URLSearchParams(queryString || '');
  if (queryString) {
    for (const key of Object.keys(state.filters)) {
      if (params.has(key)) state.filters[key] = params.get(key) || '';
    }
  }

  main.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Fleet Catalog</h1>
        <p class="page-subtitle">Filter vehicles individually or together — results update immediately.</p>
      </div>
    </div>

    <section class="glass-panel filter-panel" aria-label="Vehicle filters">
      <div class="filter-grid">
        <div class="field">
          <label for="f-brand">Brand</label>
          <input class="input" id="f-brand" type="search" placeholder="Toyota, Hyundai..." value="${esc(state.filters.brand)}" />
        </div>
        <div class="field">
          <label for="f-type">Type</label>
          <select id="f-type">
            <option value="">All types</option>
            ${['car', 'bike', 'scooter', 'van'].map((t) => `<option value="${t}" ${state.filters.type === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="f-category">Category</label>
          <select id="f-category">
            <option value="">All categories</option>
            ${['hatchback', 'sedan', 'suv', 'muv', 'sports'].map((c) => `<option value="${c}" ${state.filters.category === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="f-comfort">Comfort Level</label>
          <select id="f-comfort">
            <option value="">All levels</option>
            ${['standard', 'premium', 'luxury'].map((c) => `<option value="${c}" ${state.filters.comfortLevel === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="f-fuel">Fuel</label>
          <select id="f-fuel">
            <option value="">All fuels</option>
            ${['petrol', 'diesel', 'electric', 'cng'].map((f) => `<option value="${f}" ${state.filters.fuel === f ? 'selected' : ''}>${f}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="f-seats">Min Seats</label>
          <input class="input" id="f-seats" type="number" min="1" max="50" placeholder="e.g. 5" value="${esc(state.filters.minSeats)}" />
        </div>
        <div class="field">
          <label for="f-min-price">Min Price / Day</label>
          <input class="input" id="f-min-price" type="number" min="0" placeholder="0" value="${esc(state.filters.minPrice)}" />
        </div>
        <div class="field">
          <label for="f-max-price">Max Price / Day</label>
          <input class="input" id="f-max-price" type="number" min="0" placeholder="10000" value="${esc(state.filters.maxPrice)}" />
        </div>
        <div class="field">
          <label for="f-sort">Sort By</label>
          <select id="f-sort">
            <option value="">Newest first</option>
            <option value="price_asc" ${state.filters.sort === 'price_asc' ? 'selected' : ''}>Price: Low to High</option>
            <option value="price_desc" ${state.filters.sort === 'price_desc' ? 'selected' : ''}>Price: High to Low</option>
            <option value="mileage_desc" ${state.filters.sort === 'mileage_desc' ? 'selected' : ''}>Mileage: High to Low</option>
            <option value="mileage_asc" ${state.filters.sort === 'mileage_asc' ? 'selected' : ''}>Mileage: Low to High</option>
          </select>
        </div>
        <div class="field" style="justify-content:flex-end">
          <button type="button" class="btn btn-ghost" id="clear-filters-btn">Clear Filters</button>
        </div>
      </div>
      <div class="filter-footer">
        <span id="vehicle-count" class="tabular">Loading vehicles…</span>
        <span>Server-validated query filters</span>
      </div>
    </section>

    <div id="vehicle-results" class="vehicle-grid">${skeletonCards(6)}</div>
  `;

  let brandTimer;
  const resultsEl = document.getElementById('vehicle-results');
  const countEl = document.getElementById('vehicle-count');

  async function fetchAndRender() {
    resultsEl.className = 'vehicle-grid';
    resultsEl.innerHTML = skeletonCards(6);

    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(state.filters)) {
      if (v !== '' && v !== null && v !== undefined) qs.set(k, v);
    }

    try {
      const list = await apiFetch(`/api/vehicles${qs.toString() ? `?${qs.toString()}` : ''}`);
      state.vehicles = list;
      countEl.textContent = `${list.length} vehicle${list.length === 1 ? '' : 's'} shown`;

      if (!list.length) {
        resultsEl.className = '';
        resultsEl.innerHTML = `
          <div class="empty-state">
            <h3>No vehicles found</h3>
            <p>Try widening your price, comfort, or category filters.</p>
            <button type="button" class="btn btn-primary" id="empty-clear-btn">Clear Filters</button>
          </div>
        `;
        document.getElementById('empty-clear-btn').addEventListener('click', resetFilters);
        return;
      }

      resultsEl.innerHTML = list.map(vehicleCardHtml).join('');
      bindImageFallbacks(resultsEl);
    } catch (err) {
      resultsEl.className = '';
      resultsEl.innerHTML = `<div class="empty-state"><h3>Could not load vehicles</h3><p>${esc(err.message)}</p></div>`;
      countEl.textContent = '0 vehicles';
    }
  }

  function resetFilters() {
    for (const k of Object.keys(state.filters)) state.filters[k] = '';
    document.getElementById('f-brand').value = '';
    document.getElementById('f-type').value = '';
    document.getElementById('f-category').value = '';
    document.getElementById('f-comfort').value = '';
    document.getElementById('f-fuel').value = '';
    document.getElementById('f-seats').value = '';
    document.getElementById('f-min-price').value = '';
    document.getElementById('f-max-price').value = '';
    document.getElementById('f-sort').value = '';
    fetchAndRender();
  }

  const bindImmediate = (id, key) => {
    const el = document.getElementById(id);
    el.addEventListener('change', () => {
      state.filters[key] = el.value.trim();
      fetchAndRender();
    });
  };
  bindImmediate('f-type', 'type');
  bindImmediate('f-category', 'category');
  bindImmediate('f-comfort', 'comfortLevel');
  bindImmediate('f-fuel', 'fuel');
  bindImmediate('f-seats', 'minSeats');
  bindImmediate('f-min-price', 'minPrice');
  bindImmediate('f-max-price', 'maxPrice');
  bindImmediate('f-sort', 'sort');

  document.getElementById('f-brand').addEventListener('input', (e) => {
    clearTimeout(brandTimer);
    brandTimer = setTimeout(() => {
      state.filters.brand = e.target.value.trim();
      fetchAndRender();
    }, 220);
  });

  document.getElementById('clear-filters-btn').addEventListener('click', resetFilters);

  await fetchAndRender();
}

async function renderVehicleDetail(main, vehicleId) {
  main.innerHTML = `<div class="glass-panel"><div class="skeleton skeleton-line title"></div><div class="skeleton skeleton-line"></div></div>`;

  let vehicle;
  let reviewData = { averageRating: 0, count: 0, reviews: [] };
  try {
    [vehicle, reviewData] = await Promise.all([
      apiFetch(`/api/vehicles/${encodeURIComponent(vehicleId)}`),
      apiFetch(`/api/reviews/vehicle/${encodeURIComponent(vehicleId)}`)
    ]);
  } catch (err) {
    main.innerHTML = `<div class="empty-state"><h3>Vehicle unavailable</h3><p>${esc(err.message)}</p><a href="#/vehicles" class="btn btn-primary">Back to Fleet</a></div>`;
    return;
  }

  const isAvailable = vehicle.status === 'available';
  const defaultStart = todayInputDate();
  const defaultEnd = addDaysInputDate(2);
  const canBookAsCustomer = state.user && state.user.role === 'customer' && state.user.isVerified && isAvailable;

  main.innerHTML = `
    <div style="margin-bottom:20px">
      <a href="#/vehicles" class="btn btn-ghost btn-sm">&larr; Back to Fleet</a>
    </div>

    <div class="details-layout">
      <div>
        <div class="details-image">
          <img src="${esc(safeImageUrl(vehicle.image))}" alt="${esc(`${vehicle.brand} ${vehicle.model}`)}" data-fallback="1" />
        </div>

        <div style="margin-top:24px">
          <div class="vehicle-kicker">
            <span>${esc(vehicle.type)}</span>
            ${vehicle.category ? `<span class="sep">·</span><span>${esc(vehicle.category)}</span>` : ''}
            <span class="sep">·</span><span>${esc(vehicle.comfortLevel)}</span>
            <span class="sep">·</span><span class="tabular">${esc(vehicle.regNumber)}</span>
          </div>
          <h1 class="page-title" style="margin-top:6px">${esc(vehicle.brand)} ${esc(vehicle.model)}</h1>

          <div class="spec-grid">
            <div class="spec-item"><span>Fuel</span><strong>${esc(vehicle.fuel)}</strong></div>
            <div class="spec-item"><span>Mileage</span><strong class="tabular">${esc(vehicle.mileage)} km/l</strong></div>
            <div class="spec-item"><span>Seats</span><strong class="tabular">${esc(vehicle.seats)}</strong></div>
            <div class="spec-item"><span>Comfort</span><strong>${esc(vehicle.comfortLevel)}</strong></div>
            <div class="spec-item"><span>Status</span><strong class="status-text status-${esc(vehicle.status)}">${esc(vehicle.status)}</strong></div>
            <div class="spec-item"><span>Daily Rate</span><strong class="tabular">${esc(formatINR(vehicle.pricePerDay))}</strong></div>
          </div>
        </div>

        <section class="reviews-section">
          <h2 style="margin:0 0 12px;font-family:var(--font-display)">
            Reviews ${reviewData.count ? `(${esc(reviewData.averageRating)} / 5 · ${esc(reviewData.count)})` : ''}
          </h2>
          ${reviewData.reviews.length
            ? reviewData.reviews.map((r) => `
              <div class="review-item">
                <div class="review-meta">
                  <strong>${esc(r.user?.name || r.userName || 'Customer')}</strong>
                  <span class="review-rating">${esc(r.rating)} / 5 · ${esc(formatDate(r.createdAt))}</span>
                </div>
                <p style="margin:0;color:var(--text-muted)">${esc(r.comment || 'No comment provided.')}</p>
              </div>
            `).join('')
            : `<p class="inline-note">No reviews yet. Customers can leave a review after booking a vehicle.</p>`}
        </section>
      </div>

      <aside class="glass-panel booking-module">
        <div class="price-block" style="margin-bottom:18px">
          <span class="price-value" style="font-size:1.5rem">${esc(formatINR(vehicle.pricePerDay))}</span>
          <span class="price-label">per day · Late return fee: 1.5x daily rate/day</span>
        </div>

        ${!isAvailable ? `<p class="inline-error" style="margin-bottom:14px">This vehicle is currently ${esc(vehicle.status)} and cannot be booked.</p>` : ''}
        ${!state.user ? `<p class="inline-note" style="margin-bottom:14px">Sign in with a verified customer account to book this vehicle.</p>` : ''}
        ${state.user && state.user.role === 'customer' && !state.user.isVerified
          ? (state.user.licenceStatus === 'rejected'
              ? `<div class="notice-box rejected" style="margin-bottom:14px"><strong>Driving licence rejected.</strong> ${esc(state.user.licenceRejectionReason || 'Please upload a valid licence file.')} <a href="#/my-rentals" style="color:#fff;text-decoration:underline">Upload again in My Rentals &rarr;</a></div>`
              : `<p class="inline-error" style="margin-bottom:14px">Your driving licence is not verified yet. Upload it in <a href="#/my-rentals" style="color:var(--accent-cyan);text-decoration:underline">My Rentals</a> and wait for admin approval.</p>`)
          : ''}
        ${state.user && state.user.role === 'admin'
          ? `<p class="inline-note" style="margin-bottom:14px">Admin accounts manage the fleet and cannot place customer bookings.</p>`
          : ''}

        <form id="booking-form" class="form-stack">
          <div class="field">
            <label for="b-start">Start Date</label>
            <input class="input" id="b-start" type="date" min="${defaultStart}" value="${defaultStart}" required />
          </div>
          <div class="field">
            <label for="b-end">End Date</label>
            <input class="input" id="b-end" type="date" min="${defaultStart}" value="${defaultEnd}" required />
          </div>

          <div class="booking-summary">
            <div class="summary-row"><span>Rate / day</span><span class="tabular">${esc(formatINR(vehicle.pricePerDay))}</span></div>
            <div class="summary-row"><span>Estimated days</span><span class="tabular" id="est-days">2</span></div>
            <div class="summary-row total"><span>Estimated total</span><span class="tabular" id="est-total">${esc(formatINR(vehicle.pricePerDay * 2))}</span></div>
          </div>

          <p class="inline-error" id="booking-error" hidden></p>
          ${!state.user
            ? `<a href="#/auth" class="btn btn-primary">Sign In to Book</a>`
            : `<button type="submit" class="btn btn-primary" id="booking-submit" ${canBookAsCustomer ? '' : 'disabled'}>Request Booking</button>`}
        </form>
      </aside>
    </div>
  `;

  bindImageFallbacks(main);

  const startEl = document.getElementById('b-start');
  const endEl = document.getElementById('b-end');
  const estDaysEl = document.getElementById('est-days');
  const estTotalEl = document.getElementById('est-total');

  function updateEstimate() {
    const s = new Date(startEl.value);
    const e = new Date(endEl.value);
    if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime()) && e > s) {
      const days = Math.max(1, Math.ceil((e - s) / (1000 * 60 * 60 * 24)));
      estDaysEl.textContent = String(days);
      estTotalEl.textContent = formatINR(days * vehicle.pricePerDay);
    } else {
      estDaysEl.textContent = '—';
      estTotalEl.textContent = '—';
    }
  }
  startEl.addEventListener('change', updateEstimate);
  endEl.addEventListener('change', updateEstimate);
  updateEstimate();

  const form = document.getElementById('booking-form');
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!canBookAsCustomer) return;
    const errEl = document.getElementById('booking-error');
    const submitBtn = document.getElementById('booking-submit');
    errEl.hidden = true;
    submitBtn.disabled = true;

    try {
      const createdRental = await apiFetch('/api/rentals', {
        method: 'POST',
        body: JSON.stringify({
          vehicle: vehicle._id,
          startDate: startEl.value,
          endDate: endEl.value
        })
      });
      showToast('Booking request submitted!', 'success');
      location.hash = '#/my-rentals';
      const label = `${vehicle.brand} ${vehicle.model}`;
      if (createdRental && createdRental._id) {
        setTimeout(() => {
          openReviewModal(createdRental._id, label, () => {
            if (location.hash === '#/my-rentals') {
              renderMyRentals(document.getElementById('main'));
            }
          }, 'Booking Confirmed — Leave a Review');
        }, 120);
      }
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
      submitBtn.disabled = false;
    }
  });
}

async function renderMyRentals(main) {
  if (!state.user || state.user.role !== 'customer') {
    location.hash = '#/auth';
    return;
  }

  // Refresh latest user verification status from server
  try {
    const me = await apiFetch('/api/auth/me');
    state.user = me.user;
  } catch { /* keep current */ }

  let rentals = [];
  try {
    rentals = await apiFetch('/api/rentals/my');
  } catch (err) {
    showToast(err.message, 'error');
  }

  const licenceState = state.user.licenceStatus || (state.user.isVerified ? 'approved' : (state.user.licenceFile ? 'pending' : 'none'));
  const vClass = licenceState === 'approved' ? 'verified' : (licenceState === 'rejected' ? 'rejected' : (licenceState === 'pending' ? 'pending' : 'unverified'));
  const vLabel =
    licenceState === 'approved'
      ? 'Approved & Verified'
      : licenceState === 'rejected'
        ? 'Rejected — please upload again'
        : licenceState === 'pending'
          ? 'Pending admin approval'
          : 'Not uploaded';

  main.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">My Rentals</h1>
        <p class="page-subtitle">Manage your driving licence verification, active reservations, invoices, and reviews.</p>
      </div>
    </div>

    <section class="glass-panel" style="margin-bottom:28px">
      <div class="admin-toolbar" style="margin-bottom:12px">
        <div>
          <h2 style="margin:0;font-family:var(--font-display);font-size:1.25rem">Driving Licence Verification</h2>
          <p class="inline-note">Status: <strong class="status-text status-${vClass}">${esc(vLabel)}</strong> · Uploading a new file resets verification until admin approval.</p>
        </div>
        ${state.user.licenceFile ? `<button type="button" class="btn btn-secondary btn-sm" id="view-my-licence">View Uploaded Licence</button>` : ''}
      </div>

      ${licenceState === 'rejected' ? `
        <div class="notice-box rejected" style="margin-bottom:16px">
          <strong>Your driving licence was rejected by an admin.</strong><br/>
          Reason: ${esc(state.user.licenceRejectionReason || 'Invalid or unreadable licence document.')}<br/>
          Please upload a valid driving licence (PDF or JPG/JPEG, max 2 MB) below to submit again.
        </div>
      ` : ''}
      ${licenceState === 'pending' ? `
        <div class="notice-box pending" style="margin-bottom:16px">
          Your licence is currently under review by an admin. Booking unlocks as soon as it is approved.
        </div>
      ` : ''}
      ${licenceState === 'approved' ? `
        <div class="notice-box approved" style="margin-bottom:16px">
          Your driving licence is verified. You can book any available vehicle in the fleet.
        </div>
      ` : ''}

      <form id="licence-form" class="form-row-2" style="align-items:end">
        <div class="field">
          <label for="licence-input">PDF or JPG/JPEG file (max 2 MB)</label>
          <input class="input" id="licence-input" type="file" accept=".pdf,.jpg,.jpeg,application/pdf,image/jpeg" required />
        </div>
        <div>
          <button type="submit" class="btn btn-primary" id="licence-submit">Upload Licence</button>
        </div>
      </form>
      <div class="progress-track" id="licence-progress-wrap" hidden>
        <div class="progress-fill" id="licence-progress-fill"></div>
      </div>
      <p class="inline-note" id="licence-feedback" style="margin-top:10px" hidden></p>
    </section>

    <section>
      <h2 style="margin:0 0 16px;font-family:var(--font-display);font-size:1.3rem">Booking History</h2>
      ${rentals.length ? `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Vehicle</th>
                <th>Dates</th>
                <th>Total</th>
                <th>Late Fee</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${rentals.map((r) => `
                <tr>
                  <td><strong>${esc(r.vehicle ? `${r.vehicle.brand} ${r.vehicle.model}` : 'Removed vehicle')}</strong><br/><span class="inline-note tabular">${esc(r.vehicle?.regNumber || '')}</span></td>
                  <td class="tabular">${esc(formatDate(r.startDate))} → ${esc(formatDate(r.endDate))}</td>
                  <td class="tabular">${esc(formatINR(r.totalAmount))}</td>
                  <td class="tabular">${esc(formatINR(r.lateFee))}</td>
                  <td><span class="status-text status-${esc(r.status)}">${esc(r.status)}</span></td>
                  <td>
                    <div class="table-actions">
                      <button type="button" class="btn btn-ghost btn-sm" data-invoice="${esc(r._id)}">Invoice</button>
                      ${['pending', 'approved'].includes(r.status) ? `<button type="button" class="btn btn-danger btn-sm" data-cancel="${esc(r._id)}">Cancel</button>` : ''}
                      ${r.status !== 'cancelled' && !r.hasReview ? `<button type="button" class="btn btn-secondary btn-sm" data-review="${esc(r._id)}" data-vehicle-label="${esc(r.vehicle ? `${r.vehicle.brand} ${r.vehicle.model}` : 'Vehicle')}">Review</button>` : ''}
                      ${r.hasReview ? `<span class="status-text status-verified">Reviewed · ${esc(r.reviewRating)}/5</span>` : ''}
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : `<div class="empty-state"><h3>No rentals yet</h3><p>Browse our fleet to place your first booking.</p><a href="#/vehicles" class="btn btn-primary">Explore Fleet</a></div>`}
    </section>
  `;

  const viewBtn = document.getElementById('view-my-licence');
  if (viewBtn) {
    viewBtn.addEventListener('click', () => {
      previewProtectedFile(`/api/users/${encodeURIComponent(state.user.id)}/licence`, 'My Driving Licence');
    });
  }

  document.getElementById('licence-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fileInput = document.getElementById('licence-input');
    const file = fileInput.files[0];
    const progressWrap = document.getElementById('licence-progress-wrap');
    const progressFill = document.getElementById('licence-progress-fill');
    const feedback = document.getElementById('licence-feedback');
    const submitBtn = document.getElementById('licence-submit');

    feedback.hidden = true;
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      feedback.className = 'inline-error';
      feedback.textContent = 'File exceeds 2 MB maximum size.';
      feedback.hidden = false;
      return;
    }

    const fd = new FormData();
    fd.append('licence', file);

    progressWrap.hidden = false;
    progressFill.style.width = '0%';
    submitBtn.disabled = true;

    try {
      const res = await uploadWithProgress('/api/users/licence', fd, (pct) => {
        progressFill.style.width = `${pct}%`;
      });
      state.user = res.user;
      feedback.className = 'inline-success';
      feedback.textContent = res.message || 'Licence uploaded successfully.';
      feedback.hidden = false;
      showToast('Licence uploaded — pending admin verification.', 'success');
      setTimeout(() => renderMyRentals(main), 600);
    } catch (err) {
      feedback.className = 'inline-error';
      feedback.textContent = err.message;
      feedback.hidden = false;
      showToast(err.message, 'error');
    } finally {
      submitBtn.disabled = false;
    }
  });

  main.querySelectorAll('[data-invoice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      downloadProtectedFile(`/api/rentals/${encodeURIComponent(btn.dataset.invoice)}/invoice`, `invoice-${btn.dataset.invoice}.txt`);
    });
  });

  main.querySelectorAll('[data-cancel]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiFetch(`/api/rentals/${encodeURIComponent(btn.dataset.cancel)}/cancel`, { method: 'PUT' });
        showToast('Rental cancelled.', 'success');
        renderMyRentals(main);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  main.querySelectorAll('[data-review]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openReviewModal(btn.dataset.review, btn.dataset.vehicleLabel || 'Vehicle', () => {
        renderMyRentals(main);
      });
    });
  });
}

function openReviewModal(rentalId, vehicleLabel, onDone, heading = 'Leave a Review') {
  openModal(heading, (body) => {
    body.innerHTML = `
      <form id="review-form" class="form-stack">
        <p class="inline-note">Share your experience with <strong>${esc(vehicleLabel)}</strong>. Your review will be saved to the database right away.</p>
        <div class="field">
          <label for="rev-rating">Rating (1–5)</label>
          <select id="rev-rating" required>
            <option value="5">5 — Excellent</option>
            <option value="4">4 — Good</option>
            <option value="3">3 — Average</option>
            <option value="2">2 — Poor</option>
            <option value="1">1 — Very Poor</option>
          </select>
        </div>
        <div class="field">
          <label for="rev-comment">Comment (optional)</label>
          <textarea id="rev-comment" maxlength="500" placeholder="Share your thoughts on this vehicle or booking experience..."></textarea>
        </div>
        <div class="table-actions" style="justify-content:flex-end">
          <button type="button" class="btn btn-ghost" id="rev-skip-btn">Skip for now</button>
          <button type="submit" class="btn btn-primary" id="rev-submit-btn">Submit Review</button>
        </div>
      </form>
    `;
    body.querySelector('#rev-skip-btn').addEventListener('click', closeModal);
    body.querySelector('#review-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const submitBtn = body.querySelector('#rev-submit-btn');
      submitBtn.disabled = true;
      try {
        await apiFetch('/api/reviews', {
          method: 'POST',
          body: JSON.stringify({
            rental: rentalId,
            rating: Number(body.querySelector('#rev-rating').value),
            comment: body.querySelector('#rev-comment').value.trim()
          })
        });
        closeModal();
        showToast('Review saved. Thank you!', 'success');
        if (onDone) onDone();
      } catch (err) {
        showToast(err.message, 'error');
        submitBtn.disabled = false;
      }
    });
  });
}

async function renderAdminAuth(main) {
  if (state.user && state.user.role === 'customer') {
    location.hash = '#/';
    return;
  }

  if (state.user && state.user.role === 'admin') {
    location.hash = '#/admin';
    return;
  }

  main.innerHTML = `<div class="auth-wrap"><div class="glass-panel"><div class="skeleton skeleton-line title"></div><div class="skeleton skeleton-line"></div></div></div>`;

  let status = { hasAdmin: true, setupAvailable: false };
  try {
    status = await apiFetch('/api/auth/admin/status');
  } catch (err) {
    main.innerHTML = `<div class="auth-wrap"><div class="glass-panel"><h1 class="page-title" style="font-size:1.5rem">Admin Portal</h1><p class="inline-error" style="margin-top:10px">${esc(err.message)}</p></div></div>`;
    return;
  }

  let mode = status.setupAvailable ? 'setup' : 'login';

  function draw() {
    main.innerHTML = `
      <div class="auth-wrap">
        <div class="glass-panel">
          <div class="segmented-tabs" role="tablist">
            <button type="button" class="tab-btn ${mode === 'login' ? 'active' : ''}" data-admin-mode="login">Admin Sign In</button>
            ${status.setupAvailable ? `<button type="button" class="tab-btn ${mode === 'setup' ? 'active' : ''}" data-admin-mode="setup">Create First Admin</button>` : ''}
          </div>
          <h1 class="page-title" style="font-size:1.65rem;margin-bottom:6px">${mode === 'setup' ? 'Create First Admin Account' : 'Admin Sign In'}</h1>
          <p class="page-subtitle" style="margin-bottom:22px">
            ${mode === 'setup'
              ? 'No admin account exists yet. Create the first admin account to approve licence proofs, manage bookings, and add vehicles — setup locks automatically afterwards.'
              : 'Sign in with an administrator account to approve driving licences, review bookings, and control the entire fleet.'}
          </p>

          <form id="admin-auth-form" class="form-stack">
            ${mode === 'setup' ? `
              <div class="field">
                <label for="adm-name">Admin full name</label>
                <input class="input" id="adm-name" name="name" type="text" required maxlength="100" placeholder="Fleet Admin" />
              </div>
            ` : ''}
            <div class="field">
              <label for="adm-email">Admin email</label>
              <input class="input" id="adm-email" name="email" type="email" required placeholder="admin@example.com" />
            </div>
            <div class="field">
              <label for="adm-password">Password</label>
              <input class="input" id="adm-password" name="password" type="password" required minlength="${mode === 'setup' ? 8 : 6}" placeholder="${mode === 'setup' ? 'At least 8 characters' : 'Enter password'}" />
            </div>
            <p class="inline-error" id="adm-auth-error" hidden></p>
            <button type="submit" class="btn btn-primary" id="adm-auth-submit">${mode === 'setup' ? 'Create Admin & Open Dashboard' : 'Sign In to Admin Dashboard'}</button>
          </form>

          <p class="inline-note" style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border);text-align:center">
            Looking to rent a vehicle? <a href="#/auth" style="color:var(--accent);font-weight:600">Customer Sign In &rarr;</a>
          </p>
        </div>
      </div>
    `;

    main.querySelectorAll('[data-admin-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.adminMode;
        draw();
      });
    });

    const form = document.getElementById('admin-auth-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = document.getElementById('adm-auth-error');
      const submitBtn = document.getElementById('adm-auth-submit');
      errEl.hidden = true;
      submitBtn.disabled = true;

      try {
        if (mode === 'setup') {
          const data = await apiFetch('/api/auth/admin/setup', {
            method: 'POST',
            body: JSON.stringify({
              name: form.name.value.trim(),
              email: form.email.value.trim(),
              password: form.password.value
            })
          });
          state.token = data.token;
          state.user = data.user;
          updateNav();
          showToast('First admin account created! Welcome to the dashboard.', 'success');
          location.hash = '#/admin';
        } else {
          const data = await apiFetch('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({
              email: form.email.value.trim(),
              password: form.password.value
            })
          });
          if (data.user.role !== 'admin') {
            errEl.textContent = 'This is a customer account. Please sign in with an admin account.';
            errEl.hidden = false;
            return;
          }
          state.token = data.token;
          state.user = data.user;
          updateNav();
          showToast('Admin signed in.', 'success');
          location.hash = '#/admin';
        }
      } catch (err) {
        errEl.textContent = err.message;
        errEl.hidden = false;
      } finally {
        submitBtn.disabled = false;
      }
    });
  }

  draw();
}

async function renderAdminOverview(panel, main) {
  const [vehicles, rentals, users, maintenance, damages] = await Promise.all([
    apiFetch('/api/vehicles'),
    apiFetch('/api/rentals'),
    apiFetch('/api/users'),
    apiFetch('/api/maintenance'),
    apiFetch('/api/damages')
  ]);

  const availableVehicles = vehicles.filter((v) => v.status === 'available').length;
  const maintenanceVehicles = vehicles.filter((v) => v.status === 'maintenance').length;
  const inactiveVehicles = vehicles.filter((v) => v.status === 'inactive').length;

  const pendingRentals = rentals.filter((r) => r.status === 'pending');
  const activeRentals = rentals.filter((r) => r.status === 'approved' || r.status === 'active');
  const completedRentals = rentals.filter((r) => r.status === 'completed').length;

  const customers = users.filter((u) => u.role === 'customer');
  const pendingProofs = customers.filter((u) => u.licenceFile && !u.isVerified);

  panel.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card">
        <span class="kpi-label">Total Vehicles</span>
        <strong class="kpi-value">${vehicles.length}</strong>
        <span class="kpi-meta">${availableVehicles} available · ${maintenanceVehicles} maintenance · ${inactiveVehicles} inactive</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Booked &amp; Active</span>
        <strong class="kpi-value">${activeRentals.length}</strong>
        <span class="kpi-meta">${pendingRentals.length} pending approval · ${completedRentals} completed</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Pending Licence Proofs</span>
        <strong class="kpi-value">${pendingProofs.length}</strong>
        <span class="kpi-meta">${customers.length} total customer${customers.length === 1 ? '' : 's'}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Service &amp; Damage Logs</span>
        <strong class="kpi-value">${maintenance.length + damages.length}</strong>
        <span class="kpi-meta">${maintenance.length} maintenance · ${damages.length} damage report${damages.length === 1 ? '' : 's'}</span>
      </div>
    </div>

    <div class="overview-grid">
      <section class="glass-panel">
        <div class="admin-toolbar" style="margin-bottom:8px">
          <h2 style="margin:0;font-family:var(--font-display);font-size:1.15rem">Licence Proofs Awaiting Approval</h2>
          <button type="button" class="btn btn-ghost btn-sm" data-goto-tab="users">All Users</button>
        </div>
        ${pendingProofs.length ? `
          <div class="overview-list">
            ${pendingProofs.map((u) => `
              <div class="overview-row">
                <div class="overview-row-info">
                  <strong>${esc(u.name)}</strong>
                  <span>${esc(u.email)}</span>
                </div>
                <div class="table-actions">
                  <button type="button" class="btn btn-ghost btn-sm" data-ov-lic="${esc(u.id)}" data-name="${esc(u.name)}">View Proof</button>
                  <button type="button" class="btn btn-success btn-sm" data-ov-approve-lic="${esc(u.id)}">Approve</button>
                  <button type="button" class="btn btn-danger btn-sm" data-ov-reject-lic="${esc(u.id)}" data-name="${esc(u.name)}">Reject</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `<p class="inline-note">No licence proofs waiting for approval.</p>`}
      </section>

      <section class="glass-panel">
        <div class="admin-toolbar" style="margin-bottom:8px">
          <h2 style="margin:0;font-family:var(--font-display);font-size:1.15rem">Pending Booking Requests</h2>
          <button type="button" class="btn btn-ghost btn-sm" data-goto-tab="rentals">All Bookings</button>
        </div>
        ${pendingRentals.length ? `
          <div class="overview-list">
            ${pendingRentals.map((r) => `
              <div class="overview-row">
                <div class="overview-row-info">
                  <strong>${esc(r.vehicle ? `${r.vehicle.brand} ${r.vehicle.model}` : 'Vehicle')} — ${esc(r.user?.name || 'Customer')}</strong>
                  <span class="tabular">${esc(formatDate(r.startDate))} → ${esc(formatDate(r.endDate))} · ${esc(formatINR(r.totalAmount))}</span>
                </div>
                <div class="table-actions">
                  <button type="button" class="btn btn-success btn-sm" data-ov-rental="${esc(r._id)}" data-next="approved">Approve</button>
                  <button type="button" class="btn btn-danger btn-sm" data-ov-rental="${esc(r._id)}" data-next="cancelled">Cancel</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `<p class="inline-note">No pending booking requests right now.</p>`}
      </section>
    </div>

    <section class="glass-panel section-gap">
      <div class="admin-toolbar" style="margin-bottom:8px">
        <h2 style="margin:0;font-family:var(--font-display);font-size:1.15rem">Currently Booked &amp; Active Vehicles</h2>
        <button type="button" class="btn btn-ghost btn-sm" data-goto-tab="vehicles">Manage Fleet</button>
      </div>
      ${activeRentals.length ? `
        <div class="overview-list">
          ${activeRentals.map((r) => `
            <div class="overview-row">
              <div class="overview-row-info">
                <strong>${esc(r.vehicle ? `${r.vehicle.brand} ${r.vehicle.model} (${r.vehicle.regNumber})` : 'Vehicle')}</strong>
                <span>Booked by ${esc(r.user?.name || 'Customer')} · <span class="tabular">${esc(formatDate(r.startDate))} → ${esc(formatDate(r.endDate))}</span></span>
              </div>
              <span class="status-text status-${esc(r.status)}">${esc(r.status)}</span>
            </div>
          `).join('')}
        </div>
      ` : `<p class="inline-note">All vehicles are free of active bookings.</p>`}
    </section>
  `;

  panel.querySelectorAll('[data-goto-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.adminTab = btn.dataset.gotoTab;
      renderAdmin(main);
    });
  });

  panel.querySelectorAll('[data-ov-lic]').forEach((btn) => {
    btn.addEventListener('click', () => {
      previewProtectedFile(`/api/users/${encodeURIComponent(btn.dataset.ovLic)}/licence`, `Licence Proof — ${btn.dataset.name}`);
    });
  });

  panel.querySelectorAll('[data-ov-approve-lic]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiFetch(`/api/users/${encodeURIComponent(btn.dataset.ovApproveLic)}/verify`, {
          method: 'PUT',
          body: JSON.stringify({ isVerified: true, status: 'approved' })
        });
        showToast('Driving licence approved.', 'success');
        renderAdminOverview(panel, main);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  panel.querySelectorAll('[data-ov-reject-lic]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openRejectLicenceModal(btn.dataset.ovRejectLic, btn.dataset.name, () => {
        renderAdminOverview(panel, main);
      });
    });
  });

  panel.querySelectorAll('[data-ov-rental]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiFetch(`/api/rentals/${encodeURIComponent(btn.dataset.ovRental)}/status`, {
          method: 'PUT',
          body: JSON.stringify({ status: btn.dataset.next })
        });
        showToast(`Booking marked ${btn.dataset.next}.`, 'success');
        renderAdminOverview(panel, main);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

async function renderAdmin(main) {
  if (!state.user || state.user.role !== 'admin') {
    location.hash = '#/admin-auth';
    return;
  }

  const tabLabels = [
    ['overview', 'Overview'],
    ['vehicles', 'Vehicles'],
    ['rentals', 'Bookings'],
    ['users', 'Users & Proofs'],
    ['maintenance', 'Maintenance'],
    ['damages', 'Damages']
  ];

  main.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Admin Dashboard</h1>
        <p class="page-subtitle">Signed in as ${esc(state.user.name)} — approve licence proofs, track booked vehicles, add/edit fleet, manage maintenance &amp; damages, and export CSV reports.</p>
      </div>
      <div class="header-actions">
        <button type="button" class="btn btn-primary btn-sm" id="quick-add-vehicle-btn">+ Add Vehicle</button>
        <button type="button" class="btn btn-secondary btn-sm" id="export-csv-btn">Download Rentals CSV</button>
      </div>
    </div>

    <div class="segmented-tabs" role="tablist">
      ${tabLabels.map(([id, label]) => `
        <button type="button" class="tab-btn ${state.adminTab === id ? 'active' : ''}" data-admin-tab="${id}">${label}</button>
      `).join('')}
    </div>

    <div id="admin-content"><div class="glass-panel"><div class="skeleton skeleton-line title"></div><div class="skeleton skeleton-line"></div></div></div>
  `;

  document.getElementById('export-csv-btn').addEventListener('click', () => {
    downloadProtectedFile('/api/reports/rentals.csv', 'rentals-report.csv');
  });

  document.getElementById('quick-add-vehicle-btn').addEventListener('click', async () => {
    state.adminTab = 'vehicles';
    state.editingVehicleId = null;
    await renderAdmin(main);
    const regInput = document.getElementById('v-reg');
    if (regInput) {
      regInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      regInput.focus();
    }
  });

  main.querySelectorAll('[data-admin-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.adminTab = btn.dataset.adminTab;
      state.editingVehicleId = null;
      renderAdmin(main);
    });
  });

  const panel = document.getElementById('admin-content');
  if (state.adminTab === 'overview') await renderAdminOverview(panel, main);
  if (state.adminTab === 'vehicles') await renderAdminVehicles(panel);
  if (state.adminTab === 'rentals') await renderAdminRentals(panel);
  if (state.adminTab === 'users') await renderAdminUsers(panel);
  if (state.adminTab === 'maintenance') await renderAdminMaintenance(panel);
  if (state.adminTab === 'damages') await renderAdminDamages(panel);
}

async function renderAdminVehicles(panel) {
  const vehicles = await apiFetch('/api/vehicles');
  const editing = vehicles.find((v) => v._id === state.editingVehicleId) || null;

  panel.innerHTML = `
    <div class="glass-panel">
      <h2 style="margin:0 0 16px;font-family:var(--font-display);font-size:1.2rem">${editing ? 'Edit Vehicle' : 'Add Vehicle'}</h2>
      <form id="admin-vehicle-form" class="form-stack">
        <div class="form-row-2">
          <div class="field"><label for="v-reg">Reg Number</label><input class="input" id="v-reg" required value="${esc(editing?.regNumber || '')}" placeholder="TS09AB1234" /></div>
          <div class="field"><label for="v-brand">Brand</label><input class="input" id="v-brand" required value="${esc(editing?.brand || '')}" placeholder="Toyota" /></div>
        </div>
        <div class="form-row-2">
          <div class="field"><label for="v-model">Model</label><input class="input" id="v-model" required value="${esc(editing?.model || '')}" placeholder="Fortuner" /></div>
          <div class="field"><label for="v-type">Type</label>
            <select id="v-type">${['car', 'bike', 'scooter', 'van'].map((t) => `<option value="${t}" ${editing?.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select>
          </div>
        </div>
        <div class="form-row-2">
          <div class="field"><label for="v-cat">Category (required for car)</label>
            <select id="v-cat"><option value="">—</option>${['hatchback', 'sedan', 'suv', 'muv', 'sports'].map((c) => `<option value="${c}" ${editing?.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
          </div>
          <div class="field"><label for="v-comfort">Comfort Level</label>
            <select id="v-comfort">${['standard', 'premium', 'luxury'].map((c) => `<option value="${c}" ${editing?.comfortLevel === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
          </div>
        </div>
        <div class="form-row-2">
          <div class="field"><label for="v-fuel">Fuel</label>
            <select id="v-fuel">${['petrol', 'diesel', 'electric', 'cng'].map((f) => `<option value="${f}" ${editing?.fuel === f ? 'selected' : ''}>${f}</option>`).join('')}</select>
          </div>
          <div class="field"><label for="v-status">Status</label>
            <select id="v-status">${['available', 'maintenance', 'inactive'].map((s) => `<option value="${s}" ${editing?.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
          </div>
        </div>
        <div class="form-row-2">
          <div class="field"><label for="v-mileage">Mileage (km/l)</label><input class="input" id="v-mileage" type="number" step="0.1" min="0" required value="${esc(editing?.mileage ?? 15)}" /></div>
          <div class="field"><label for="v-seats">Seats</label><input class="input" id="v-seats" type="number" min="1" required value="${esc(editing?.seats ?? 5)}" /></div>
        </div>
        <p class="inline-note">Price per day is calculated automatically on save based on type, category, and comfort level.</p>
        <div class="table-actions">
          <button type="submit" class="btn btn-primary">${editing ? 'Save Changes' : 'Add Vehicle'}</button>
          ${editing ? `<button type="button" class="btn btn-ghost" id="cancel-edit-vehicle">Cancel</button>` : ''}
        </div>
      </form>
    </div>

    <div class="table-wrap section-gap">
      <table>
        <thead><tr><th>Vehicle</th><th>Specs</th><th>Rate/Day</th><th>Status</th><th>Image</th><th>Actions</th></tr></thead>
        <tbody>
          ${vehicles.map((v) => `
            <tr>
              <td><strong>${esc(v.brand)} ${esc(v.model)}</strong><br/><span class="inline-note tabular">${esc(v.regNumber)}</span></td>
              <td>${esc(v.type)}${v.category ? ` · ${esc(v.category)}` : ''} · ${esc(v.comfortLevel)} · ${esc(v.fuel)}</td>
              <td class="tabular">${esc(formatINR(v.pricePerDay))}</td>
              <td><span class="status-text status-${esc(v.status)}">${esc(v.status)}</span></td>
              <td>
                <label class="btn btn-ghost btn-sm" style="cursor:pointer">
                  Upload JPG
                  <input type="file" accept=".jpg,.jpeg,image/jpeg" data-upload-img="${esc(v._id)}" hidden />
                </label>
              </td>
              <td>
                <div class="table-actions">
                  <button type="button" class="btn btn-secondary btn-sm" data-edit-v="${esc(v._id)}">Edit</button>
                  <button type="button" class="btn btn-danger btn-sm" data-del-v="${esc(v._id)}">Delete</button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('admin-vehicle-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = {
      regNumber: document.getElementById('v-reg').value.trim(),
      brand: document.getElementById('v-brand').value.trim(),
      model: document.getElementById('v-model').value.trim(),
      type: document.getElementById('v-type').value,
      category: document.getElementById('v-cat').value,
      comfortLevel: document.getElementById('v-comfort').value,
      fuel: document.getElementById('v-fuel').value,
      status: document.getElementById('v-status').value,
      mileage: Number(document.getElementById('v-mileage').value),
      seats: Number(document.getElementById('v-seats').value)
    };
    try {
      if (editing) {
        await apiFetch(`/api/vehicles/${encodeURIComponent(editing._id)}`, { method: 'PUT', body: JSON.stringify(body) });
        showToast('Vehicle updated and price recalculated.', 'success');
      } else {
        await apiFetch('/api/vehicles', { method: 'POST', body: JSON.stringify(body) });
        showToast('Vehicle added.', 'success');
      }
      state.editingVehicleId = null;
      renderAdminVehicles(panel);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  const cancelBtn = document.getElementById('cancel-edit-vehicle');
  if (cancelBtn) cancelBtn.addEventListener('click', () => { state.editingVehicleId = null; renderAdminVehicles(panel); });

  panel.querySelectorAll('[data-edit-v]').forEach((btn) => {
    btn.addEventListener('click', () => { state.editingVehicleId = btn.dataset.editV; renderAdminVehicles(panel); });
  });

  panel.querySelectorAll('[data-del-v]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiFetch(`/api/vehicles/${encodeURIComponent(btn.dataset.delV)}`, { method: 'DELETE' });
        showToast('Vehicle deleted.', 'success');
        renderAdminVehicles(panel);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  panel.querySelectorAll('[data-upload-img]').forEach((input) => {
    input.addEventListener('change', async () => {
      const file = input.files[0];
      if (!file) return;
      const fd = new FormData();
      fd.append('image', file);
      try {
        await uploadWithProgress(`/api/vehicles/${encodeURIComponent(input.dataset.uploadImg)}/image`, fd);
        showToast('Vehicle image uploaded.', 'success');
        renderAdminVehicles(panel);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

async function renderAdminRentals(panel, statusFilter = '') {
  const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
  const rentals = await apiFetch(`/api/rentals${qs}`);
  const nextStates = {
    pending: ['approved', 'cancelled'],
    approved: ['active', 'cancelled'],
    active: ['completed'],
    completed: [],
    cancelled: []
  };

  panel.innerHTML = `
    <div class="admin-toolbar">
      <div class="field" style="min-width:200px">
        <label for="admin-rental-filter">Filter by status</label>
        <select id="admin-rental-filter">
          <option value="" ${statusFilter === '' ? 'selected' : ''}>All statuses</option>
          ${['pending', 'approved', 'active', 'completed', 'cancelled'].map((s) => `<option value="${s}" ${statusFilter === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
      </div>
      <span class="inline-note tabular">${rentals.length} rental${rentals.length === 1 ? '' : 's'}</span>
    </div>
    ${rentals.length ? `
    <div class="table-wrap">
      <table>
        <thead><tr><th>Customer</th><th>Vehicle</th><th>Dates</th><th>Total / Late</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          ${rentals.map((r) => `
            <tr>
              <td><strong>${esc(r.user?.name || '—')}</strong><br/><span class="inline-note">${esc(r.user?.email || '')}</span></td>
              <td>${esc(r.vehicle ? `${r.vehicle.brand} ${r.vehicle.model}` : 'Removed')}<br/><span class="inline-note tabular">${esc(r.vehicle?.regNumber || '')}</span></td>
              <td class="tabular">${esc(formatDate(r.startDate))} → ${esc(formatDate(r.endDate))}${r.returnDate ? `<br/><span class="inline-note">Returned: ${esc(formatDate(r.returnDate))}</span>` : ''}</td>
              <td class="tabular">${esc(formatINR(r.totalAmount))}<br/><span class="inline-note">Late: ${esc(formatINR(r.lateFee))}</span></td>
              <td><span class="status-text status-${esc(r.status)}">${esc(r.status)}</span></td>
              <td>
                <div class="table-actions">
                  <button type="button" class="btn btn-ghost btn-sm" data-admin-inv="${esc(r._id)}">Invoice</button>
                  ${(nextStates[r.status] || []).map((ns) => `
                    <button type="button" class="btn ${ns === 'cancelled' ? 'btn-danger' : 'btn-secondary'} btn-sm" data-set-status="${esc(r._id)}" data-next="${ns}" data-end="${esc(formatDate(r.endDate))}" data-rate="${esc(r.vehicle?.pricePerDay || 0)}">Mark ${ns}</button>
                  `).join('')}
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  ` : `<div class="empty-state"><h3>No rentals found</h3><p>Customer booking requests matching this filter will appear here.</p></div>`}
  `;

  document.getElementById('admin-rental-filter').addEventListener('change', (e) => {
    renderAdminRentals(panel, e.target.value);
  });

  panel.querySelectorAll('[data-admin-inv]').forEach((btn) => {
    btn.addEventListener('click', () => downloadProtectedFile(`/api/rentals/${encodeURIComponent(btn.dataset.adminInv)}/invoice`, `invoice-${btn.dataset.adminInv}.txt`));
  });

  panel.querySelectorAll('[data-set-status]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextStatus = btn.dataset.next;
      const rentalId = btn.dataset.setStatus;

      if (nextStatus === 'completed') {
        const rate = Number(btn.dataset.rate || 0);
        const endDateStr = btn.dataset.end;
        openModal('Complete Rental', (body) => {
          body.innerHTML = `
            <form id="complete-rental-form" class="form-stack">
              <p class="inline-note">Due date: <strong class="tabular">${esc(endDateStr)}</strong> · Late fee rule: 1.5x daily rate (${esc(formatINR(rate))}/day).</p>
              <div class="field">
                <label for="actual-return-date">Actual Return Date</label>
                <input class="input" id="actual-return-date" type="date" value="${todayInputDate()}" required />
              </div>
              <p class="inline-note" id="late-fee-preview"></p>
              <button type="submit" class="btn btn-primary">Confirm Completion</button>
            </form>
          `;
          const dateInput = body.querySelector('#actual-return-date');
          const preview = body.querySelector('#late-fee-preview');
          const updateLate = () => {
            const ret = new Date(dateInput.value);
            const end = new Date(endDateStr);
            if (!Number.isNaN(ret.getTime()) && !Number.isNaN(end.getTime()) && ret > end) {
              const lateDays = Math.ceil((ret - end) / (1000 * 60 * 60 * 24));
              const fee = Math.round(lateDays * rate * 1.5);
              preview.textContent = `Late by ${lateDays} day${lateDays === 1 ? '' : 's'} — estimated late fee: ${formatINR(fee)}`;
            } else {
              preview.textContent = 'Returned on time — no late fee.';
            }
          };
          dateInput.addEventListener('change', updateLate);
          updateLate();

          body.querySelector('#complete-rental-form').addEventListener('submit', async (ev) => {
            ev.preventDefault();
            try {
              await apiFetch(`/api/rentals/${encodeURIComponent(rentalId)}/status`, {
                method: 'PUT',
                body: JSON.stringify({ status: 'completed', returnDate: dateInput.value })
              });
              closeModal();
              showToast('Rental marked completed.', 'success');
              renderAdminRentals(panel, statusFilter);
            } catch (err) {
              showToast(err.message, 'error');
            }
          });
        });
        return;
      }

      try {
        await apiFetch(`/api/rentals/${encodeURIComponent(rentalId)}/status`, {
          method: 'PUT',
          body: JSON.stringify({ status: nextStatus })
        });
        showToast(`Rental marked ${nextStatus}.`, 'success');
        renderAdminRentals(panel, statusFilter);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

function openRejectLicenceModal(userId, userName, onDone) {
  const presets = [
    'Fake or invalid document',
    'Blurry or unreadable image',
    'Name does not match account',
    'Expired driving licence'
  ];

  openModal(`Reject Licence — ${userName}`, (body) => {
    body.innerHTML = `
      <form id="reject-licence-form" class="form-stack">
        <p class="inline-note">This will remove the uploaded file and notify <strong>${esc(userName)}</strong> that their licence was rejected so they can upload a valid one.</p>
        <div class="preset-list">
          ${presets.map((p) => `<button type="button" class="btn btn-ghost btn-sm" data-preset="${esc(p)}">${esc(p)}</button>`).join('')}
        </div>
        <div class="field">
          <label for="reject-reason-input">Rejection reason</label>
          <textarea id="reject-reason-input" maxlength="300" required placeholder="Explain why this licence was rejected...">Fake or invalid document</textarea>
        </div>
        <div class="table-actions" style="justify-content:flex-end">
          <button type="button" class="btn btn-ghost" id="reject-cancel-btn">Cancel</button>
          <button type="submit" class="btn btn-danger" id="reject-confirm-btn">Reject Licence</button>
        </div>
      </form>
    `;

    const reasonInput = body.querySelector('#reject-reason-input');
    body.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        reasonInput.value = btn.dataset.preset;
      });
    });

    body.querySelector('#reject-cancel-btn').addEventListener('click', closeModal);

    body.querySelector('#reject-licence-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const confirmBtn = body.querySelector('#reject-confirm-btn');
      confirmBtn.disabled = true;
      try {
        await apiFetch(`/api/users/${encodeURIComponent(userId)}/verify`, {
          method: 'PUT',
          body: JSON.stringify({
            isVerified: false,
            status: 'rejected',
            reason: reasonInput.value.trim()
          })
        });
        closeModal();
        showToast('Driving licence rejected and customer notified.', 'success');
        if (onDone) onDone();
      } catch (err) {
        showToast(err.message, 'error');
        confirmBtn.disabled = false;
      }
    });
  });
}

async function renderAdminUsers(panel) {
  const users = await apiFetch('/api/users');
  panel.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Licence</th><th>Verification</th><th>Actions</th></tr></thead>
        <tbody>
          ${users.map((u) => {
            const ls = u.licenceStatus || (u.isVerified ? 'approved' : (u.licenceFile ? 'pending' : 'none'));
            const statusClass = ls === 'approved' ? 'status-verified' : (ls === 'rejected' ? 'status-rejected' : (ls === 'pending' ? 'status-pending' : 'status-unverified'));
            const statusLabel = ls === 'approved' ? 'Approved' : (ls === 'rejected' ? 'Rejected' : (ls === 'pending' ? 'Pending' : 'Not uploaded'));
            return `
            <tr>
              <td><strong>${esc(u.name)}</strong></td>
              <td>${esc(u.email)}</td>
              <td>${esc(u.role)}</td>
              <td>${u.licenceFile ? `<button type="button" class="btn btn-ghost btn-sm" data-view-lic="${esc(u.id)}" data-name="${esc(u.name)}">View File</button>` : '<span class="inline-note">None</span>'}</td>
              <td>
                <span class="status-text ${statusClass}">${statusLabel}</span>
                ${ls === 'rejected' && u.licenceRejectionReason ? `<br/><span class="inline-note">${esc(u.licenceRejectionReason)}</span>` : ''}
              </td>
              <td>
                ${u.role === 'customer' ? `
                  <div class="table-actions">
                    ${u.licenceFile && !u.isVerified ? `<button type="button" class="btn btn-success btn-sm" data-verify="${esc(u.id)}" data-status="approved">Approve</button>` : ''}
                    ${u.licenceFile ? `<button type="button" class="btn btn-danger btn-sm" data-reject-lic="${esc(u.id)}" data-name="${esc(u.name)}">Reject</button>` : ''}
                    ${u.isVerified ? `<button type="button" class="btn btn-ghost btn-sm" data-verify="${esc(u.id)}" data-status="pending">Revoke</button>` : ''}
                    ${!u.licenceFile && !u.isVerified ? `<span class="inline-note">${ls === 'rejected' ? 'Awaiting re-upload' : 'No file yet'}</span>` : ''}
                  </div>
                ` : '<span class="inline-note">Admin</span>'}
              </td>
            </tr>
          `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;

  panel.querySelectorAll('[data-view-lic]').forEach((btn) => {
    btn.addEventListener('click', () => previewProtectedFile(`/api/users/${encodeURIComponent(btn.dataset.viewLic)}/licence`, `Licence — ${btn.dataset.name}`));
  });

  panel.querySelectorAll('[data-verify]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextStatus = btn.dataset.status;
      try {
        await apiFetch(`/api/users/${encodeURIComponent(btn.dataset.verify)}/verify`, {
          method: 'PUT',
          body: JSON.stringify({
            isVerified: nextStatus === 'approved',
            status: nextStatus
          })
        });
        showToast(nextStatus === 'approved' ? 'Driving licence approved.' : 'Verification revoked.', 'success');
        renderAdminUsers(panel);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  panel.querySelectorAll('[data-reject-lic]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openRejectLicenceModal(btn.dataset.rejectLic, btn.dataset.name, () => {
        renderAdminUsers(panel);
      });
    });
  });
}

async function renderAdminMaintenance(panel) {
  const [vehicles, records] = await Promise.all([apiFetch('/api/vehicles'), apiFetch('/api/maintenance')]);

  panel.innerHTML = `
    <div class="glass-panel">
      <h2 style="margin:0 0 16px;font-family:var(--font-display);font-size:1.2rem">Log Maintenance</h2>
      <form id="maint-form" class="form-stack">
        <div class="form-row-2">
          <div class="field"><label for="m-vehicle">Vehicle</label>
            <select id="m-vehicle" required>${vehicles.map((v) => `<option value="${esc(v._id)}">${esc(v.brand)} ${esc(v.model)} (${esc(v.regNumber)})</option>`).join('')}</select>
          </div>
          <div class="field"><label for="m-status">Status</label>
            <select id="m-status"><option value="scheduled">scheduled</option><option value="in-progress">in-progress</option><option value="completed">completed</option></select>
          </div>
        </div>
        <div class="form-row-2">
          <div class="field"><label for="m-cost">Cost (₹)</label><input class="input" id="m-cost" type="number" min="0" value="0" /></div>
          <div class="field"><label for="m-date">Service Date</label><input class="input" id="m-date" type="date" value="${todayInputDate()}" /></div>
        </div>
        <div class="field"><label for="m-desc">Description</label><input class="input" id="m-desc" required placeholder="Brake pad replacement and oil change" /></div>
        <button type="submit" class="btn btn-primary" ${vehicles.length ? '' : 'disabled'}>Save Record</button>
      </form>
    </div>

    <div class="table-wrap section-gap">
      <table>
        <thead><tr><th>Vehicle</th><th>Description</th><th>Cost</th><th>Date</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          ${records.map((m) => `
            <tr>
              <td>${esc(m.vehicle ? `${m.vehicle.brand} ${m.vehicle.model}` : 'Removed')}</td>
              <td>${esc(m.description)}</td>
              <td class="tabular">${esc(formatINR(m.cost))}</td>
              <td class="tabular">${esc(formatDate(m.serviceDate))}</td>
              <td><span class="status-text status-${esc(m.status)}">${esc(m.status)}</span></td>
              <td>
                <div class="table-actions">
                  ${m.status !== 'completed' ? `<button type="button" class="btn btn-secondary btn-sm" data-m-complete="${esc(m._id)}">Complete</button>` : ''}
                  <button type="button" class="btn btn-danger btn-sm" data-m-del="${esc(m._id)}">Delete</button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('maint-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/maintenance', {
        method: 'POST',
        body: JSON.stringify({
          vehicle: document.getElementById('m-vehicle').value,
          status: document.getElementById('m-status').value,
          cost: Number(document.getElementById('m-cost').value),
          serviceDate: document.getElementById('m-date').value,
          description: document.getElementById('m-desc').value.trim()
        })
      });
      showToast('Maintenance record saved.', 'success');
      renderAdminMaintenance(panel);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  panel.querySelectorAll('[data-m-complete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiFetch(`/api/maintenance/${encodeURIComponent(btn.dataset.mComplete)}`, { method: 'PUT', body: JSON.stringify({ status: 'completed' }) });
        showToast('Marked completed.', 'success');
        renderAdminMaintenance(panel);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  panel.querySelectorAll('[data-m-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiFetch(`/api/maintenance/${encodeURIComponent(btn.dataset.mDel)}`, { method: 'DELETE' });
        showToast('Record deleted.', 'success');
        renderAdminMaintenance(panel);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

async function renderAdminDamages(panel) {
  const [rentals, damages] = await Promise.all([apiFetch('/api/rentals'), apiFetch('/api/damages')]);

  panel.innerHTML = `
    <div class="glass-panel">
      <h2 style="margin:0 0 16px;font-family:var(--font-display);font-size:1.2rem">Report Damage</h2>
      <form id="damage-form" class="form-stack">
        <div class="form-row-2">
          <div class="field"><label for="d-rental">Rental</label>
            <select id="d-rental" required>${rentals.map((r) => `<option value="${esc(r._id)}">${esc(r.vehicle?.brand || '')} ${esc(r.vehicle?.model || '')} — ${esc(r.user?.name || '')} (${esc(r.status)})</option>`).join('')}</select>
          </div>
          <div class="field"><label for="d-fine">Fine (₹)</label><input class="input" id="d-fine" type="number" min="0" value="0" /></div>
        </div>
        <div class="field"><label for="d-desc">Description</label><input class="input" id="d-desc" required placeholder="Rear bumper scratch" /></div>
        <div class="field"><label for="d-photos">Photos (JPG/JPEG, max 2 MB each, up to 5)</label><input class="input" id="d-photos" type="file" accept=".jpg,.jpeg,image/jpeg" multiple /></div>
        <button type="submit" class="btn btn-primary" ${rentals.length ? '' : 'disabled'}>Save Report</button>
      </form>
    </div>

    <div class="table-wrap section-gap">
      <table>
        <thead><tr><th>Rental</th><th>Description</th><th>Fine</th><th>Photos</th><th>Actions</th></tr></thead>
        <tbody>
          ${damages.map((d) => `
            <tr>
              <td>${esc(d.rental?.vehicle ? `${d.rental.vehicle.brand} ${d.rental.vehicle.model}` : 'Rental')}<br/><span class="inline-note">${esc(d.rental?.user?.name || '')}</span></td>
              <td>${esc(d.description)}</td>
              <td class="tabular">${esc(formatINR(d.fine))}</td>
              <td>
                <div class="table-actions">
                  ${(d.photos || []).map((p, i) => `<button type="button" class="btn btn-ghost btn-sm" data-d-photo="/api/damages/${encodeURIComponent(d._id)}/photos/${encodeURIComponent(p)}">Photo ${i + 1}</button>`).join('') || '<span class="inline-note">None</span>'}
                </div>
              </td>
              <td><button type="button" class="btn btn-danger btn-sm" data-d-del="${esc(d._id)}">Delete</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('damage-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append('rental', document.getElementById('d-rental').value);
    fd.append('fine', document.getElementById('d-fine').value || '0');
    fd.append('description', document.getElementById('d-desc').value.trim());
    const files = document.getElementById('d-photos').files;
    for (const file of files) fd.append('photos', file);

    try {
      await uploadWithProgress('/api/damages', fd);
      showToast('Damage report saved.', 'success');
      renderAdminDamages(panel);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  panel.querySelectorAll('[data-d-photo]').forEach((btn) => {
    btn.addEventListener('click', () => previewProtectedFile(btn.dataset.dPhoto, 'Damage Photo'));
  });

  panel.querySelectorAll('[data-d-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiFetch(`/api/damages/${encodeURIComponent(btn.dataset.dDel)}`, { method: 'DELETE' });
        showToast('Damage report deleted.', 'success');
        renderAdminDamages(panel);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

/* ---------- Router ---------- */
function router() {
  const main = document.getElementById('main');
  const rawHash = location.hash || '#/';
  const [routePath, queryString] = rawHash.slice(1).split('?');
  const path = routePath || '/';

  document.getElementById('primary-nav').classList.remove('open');
  document.getElementById('menu-toggle').setAttribute('aria-expanded', 'false');
  updateNav();

  if (path === '/') {
    renderLanding(main);
  } else if (path === '/auth') {
    renderAuth(main);
  } else if (path === '/vehicles') {
    renderVehicles(main, queryString);
  } else if (path.startsWith('/vehicles/')) {
    const id = path.split('/')[2];
    renderVehicleDetail(main, id);
  } else if (path === '/my-rentals') {
    renderMyRentals(main);
  } else if (path === '/admin-auth') {
    renderAdminAuth(main);
  } else if (path === '/admin') {
    renderAdmin(main);
  } else {
    renderLanding(main);
  }

  window.scrollTo({ top: 0 });
}

document.getElementById('nav-logout-btn').addEventListener('click', () => {
  state.token = null;
  state.user = null;
  updateNav();
  showToast('Signed out.', 'info');
  location.hash = '#/';
});

document.getElementById('menu-toggle').addEventListener('click', () => {
  const nav = document.getElementById('primary-nav');
  const open = nav.classList.toggle('open');
  document.getElementById('menu-toggle').setAttribute('aria-expanded', String(open));
});

document.getElementById('modal-close').addEventListener('click', closeModal);
document.getElementById('modal-backdrop').addEventListener('click', (e) => {
  if (e.target.id === 'modal-backdrop') closeModal();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
});

window.addEventListener('hashchange', router);
window.addEventListener('DOMContentLoaded', router);
