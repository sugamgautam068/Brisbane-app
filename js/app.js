/* =====================================================================
   app.js — App shell: routing, rendering, and event wiring.
   Hash-based router keeps this a true static single-page app.
   ===================================================================== */

const App = (() => {
  const viewEl = () => document.getElementById('view');
  const modalRoot = () => document.getElementById('modal-root');
  const ALL_TAGS = ['mountain', 'beach', 'culture', 'history', 'adventure', 'relaxation', 'city', 'family', 'luxury', 'budget', 'honeymoon', 'trekking', 'nature', 'scenic', 'desert'];

  /* ---------------------------- helpers ---------------------------- */
  function esc(str) {
    const d = document.createElement('div'); d.textContent = str ?? ''; return d.innerHTML;
  }
  function fmtDate(d) { return d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'; }
  function stars(rating) {
    const full = Math.round(rating);
    return '★'.repeat(full) + '☆'.repeat(5 - full);
  }
  function requireLoginOr(action) {
    const user = Auth.currentUser();
    if (!user) { openAuthModal('login'); Notifications.toast('Please sign in first.', 'warning'); return null; }
    return user;
  }

  /* ---------------------------- image fallback helper ----------------------------
     Real listing photos are hotlinked from Wikimedia Commons. If a URL ever
     fails to load (offline, renamed file, rate-limited host), this swaps the
     broken <img> for a div showing the listing's original emoji instead of a
     broken-image icon. Exposed on window so it can be called from inline
     onerror="" attributes in the template strings below. */
  window.handleCardImgError = function (imgEl, emoji) {
    const div = document.createElement('div');
    div.className = 'card__media-emoji';
    div.textContent = emoji || '🧭';
    imgEl.replaceWith(div);
  };

  /* Fades an image in once it has actually decoded, instead of popping in
     the instant the network response lands. Shared by listing cards,
     destination spotlight cards, and small thumbnails. */
  window.handleCardImgLoad = function (imgEl) {
    imgEl.classList.add('is-loaded');
  };

  /* ---------------------------- scroll-reveal ----------------------------
     Lightweight IntersectionObserver-driven fade/slide-in for grids of
     cards. Cards are pre-tagged with a `.reveal` class and an inline
     transition-delay (set per-card for a gentle cascade); this just flips
     `.in-view` the first time each one enters the viewport. */
  function revealOnScroll(container) {
    if (!container) return;
    const items = container.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) {
      items.forEach(el => el.classList.add('in-view'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    items.forEach(el => io.observe(el));
  }

  /* ---------------------------- router ---------------------------- */
  const routes = {
    '/home': renderHome,
    '/search': renderSearch,
    '/recommendations': renderRecommendations,
    '/itineraries': renderItineraries,
    '/bookings': renderBookings,
    '/favorites': renderFavorites,
    '/compare': renderCompare,
    '/budget': renderBudget,
    '/map': renderMap,
  };

  function currentPath() {
    const hash = location.hash.replace('#', '').split('?')[0];
    return hash && routes[hash] ? hash : '/home';
  }

  function currentQuery() {
    const q = location.hash.split('?')[1];
    return new URLSearchParams(q || '');
  }

  function navigate() {
    const path = currentPath();
    document.querySelectorAll('.mainnav a').forEach(a => a.classList.toggle('active', a.dataset.route === path));
    viewEl().innerHTML = '';
    routes[path]();
    renderCompareBar();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------------------------- topbar / auth slot ---------------------------- */
  function renderAuthSlot() {
    const slot = document.getElementById('auth-slot');
    const user = Auth.currentUser();
    if (!user) {
      slot.innerHTML = `<button class="btn btn-outline btn-sm" id="btn-login">Log in</button>
                         <button class="btn btn-primary btn-sm" id="btn-signup">Sign up</button>`;
      slot.querySelector('#btn-login').onclick = () => openAuthModal('login');
      slot.querySelector('#btn-signup').onclick = () => openAuthModal('register');
    } else {
      const initials = user.name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();
      slot.innerHTML = `<span class="small muted" style="margin-right:2px;">Hi, ${esc(user.name.split(' ')[0])}</span>
                         <div class="avatar" title="${esc(user.name)}">${initials}</div>
                         <button class="btn btn-outline btn-sm" id="btn-logout">Log out</button>`;
      slot.querySelector('#btn-logout').onclick = () => {
        Auth.logout();
        Notifications.toast('Logged out.', 'info');
        renderAuthSlot(); renderNotifBadge(); navigate();
      };
    }
  }

  function renderNotifBadge() {
    const user = Auth.currentUser();
    const badge = document.getElementById('notif-badge');
    if (!user) { badge.hidden = true; return; }
    const n = Notifications.unreadCount(user.id);
    badge.hidden = n === 0;
    badge.textContent = n;
  }

  /* ---------------------------- notification drawer ---------------------------- */
  function renderNotifDrawer() {
    const user = Auth.currentUser();
    const list = document.getElementById('notif-list');
    if (!user) { list.innerHTML = `<div class="center-empty">Sign in to see your notifications.</div>`; return; }
    const items = Notifications.listFor(user.id);
    if (!items.length) { list.innerHTML = `<div class="center-empty">No notifications yet.</div>`; return; }
    list.innerHTML = items.map(n => `
      <div class="notif-item ${n.read ? '' : 'unread'}">
        <div>${esc(n.message)}</div>
        <div class="notif-time">${new Date(n.createdAt).toLocaleString()}</div>
      </div>`).join('');
  }

  function wireDrawer() {
    const drawer = document.getElementById('notif-drawer');
    const backdrop = document.getElementById('drawer-backdrop');
    const open = () => { renderNotifDrawer(); drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false'); backdrop.hidden = false; };
    const close = () => { drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); backdrop.hidden = true; };
    document.getElementById('notif-btn').onclick = open;
    document.getElementById('notif-close').onclick = close;
    backdrop.onclick = close;
    document.getElementById('notif-mark-all').onclick = () => {
      const user = Auth.currentUser();
      if (user) { Notifications.markAllRead(user.id); renderNotifDrawer(); renderNotifBadge(); }
    };
  }

  /* ---------------------------- auth modal ---------------------------- */
  function openAuthModal(mode = 'login') {
    modalRoot().innerHTML = `
      <div class="modal-backdrop" id="auth-backdrop">
        <div class="modal" role="dialog" aria-modal="true">
          <div class="modal__head"><h3>Welcome to Waypoint</h3><button class="modal__close" id="auth-close">✕</button></div>
          <div class="tabs">
            <button data-tab="login" class="${mode === 'login' ? 'active' : ''}">Log in</button>
            <button data-tab="register" class="${mode === 'register' ? 'active' : ''}">Sign up</button>
          </div>
          <div id="auth-body"></div>
        </div>
      </div>`;
    document.getElementById('auth-backdrop').onclick = (e) => { if (e.target.id === 'auth-backdrop') modalRoot().innerHTML = ''; };
    document.getElementById('auth-close').onclick = () => modalRoot().innerHTML = '';
    modalRoot().querySelectorAll('.tabs button').forEach(btn => {
      btn.onclick = () => {
        modalRoot().querySelectorAll('.tabs button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        renderAuthBody(btn.dataset.tab);
      };
    });
    renderAuthBody(mode);
  }

  function renderAuthBody(mode) {
    const body = document.getElementById('auth-body');
    if (mode === 'login') {
      body.innerHTML = `
        <form id="login-form">
          <div class="field"><label>Email</label><input type="email" name="email" required placeholder="demo@stis.travel" /></div>
          <div class="field"><label>Password</label><input type="password" name="password" required placeholder="Demo1234!" /></div>
          <div class="error-text" id="login-error" hidden></div>
          <button class="btn btn-primary btn-block" type="submit">Log in</button>
          <p class="small muted" style="margin-top:12px;">Try the demo account: <b>demo@stis.travel</b> / <b>Demo1234!</b></p>
        </form>`;
      document.getElementById('login-form').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const errEl = document.getElementById('login-error');
        errEl.hidden = true;
        try {
          await Auth.login({ email: fd.get('email'), password: fd.get('password') });
          modalRoot().innerHTML = '';
          Notifications.toast('Welcome back!', 'success');
          renderAuthSlot(); renderNotifBadge(); navigate();
        } catch (err) { errEl.textContent = err.message; errEl.hidden = false; }
      };
    } else {
      body.innerHTML = `
        <form id="register-form">
          <div class="field"><label>Full name</label><input type="text" name="name" required /></div>
          <div class="field"><label>Email</label><input type="email" name="email" required /></div>
          <div class="field"><label>Password</label><input type="password" name="password" required minlength="8" />
            <span class="hint">At least 8 characters.</span></div>
          <div class="field">
            <label>Travel interests</label>
            <div class="chip-select" id="pref-chips">
              ${ALL_TAGS.map(t => `<button type="button" class="chip" data-tag="${t}">${t}</button>`).join('')}
            </div>
            <span class="hint">Used by the recommendation engine — pick a few.</span>
          </div>
          <div class="error-text" id="register-error" hidden></div>
          <button class="btn btn-primary btn-block" type="submit">Create account</button>
        </form>`;
      const selected = new Set();
      body.querySelectorAll('#pref-chips .chip').forEach(chip => {
        chip.onclick = () => { chip.classList.toggle('active'); selected.has(chip.dataset.tag) ? selected.delete(chip.dataset.tag) : selected.add(chip.dataset.tag); };
      });
      document.getElementById('register-form').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const errEl = document.getElementById('register-error');
        errEl.hidden = true;
        try {
          await Auth.register({ name: fd.get('name'), email: fd.get('email'), password: fd.get('password'), preferences: [...selected] });
          modalRoot().innerHTML = '';
          Notifications.toast('Account created — you are logged in.', 'success');
          renderAuthSlot(); renderNotifBadge(); navigate();
        } catch (err) { errEl.textContent = err.message; errEl.hidden = false; }
      };
    }
  }

  /* ---------------------------- listing card + detail modal ---------------------------- */
  function listingCard(listing, opts = {}) {
    const why = listing._why ? `<div class="why-tag">✨ ${esc(listing._why)}</div>` : '';
    const emoji = listing.imgFallback || '🧭';
    const media = listing.img
      ? `<img src="${esc(listing.img)}" alt="${esc(listing.imgAlt || listing.name)}" loading="lazy"
           onload="window.handleCardImgLoad(this)"
           onerror="window.handleCardImgError(this, '${emoji}')">`
      : `<div class="card__media-emoji">${emoji}</div>`;
    const delay = Math.min(opts.index || 0, 8) * 60;
    const isFav = Favorites.isFavorite(listing.id);
    const isCmp = Compare.isSelected(listing.id);

    return `
      <div class="card reveal" style="transition-delay:${delay}ms" data-listing="${listing.id}">
        <div class="card__media">
          ${media}
          <span class="card__badge">${esc(listing.type)}</span>
          <button class="card__fav ${isFav ? 'active' : ''}" data-fav-toggle="${listing.id}"
            aria-label="${isFav ? 'Remove from saved' : 'Save to wishlist'}" title="${isFav ? 'Saved' : 'Save'}">${isFav ? '♥' : '♡'}</button>
          <span class="card__rating-badge">★ ${listing.rating}</span>
          <label class="card__compare ${isCmp ? 'active' : ''}">
            <input type="checkbox" data-cmp-toggle="${listing.id}" ${isCmp ? 'checked' : ''} />
            Compare
          </label>
        </div>
        <div class="card__body">
          ${why}
          <div class="card__title">${esc(listing.name)}</div>
          <div class="card__loc">📍 ${esc(listing.location)}</div>
          <p class="card__desc">${esc(listing.desc)}</p>
          <div class="row"><span class="stars">${stars(listing.rating)}</span><span class="small muted">${listing.rating} (${listing.reviewCount})</span></div>
          <div class="card__foot">
            <span class="price">$${listing.basePrice}<small> ${listing.type === 'hotel' ? '/ night' : '/ person'}</small></span>
            <button class="btn btn-primary btn-sm" data-open="${listing.id}">View</button>
          </div>
        </div>
      </div>`;
  }

  /** Renders a grid of listing cards, tagging each with a stagger index. */
  function listingGrid(listings) {
    return listings.map((l, i) => listingCard(l, { index: i })).join('');
  }

  /* ---------------------------- destination spotlight card ---------------------------- */
  function destinationCard(dest, index = 0) {
    const emoji = dest.imgFallback || '🧭';
    const media = dest.img
      ? `<img src="${esc(dest.img)}" alt="${esc(dest.imgAlt || dest.name)}" loading="lazy"
           onload="window.handleCardImgLoad(this)"
           onerror="window.handleCardImgError(this, '${emoji}')">`
      : `<div class="card__media-emoji">${emoji}</div>`;
    const delay = Math.min(index, 8) * 60;
    return `
      <div class="dest-card reveal" style="transition-delay:${delay}ms" data-dest="${esc(dest.name)}">
        ${media}
        <div class="dest-card__body">
          <div class="dest-card__name">${esc(dest.name)}</div>
          <div class="dest-card__meta">${dest.listingCount} stay${dest.listingCount === 1 ? '' : 's'} & tours · from $${dest.fromPrice}</div>
        </div>
      </div>`;
  }

  function wireDestinationCards(container) {
    container.querySelectorAll('[data-dest]').forEach(el => {
      el.onclick = () => { location.hash = '#/search?location=' + encodeURIComponent(el.dataset.dest); };
    });
  }

  function wireListingCards(container) {
    if (!container) return;
    container.querySelectorAll('[data-open]').forEach(btn => {
      btn.onclick = () => openListingModal(btn.dataset.open);
    });
    container.querySelectorAll('[data-fav-toggle]').forEach(btn => {
      btn.onclick = () => {
        const nowSaved = Favorites.toggle(btn.dataset.favToggle);
        btn.classList.toggle('active', nowSaved);
        btn.textContent = nowSaved ? '♥' : '♡';
        btn.setAttribute('aria-label', nowSaved ? 'Remove from saved' : 'Save to wishlist');
        Notifications.toast(nowSaved ? 'Saved to your wishlist.' : 'Removed from wishlist.', 'info');
        if (currentPath() === '/favorites') renderFavorites();
      };
    });
    container.querySelectorAll('[data-cmp-toggle]').forEach(input => {
      input.onchange = () => {
        const result = Compare.toggle(input.dataset.cmpToggle);
        if (!result.ok) {
          input.checked = false;
          Notifications.toast(result.reason, 'warning');
          return;
        }
        input.closest('.card__compare').classList.toggle('active', input.checked);
        renderCompareBar();
        if (currentPath() === '/compare') renderCompare();
      };
    });
  }

  /* ---------------------------- persistent compare bar ---------------------------- */
  function renderCompareBar() {
    const bar = document.getElementById('compare-bar');
    if (!bar) return;
    const items = Compare.all();
    if (!items.length) { bar.hidden = true; bar.innerHTML = ''; return; }
    bar.hidden = false;
    bar.innerHTML = `
      <div class="compare-bar__items">
        ${items.map(l => `<span class="compare-bar__chip">${esc(l.name)}</span>`).join('')}
        <span class="small muted">${items.length}/${Compare.MAX} selected</span>
      </div>
      <div class="row">
        <button class="btn btn-outline btn-sm" id="compare-bar-clear">Clear</button>
        <button class="btn btn-primary btn-sm" id="compare-bar-go" ${items.length < 2 ? 'disabled' : ''}>Compare now</button>
      </div>`;
    document.getElementById('compare-bar-clear').onclick = () => { Compare.clear(); renderCompareBar(); if (currentPath() === '/compare') renderCompare(); else navigate(); };
    document.getElementById('compare-bar-go').onclick = () => { location.hash = '#/compare'; };
  }

  function openListingModal(listingId) {
    const listing = DB.getById('listings', listingId);
    if (!listing) return;
    const reviews = Reviews.listFor(listingId);
    const emoji = listing.imgFallback || '🧭';
    const heroImg = listing.img
      ? `<div class="card__media" style="height:200px;border-radius:12px;margin-bottom:14px;overflow:hidden;">
           <img src="${esc(listing.img)}" alt="${esc(listing.imgAlt || listing.name)}"
                style="width:100%;height:100%;object-fit:cover;"
                onerror="window.handleCardImgError(this, '${emoji}')">
         </div>`
      : '';

    modalRoot().innerHTML = `
      <div class="modal-backdrop" id="listing-backdrop">
        <div class="modal modal--wide" role="dialog" aria-modal="true">
          <div class="modal__head">
            <h3>${esc(listing.name)}</h3>
            <div class="row" style="gap:6px;">
              <button class="card__fav ${Favorites.isFavorite(listing.id) ? 'active' : ''}" data-fav-toggle="${listing.id}" style="position:static;" title="Save">${Favorites.isFavorite(listing.id) ? '♥' : '♡'}</button>
              <button class="modal__close" id="listing-close">✕</button>
            </div>
          </div>
          ${heroImg}
          <div class="row" style="margin-bottom:10px;">
            <span class="pill">${listing.type}</span>
            <span class="small muted">📍 ${esc(listing.location)}</span>
            <span class="stars">${stars(listing.rating)}</span>
            <span class="small muted">${listing.rating} · ${listing.reviewCount} reviews</span>
          </div>
          <p>${esc(listing.desc)}</p>
          <div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:10px;">
            ${listing.tags.map(t => `<span class="pill">${t}</span>`).join('')}
          </div>
          <div class="divider"></div>
          <h4>Book this ${listing.type}</h4>
          <form id="booking-form">
            <div class="row" style="flex-wrap:wrap;">
              <div class="field" style="flex:1;min-width:130px;"><label>Start date</label><input type="date" name="startDate" required /></div>
              ${listing.type === 'hotel' ? `<div class="field" style="flex:1;min-width:130px;"><label>End date</label><input type="date" name="endDate" required /></div>` : ''}
              <div class="field" style="flex:1;min-width:110px;"><label>Guests</label><input type="number" name="guests" min="1" value="1" required /></div>
            </div>
            <div class="error-text" id="booking-error" hidden></div>
            <button class="btn btn-primary" type="submit">Reserve — $${listing.basePrice}${listing.type === 'hotel' ? '/night' : '/person'}</button>
          </form>
          <div class="divider"></div>
          <h4>Reviews</h4>
          <div id="review-list" class="stack" style="margin-bottom:14px;">
            ${reviews.length ? reviews.map(r => `
              <div class="stop"><div class="row spread"><span class="stars">${stars(r.rating)}</span><span class="small muted">${new Date(r.createdAt).toLocaleDateString()}</span></div>
              <div class="small">${esc(r.comment)}</div></div>`).join('') : '<p class="small muted">No reviews yet — be the first.</p>'}
          </div>
          <form id="review-form">
            <div class="field"><label>Your rating</label>
              <select name="rating"><option value="5">★★★★★ Excellent</option><option value="4">★★★★☆ Good</option><option value="3">★★★☆☆ Okay</option><option value="2">★★☆☆☆ Poor</option><option value="1">★☆☆☆☆ Terrible</option></select>
            </div>
            <div class="field"><label>Comment</label><textarea name="comment" placeholder="Share your experience..." required></textarea></div>
            <div class="error-text" id="review-error" hidden></div>
            <button class="btn btn-secondary" type="submit">Submit review</button>
          </form>
        </div>
      </div>`;

    document.getElementById('listing-backdrop').onclick = (e) => { if (e.target.id === 'listing-backdrop') modalRoot().innerHTML = ''; };
    document.getElementById('listing-close').onclick = () => modalRoot().innerHTML = '';
    document.querySelectorAll('[data-fav-toggle]').forEach(btn => {
      btn.onclick = () => {
        const nowSaved = Favorites.toggle(btn.dataset.favToggle);
        btn.classList.toggle('active', nowSaved);
        btn.textContent = nowSaved ? '♥' : '♡';
        Notifications.toast(nowSaved ? 'Saved to your wishlist.' : 'Removed from wishlist.', 'info');
      };
    });

    document.getElementById('booking-form').onsubmit = (e) => {
      e.preventDefault();
      const user = requireLoginOr(); if (!user) return;
      const fd = new FormData(e.target);
      const errEl = document.getElementById('booking-error');
      errEl.hidden = true;
      try {
        const booking = Bookings.create({
          userId: user.id, listingId: listing.id,
          startDate: fd.get('startDate'), endDate: fd.get('endDate') || fd.get('startDate'),
          guests: Number(fd.get('guests'))
        });
        modalRoot().innerHTML = '';
        renderNotifBadge();
        Notifications.toast('Booking created — complete payment in Bookings.', 'success');
        location.hash = '#/bookings';
        navigate();
        setTimeout(() => openPaymentModal(booking.id), 200);
      } catch (err) { errEl.textContent = err.message; errEl.hidden = false; }
    };

    document.getElementById('review-form').onsubmit = (e) => {
      e.preventDefault();
      const user = requireLoginOr(); if (!user) return;
      const fd = new FormData(e.target);
      const errEl = document.getElementById('review-error');
      errEl.hidden = true;
      try {
        Reviews.submit({ userId: user.id, listingId: listing.id, rating: fd.get('rating'), comment: fd.get('comment') });
        Notifications.toast('Review submitted. Thank you!', 'success');
        openListingModal(listing.id); // re-render with new review
      } catch (err) { errEl.textContent = err.message; errEl.hidden = false; }
    };
  }

  /* ---------------------------- payment modal ---------------------------- */
  function openPaymentModal(bookingId) {
    const booking = DB.getById('bookings', bookingId);
    if (!booking) return;
    modalRoot().innerHTML = `
      <div class="modal-backdrop" id="pay-backdrop">
        <div class="modal" role="dialog" aria-modal="true">
          <div class="modal__head"><h3>Payment</h3><button class="modal__close" id="pay-close">✕</button></div>
          <p class="small">Paying for <b>${esc(booking.listingName)}</b> — total <b>$${booking.total.toFixed(2)}</b></p>
          <div class="tabs">
            <button data-method="card" class="active">Card</button>
            <button data-method="wallet">Digital wallet</button>
          </div>
          <form id="pay-form">
            <div id="card-fields">
              <div class="field"><label>Name on card</label><input type="text" name="cardName" required /></div>
              <div class="field"><label>Card number</label><input type="text" name="cardNumber" placeholder="4242 4242 4242 4242" required /></div>
              <div class="row">
                <div class="field" style="flex:1;"><label>Expiry (MM/YY)</label><input type="text" name="expiry" placeholder="12/29" required /></div>
                <div class="field" style="flex:1;"><label>CVC</label><input type="text" name="cvc" placeholder="123" required /></div>
              </div>
            </div>
            <div class="error-text" id="pay-error" hidden></div>
            <button class="btn btn-primary btn-block" type="submit" id="pay-submit">Pay $${booking.total.toFixed(2)}</button>
            <p class="hint" style="margin-top:10px;">Demo gateway — try card 4242 4242 4242 4242, any future expiry, any CVC.</p>
          </form>
        </div>
      </div>`;
    document.getElementById('pay-close').onclick = () => modalRoot().innerHTML = '';
    document.getElementById('pay-backdrop').onclick = (e) => { if (e.target.id === 'pay-backdrop') modalRoot().innerHTML = ''; };

    let method = 'card';
    modalRoot().querySelectorAll('.tabs button').forEach(btn => {
      btn.onclick = () => {
        modalRoot().querySelectorAll('.tabs button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        method = btn.dataset.method;
        document.getElementById('card-fields').style.display = method === 'card' ? 'block' : 'none';
      };
    });

    document.getElementById('pay-form').onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const errEl = document.getElementById('pay-error');
      const submitBtn = document.getElementById('pay-submit');
      errEl.hidden = true;
      submitBtn.disabled = true; submitBtn.textContent = 'Processing…';
      Payments.process({
        bookingId, method,
        cardName: fd.get('cardName'), cardNumber: fd.get('cardNumber'),
        expiry: fd.get('expiry'), cvc: fd.get('cvc')
      }).then(() => {
        modalRoot().innerHTML = '';
        Notifications.toast('Payment succeeded — booking confirmed!', 'success');
        renderNotifBadge();
        navigate();
      }).catch(err => {
        errEl.textContent = err.message; errEl.hidden = false;
        submitBtn.disabled = false; submitBtn.textContent = `Pay $${booking.total.toFixed(2)}`;
      });
    };
  }

  /* ---------------------------- HOME ---------------------------- */
  function renderHome() {
    const user = Auth.currentUser();
    const featured = DB.all('listings').slice(0, 3);
    const recs = user ? Recommendations.forUser(user, { limit: 3 }) : [];
    const destinations = [...DB.all('destinations')]
      .sort((a, b) => b.listingCount - a.listingCount)
      .slice(0, 6);

    viewEl().innerHTML = `
      <section class="hero">
        <div class="hero__eyebrow">Smart Tourism Information System</div>
        <h1>Plan, book, and travel — guided by data, not guesswork.</h1>
        <p>Search hotels and tours, get AI-ranked recommendations tuned to your interests, build a day-by-day itinerary, and pay securely — all in one place.</p>
        <div class="row" style="margin-top:20px;">
          <button class="btn btn-primary" id="hero-search">Start searching</button>
          ${!user ? `<button class="btn btn-outline" id="hero-signup" style="border-color:rgba(255,255,255,0.4);color:#fff;">Create free account</button>` : ''}
        </div>
      </section>

      ${destinations.length ? `
      <div class="section-head"><h2>Explore destinations</h2><span class="sub">Browse by place, then narrow down with search</span></div>
      <div class="grid" id="home-destinations">${destinations.map((d, i) => destinationCard(d, i)).join('')}</div>
      <div class="divider"></div>` : ''}

      ${user ? `
      <div class="section-head"><h2>Recommended for you</h2><span class="sub">Ranked by your interests, ratings & season</span></div>
      <div class="grid" id="home-recs">${listingGrid(recs) || '<p class="muted">Book or review something to sharpen your recommendations.</p>'}</div>
      <div class="divider"></div>` : ''}

      <div class="section-head"><h2>Popular right now</h2><span class="sub">Top-rated across the catalog</span></div>
      <div class="grid" id="home-featured">${listingGrid(featured)}</div>
    `;

    document.getElementById('hero-search').onclick = () => { location.hash = '#/search'; };
    const su = document.getElementById('hero-signup');
    if (su) su.onclick = () => openAuthModal('register');
    const destGrid = document.getElementById('home-destinations');
    if (destGrid) { wireDestinationCards(destGrid); revealOnScroll(destGrid); }
    wireListingCards(document.getElementById('home-featured'));
    revealOnScroll(document.getElementById('home-featured'));
    if (user) { wireListingCards(document.getElementById('home-recs')); revealOnScroll(document.getElementById('home-recs')); }
  }

  /* ---------------------------- SEARCH ---------------------------- */
  function renderSearch() {
    const locations = Search.allLocations();
    const params = currentQuery();
    const presetLocation = params.get('location') || 'all';
    const presetQ = params.get('q') || '';

    viewEl().innerHTML = `
      <div class="section-head"><h2>Search hotels, tours & packages</h2></div>
      <form class="filter-bar" id="search-form">
        <div class="field"><label>Keyword</label><input type="text" name="q" placeholder="beach, trekking, Bali…" value="${esc(presetQ)}" /></div>
        <div class="field"><label>Type</label>
          <select name="type"><option value="all">All types</option><option value="hotel">Hotels</option><option value="tour">Tours</option><option value="package">Packages</option></select>
        </div>
        <div class="field"><label>Destination</label>
          <select name="location"><option value="all">Anywhere</option>${locations.map(l => `<option value="${esc(l)}" ${l === presetLocation ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Max price</label><input type="number" name="maxPrice" placeholder="No limit" min="0" /></div>
        <div class="field"><label>Min rating</label>
          <select name="minRating"><option value="0">Any</option><option value="4">4★ & up</option><option value="4.5">4.5★ & up</option></select>
        </div>
        <div class="field"><label>Sort by</label>
          <select name="sort"><option value="relevance">Relevance</option><option value="price_low">Price: low to high</option><option value="price_high">Price: high to low</option><option value="rating">Rating</option></select>
        </div>
        <button class="btn btn-primary" type="submit">Search</button>
      </form>
      <div class="section-head"><span class="sub" id="result-count"></span></div>
      <div class="grid" id="search-results"></div>
    `;

    function runSearch() {
      const fd = new FormData(document.getElementById('search-form'));
      const results = Search.run({
        q: fd.get('q') || '', type: fd.get('type'), location: fd.get('location'),
        maxPrice: fd.get('maxPrice') ? Number(fd.get('maxPrice')) : Infinity,
        minRating: Number(fd.get('minRating')), sort: fd.get('sort')
      });
      document.getElementById('result-count').textContent = `${results.length} result${results.length === 1 ? '' : 's'}`;
      const grid = document.getElementById('search-results');
      grid.innerHTML = results.length ? listingGrid(results) : `<div class="center-empty">No matches. Try widening your filters.</div>`;
      wireListingCards(grid);
      revealOnScroll(grid);
    }

    document.getElementById('search-form').onsubmit = (e) => { e.preventDefault(); runSearch(); };
    runSearch();
  }

  /* ---------------------------- RECOMMENDATIONS ---------------------------- */
  function renderRecommendations() {
    const user = Auth.currentUser();
    if (!user) {
      viewEl().innerHTML = `<div class="center-empty"><h3>Sign in for personalised picks</h3><p>Create an account and tell us your interests — our engine blends your preferences, booking history and ratings from other travellers.</p><button class="btn btn-primary" id="rec-login">Log in / Sign up</button></div>`;
      document.getElementById('rec-login').onclick = () => openAuthModal('login');
      return;
    }
    const weights = Recommendations.inferInterestWeights(user);
    const topInterests = Object.entries(weights).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t]) => t);
    const recs = Recommendations.forUser(user, { limit: 9 });

    viewEl().innerHTML = `
      <div class="section-head">
        <h2>For You</h2>
        <span class="sub">Season: ${Recommendations.currentSeason()}</span>
      </div>
      <p class="small muted">Blending content-based interest matching, social proof from other travellers' ratings, and seasonal context.
      ${topInterests.length ? `Currently weighted toward: ${topInterests.map(t => `<span class="pill">${t}</span>`).join(' ')}` : 'Update your interests to sharpen this.'}</p>
      <div class="grid" id="rec-grid" style="margin-top:16px;">${listingGrid(recs)}</div>
      <div class="divider"></div>
      <h4>Update your interests</h4>
      <div class="chip-select" id="pref-chips-page">
        ${ALL_TAGS.map(t => `<button type="button" class="chip ${((user.preferences || []).includes(t)) ? 'active' : ''}" data-tag="${t}">${t}</button>`).join('')}
      </div>
      <button class="btn btn-secondary" id="save-prefs" style="margin-top:12px;">Save interests</button>
    `;
    wireListingCards(document.getElementById('rec-grid'));
    revealOnScroll(document.getElementById('rec-grid'));

    const selected = new Set(user.preferences || []);
    document.querySelectorAll('#pref-chips-page .chip').forEach(chip => {
      chip.onclick = () => { chip.classList.toggle('active'); selected.has(chip.dataset.tag) ? selected.delete(chip.dataset.tag) : selected.add(chip.dataset.tag); };
    });
    document.getElementById('save-prefs').onclick = () => {
      Auth.updatePreferences(user.id, [...selected]);
      Notifications.toast('Interests updated — recommendations refreshed.', 'success');
      renderRecommendations();
    };
  }

  /* ---------------------------- ITINERARIES ---------------------------- */
  function renderItineraries() {
    const user = Auth.currentUser();
    if (!user) {
      viewEl().innerHTML = `<div class="center-empty"><h3>Sign in to plan your trip</h3><p>Build a day-by-day itinerary and pin your bookings to the schedule.</p><button class="btn btn-primary" id="itin-login">Log in / Sign up</button></div>`;
      document.getElementById('itin-login').onclick = () => openAuthModal('login');
      return;
    }
    const itineraries = Itineraries.listFor(user.id);
    viewEl().innerHTML = `
      <div class="section-head">
        <h2>Your itineraries</h2>
        <button class="btn btn-primary btn-sm" id="new-itin">+ New itinerary</button>
      </div>
      <div id="itin-list" class="stack"></div>
    `;
    document.getElementById('new-itin').onclick = openNewItineraryModal;

    const list = document.getElementById('itin-list');
    if (!itineraries.length) { list.innerHTML = `<div class="center-empty">No itineraries yet. Create one to start planning your trip day by day.</div>`; return; }
    list.innerHTML = itineraries.map(it => itineraryBlock(it)).join('');
    wireItineraryBlocks(itineraries);
  }

  function itineraryBlock(it) {
    const days = Array.from({ length: it.days }, (_, i) => i + 1);
    return `
      <div class="card" style="padding:18px;" data-itin="${it.id}">
        <div class="spread">
          <div>
            <h3 style="margin-bottom:2px;">${esc(it.name)}</h3>
            <span class="small muted">${fmtDate(it.startDate)} — ${fmtDate(it.endDate)} · ${it.days} day${it.days > 1 ? 's' : ''}</span>
          </div>
          <div class="row">
            <button class="btn btn-secondary btn-sm" data-add-stop="${it.id}">+ Add stop</button>
            <button class="btn btn-danger btn-sm" data-del-itin="${it.id}">Delete</button>
          </div>
        </div>
        <div class="itin-days" style="margin-top:14px;">
          ${days.map(d => `
            <div class="day-col">
              <h4>Day ${d}</h4>
              ${it.stops.filter(s => s.day === d).map(s => {
                const linked = s.listingId ? DB.getById('listings', s.listingId) : null;
                const emoji = linked?.imgFallback || '📍';
                const thumb = linked?.img
                  ? `<div class="thumb thumb--sm"><img src="${esc(linked.img)}" alt="${esc(linked.imgAlt || linked.name)}" loading="lazy"
                       onload="window.handleCardImgLoad(this)" onerror="window.handleCardImgError(this, '${emoji}')"></div>`
                  : `<div class="thumb thumb--sm">${emoji}</div>`;
                return `
                <div class="stop">
                  ${thumb}
                  <div class="stop__body">
                    <div class="spread"><span class="stop__time">${esc(s.time || '')}</span>
                    <button class="link-btn" data-rm-stop="${it.id}:${s.id}" style="color:var(--coral);">Remove</button></div>
                    <div>${esc(s.title)}</div>
                    ${s.note ? `<div class="small muted">${esc(s.note)}</div>` : ''}
                  </div>
                </div>`;
              }).join('') || '<p class="small muted">No plans yet.</p>'}
            </div>`).join('')}
        </div>
      </div>`;
  }

  function wireItineraryBlocks(itineraries) {
    document.querySelectorAll('[data-add-stop]').forEach(btn => {
      btn.onclick = () => openAddStopModal(btn.dataset.addStop, itineraries.find(i => i.id === btn.dataset.addStop));
    });
    document.querySelectorAll('[data-del-itin]').forEach(btn => {
      btn.onclick = () => { if (confirm('Delete this itinerary?')) { Itineraries.remove(btn.dataset.delItin); renderItineraries(); } };
    });
    document.querySelectorAll('[data-rm-stop]').forEach(btn => {
      btn.onclick = () => {
        const [itinId, stopId] = btn.dataset.rmStop.split(':');
        Itineraries.removeStop(itinId, stopId);
        renderItineraries();
      };
    });
  }

  function openNewItineraryModal() {
    const user = Auth.currentUser();
    modalRoot().innerHTML = `
      <div class="modal-backdrop" id="itin-backdrop">
        <div class="modal" role="dialog" aria-modal="true">
          <div class="modal__head"><h3>New itinerary</h3><button class="modal__close" id="itin-close">✕</button></div>
          <form id="itin-form">
            <div class="field"><label>Trip name</label><input type="text" name="name" placeholder="Nepal Adventure" required /></div>
            <div class="row">
              <div class="field" style="flex:1;"><label>Start date</label><input type="date" name="startDate" required /></div>
              <div class="field" style="flex:1;"><label>End date</label><input type="date" name="endDate" required /></div>
            </div>
            <div class="error-text" id="itin-error" hidden></div>
            <button class="btn btn-primary btn-block" type="submit">Create</button>
          </form>
        </div>
      </div>`;
    document.getElementById('itin-close').onclick = () => modalRoot().innerHTML = '';
    document.getElementById('itin-backdrop').onclick = (e) => { if (e.target.id === 'itin-backdrop') modalRoot().innerHTML = ''; };
    document.getElementById('itin-form').onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const errEl = document.getElementById('itin-error');
      try {
        Itineraries.create({ userId: user.id, name: fd.get('name'), startDate: fd.get('startDate'), endDate: fd.get('endDate') });
        modalRoot().innerHTML = '';
        Notifications.toast('Itinerary created.', 'success');
        renderItineraries();
      } catch (err) { errEl.textContent = err.message; errEl.hidden = false; }
    };
  }

  function openAddStopModal(itinId, itinerary) {
    const bookedListings = Bookings.listFor(Auth.currentUser().id).map(b => DB.getById('listings', b.listingId)).filter(Boolean);
    modalRoot().innerHTML = `
      <div class="modal-backdrop" id="stop-backdrop">
        <div class="modal" role="dialog" aria-modal="true">
          <div class="modal__head"><h3>Add stop</h3><button class="modal__close" id="stop-close">✕</button></div>
          <form id="stop-form">
            <div class="row">
              <div class="field" style="flex:1;"><label>Day</label><input type="number" name="day" min="1" max="${itinerary.days}" value="1" required /></div>
              <div class="field" style="flex:1;"><label>Time</label><input type="time" name="time" /></div>
            </div>
            ${bookedListings.length ? `
            <div class="field"><label>Link a booking (optional)</label>
              <select name="listingId"><option value="">— Custom activity —</option>${bookedListings.map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('')}</select>
            </div>` : ''}
            <div class="field"><label>Title</label><input type="text" name="title" placeholder="Visit Durbar Square" required /></div>
            <div class="field"><label>Note</label><textarea name="note" placeholder="Optional details"></textarea></div>
            <div class="error-text" id="stop-error" hidden></div>
            <button class="btn btn-primary btn-block" type="submit">Add to itinerary</button>
          </form>
        </div>
      </div>`;
    document.getElementById('stop-close').onclick = () => modalRoot().innerHTML = '';
    document.getElementById('stop-backdrop').onclick = (e) => { if (e.target.id === 'stop-backdrop') modalRoot().innerHTML = ''; };
    document.getElementById('stop-form').onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const errEl = document.getElementById('stop-error');
      try {
        Itineraries.addStop(itinId, { day: Number(fd.get('day')), time: fd.get('time'), title: fd.get('title'), note: fd.get('note'), listingId: fd.get('listingId') || null });
        modalRoot().innerHTML = '';
        Notifications.toast('Stop added.', 'success');
        renderItineraries();
      } catch (err) { errEl.textContent = err.message; errEl.hidden = false; }
    };
  }

  /* ---------------------------- BOOKINGS ---------------------------- */
  function renderBookings() {
    const user = Auth.currentUser();
    if (!user) {
      viewEl().innerHTML = `<div class="center-empty"><h3>Sign in to see your bookings</h3><button class="btn btn-primary" id="book-login">Log in / Sign up</button></div>`;
      document.getElementById('book-login').onclick = () => openAuthModal('login');
      return;
    }
    const bookings = Bookings.listFor(user.id);
    viewEl().innerHTML = `
      <div class="section-head"><h2>Your bookings</h2><span class="sub">${bookings.length} total</span></div>
      <div id="bookings-list"></div>
    `;
    const list = document.getElementById('bookings-list');
    if (!bookings.length) { list.innerHTML = `<div class="center-empty">No bookings yet — search for a hotel or tour to get started.</div>`; return; }
    list.innerHTML = bookings.map(b => bookingTicket(b)).join('');
    wireBookingTickets();
  }

  function bookingTicket(b) {
    const listing = DB.getById('listings', b.listingId);
    const emoji = listing?.imgFallback || '🧭';
    const thumb = listing?.img
      ? `<div class="thumb"><img src="${esc(listing.img)}" alt="${esc(listing.imgAlt || listing.name)}" loading="lazy"
           onload="window.handleCardImgLoad(this)" onerror="window.handleCardImgError(this, '${emoji}')"></div>`
      : `<div class="thumb">${emoji}</div>`;
    return `
      <div class="ticket" data-booking="${b.id}">
        <div class="ticket__main">
          <div class="row spread">
            <div class="row" style="align-items:flex-start;gap:12px;">
              ${thumb}
              <div>
                <div class="card__type">${b.listingType}</div>
                <div class="ticket__route">${esc(b.listingName)}</div>
                <div class="small muted">📍 ${listing ? esc(listing.location) : ''}</div>
              </div>
            </div>
            <span class="ticket__status status-${b.status}">${b.status}</span>
          </div>
          <div class="divider"></div>
          <div class="row" style="flex-wrap:wrap;gap:18px;">
            <div><div class="small muted">Dates</div><div>${fmtDate(b.startDate)}${b.endDate && b.endDate !== b.startDate ? ' — ' + fmtDate(b.endDate) : ''}</div></div>
            <div><div class="small muted">Guests</div><div>${b.guests}</div></div>
            <div><div class="small muted">Total</div><div><b>$${b.total.toFixed(2)}</b></div></div>
          </div>
          <div class="ticket__actions">
            ${b.status === 'pending' ? `<button class="btn btn-primary btn-sm" data-pay="${b.id}">Pay now</button>` : ''}
            ${b.status !== 'cancelled' ? `<button class="btn btn-danger btn-sm" data-cancel="${b.id}">Cancel</button>` : ''}
            ${listing ? `<button class="btn btn-outline btn-sm" data-view="${listing.id}">View listing</button>` : ''}
          </div>
        </div>
        <div class="ticket__stub">
          <div class="ticket__perforation"></div>
          <div>
            <div class="small" style="color:rgba(255,255,255,0.7);">Confirmation</div>
            <div class="ticket__ref">${b.id.toUpperCase()}</div>
          </div>
          <div class="small" style="color:rgba(255,255,255,0.85);">${new Date(b.createdAt).toLocaleDateString()}</div>
        </div>
      </div>`;
  }

  function wireBookingTickets() {
    document.querySelectorAll('[data-pay]').forEach(btn => btn.onclick = () => openPaymentModal(btn.dataset.pay));
    document.querySelectorAll('[data-cancel]').forEach(btn => btn.onclick = () => {
      if (confirm('Cancel this booking?')) { Bookings.cancel(btn.dataset.cancel); renderBookings(); renderNotifBadge(); }
    });
    document.querySelectorAll('[data-view]').forEach(btn => btn.onclick = () => openListingModal(btn.dataset.view));
  }

  /* ---------------------------- FAVORITES / WISHLIST ---------------------------- */
  function renderFavorites() {
    const saved = Favorites.all();
    viewEl().innerHTML = `
      <div class="section-head">
        <h2>Saved</h2>
        ${saved.length ? `<button class="btn btn-outline btn-sm" id="fav-clear">Clear all</button>` : ''}
      </div>
      <div id="fav-grid"></div>
    `;
    const grid = document.getElementById('fav-grid');
    if (!saved.length) {
      grid.innerHTML = `<div class="center-empty">Nothing saved yet — tap the ♡ on any listing to keep it here.</div>`;
      return;
    }
    grid.className = 'grid';
    grid.innerHTML = listingGrid(saved);
    wireListingCards(grid);
    revealOnScroll(grid);
    const clearBtn = document.getElementById('fav-clear');
    if (clearBtn) clearBtn.onclick = () => { if (confirm('Remove all saved listings?')) { Favorites.clear(); renderFavorites(); } };
  }

  /* ---------------------------- COMPARE ---------------------------- */
  function renderCompare() {
    const items = Compare.all();
    viewEl().innerHTML = `
      <div class="section-head">
        <h2>Compare</h2>
        ${items.length ? `<button class="btn btn-outline btn-sm" id="cmp-clear">Clear all</button>` : ''}
      </div>
      <div id="cmp-body"></div>
    `;
    const body = document.getElementById('cmp-body');
    const clearBtn = document.getElementById('cmp-clear');
    if (clearBtn) clearBtn.onclick = () => { Compare.clear(); renderCompareBar(); renderCompare(); };

    if (items.length < 2) {
      body.innerHTML = `<div class="center-empty">Tick "Compare" on at least 2 listings to see them side by side. ${items.length === 1 ? '(1 selected so far.)' : ''}
        <br/><button class="btn btn-primary" style="margin-top:12px;" id="cmp-browse">Browse listings</button></div>`;
      document.getElementById('cmp-browse').onclick = () => { location.hash = '#/search'; };
      return;
    }

    const rows = [
      { label: 'Type', get: l => l.type },
      { label: 'Location', get: l => l.location },
      { label: 'Price', get: l => `$${l.basePrice} ${l.type === 'hotel' ? '/ night' : '/ person'}` },
      { label: 'Rating', get: l => `${stars(l.rating)} ${l.rating} (${l.reviewCount})` },
      { label: 'Tags', get: l => l.tags.join(', ') },
    ];

    body.innerHTML = `
      <div class="compare-table-wrap">
        <table class="compare-table">
          <thead>
            <tr>
              <th></th>
              ${items.map(l => `
                <th>
                  <div class="compare-table__head">
                    ${l.img ? `<img src="${esc(l.img)}" alt="${esc(l.imgAlt || l.name)}" onerror="window.handleCardImgError(this,'${l.imgFallback || '🧭'}')">` : `<div class="card__media-emoji">${l.imgFallback || '🧭'}</div>`}
                    <div class="compare-table__name">${esc(l.name)}</div>
                    <button class="btn btn-outline btn-sm" data-cmp-remove="${l.id}">Remove</button>
                    <button class="btn btn-primary btn-sm" data-open="${l.id}">View</button>
                  </div>
                </th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                <th>${r.label}</th>
                ${items.map(l => `<td>${esc(r.get(l))}</td>`).join('')}
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
    wireListingCards(body);
    body.querySelectorAll('[data-cmp-remove]').forEach(btn => {
      btn.onclick = () => { Compare.toggle(btn.dataset.cmpRemove); renderCompareBar(); renderCompare(); };
    });
  }

  /* ---------------------------- BUDGET ---------------------------- */
  function renderBudget() {
    const user = Auth.currentUser();
    if (!user) {
      viewEl().innerHTML = `<div class="center-empty"><h3>Sign in to track your trip budget</h3><p>Log bookings, planned stops and everyday expenses against an itinerary.</p><button class="btn btn-primary" id="budget-login">Log in / Sign up</button></div>`;
      document.getElementById('budget-login').onclick = () => openAuthModal('login');
      return;
    }
    const itineraries = Itineraries.listFor(user.id);
    viewEl().innerHTML = `
      <div class="section-head"><h2>Trip budget</h2></div>
      ${itineraries.length ? `
      <div class="field" style="max-width:340px;">
        <label>Itinerary</label>
        <select id="budget-itin-select">${itineraries.map(it => `<option value="${it.id}">${esc(it.name)}</option>`).join('')}</select>
      </div>
      <div id="budget-body" style="margin-top:16px;"></div>` :
      `<div class="center-empty">Create an itinerary first, then come back to budget it out.
        <br/><button class="btn btn-primary" style="margin-top:12px;" id="budget-new-itin">Create itinerary</button></div>`}
    `;
    if (!itineraries.length) {
      document.getElementById('budget-new-itin').onclick = () => { location.hash = '#/itineraries'; };
      return;
    }
    const select = document.getElementById('budget-itin-select');
    const draw = () => renderBudgetBody(itineraries.find(it => it.id === select.value), user);
    select.onchange = draw;
    draw();
  }

  function renderBudgetBody(itinerary, user) {
    const body = document.getElementById('budget-body');
    if (!itinerary) { body.innerHTML = ''; return; }
    const s = Budget.summary(itinerary, user.id);
    const catEmoji = { transport: '🚗', food: '🍽️', activities: '🎟️', shopping: '🛍️', other: '📝' };

    body.innerHTML = `
      <div class="budget-grid">
        <div class="budget-total-card">
          <div class="small muted">Booked & confirmed</div>
          <div class="budget-total-card__num">$${s.bookedTotal.toFixed(2)}</div>
          <div class="small muted">${s.booked.length} booking${s.booked.length === 1 ? '' : 's'}</div>
        </div>
        <div class="budget-total-card">
          <div class="small muted">Logged expenses</div>
          <div class="budget-total-card__num">$${s.expensesTotal.toFixed(2)}</div>
          <div class="small muted">${s.expenses.length} item${s.expenses.length === 1 ? '' : 's'}</div>
        </div>
        <div class="budget-total-card">
          <div class="small muted">Planned, not booked yet</div>
          <div class="budget-total-card__num">$${s.unbookedTotal.toFixed(2)}</div>
          <div class="small muted">${s.unbooked.length} stop${s.unbooked.length === 1 ? '' : 's'} (estimate)</div>
        </div>
        <div class="budget-total-card budget-total-card--grand">
          <div class="small" style="color:rgba(255,255,255,0.75);">Grand estimate</div>
          <div class="budget-total-card__num">$${s.grandEstimate.toFixed(2)}</div>
          <div class="small" style="color:rgba(255,255,255,0.75);">Booked + expenses + planned</div>
        </div>
      </div>

      <div class="divider"></div>
      <h4>Log an expense</h4>
      <form id="expense-form" class="row" style="flex-wrap:wrap;align-items:flex-end;">
        <div class="field" style="flex:2;min-width:160px;"><label>What for</label><input type="text" name="label" placeholder="Taxi to hotel" required /></div>
        <div class="field" style="flex:1;min-width:100px;"><label>Amount ($)</label><input type="number" name="amount" min="0.01" step="0.01" placeholder="0.00" required /></div>
        <div class="field" style="flex:1;min-width:130px;"><label>Category</label>
          <select name="category">${Budget.CATEGORIES.map(c => `<option value="${c}">${catEmoji[c] || ''} ${c}</option>`).join('')}</select>
        </div>
        <button class="btn btn-primary" type="submit">Add</button>
      </form>
      <div class="error-text" id="expense-error" hidden></div>

      <div class="stack" style="margin-top:14px;">
        ${s.expenses.length ? s.expenses.map(e => `
          <div class="stop">
            <div class="thumb thumb--sm">${catEmoji[e.category] || '📝'}</div>
            <div class="stop__body">
              <div class="spread">
                <div>${esc(e.label)} <span class="small muted">· ${e.category}</span></div>
                <div class="row" style="gap:10px;"><b>$${e.amount.toFixed(2)}</b>
                  <button class="link-btn" style="color:var(--coral);" data-exp-remove="${e.id}">Remove</button></div>
              </div>
            </div>
          </div>`).join('') : '<p class="small muted">No manual expenses logged yet.</p>'}
      </div>

      ${s.unbooked.length ? `
      <div class="divider"></div>
      <h4>Stops you haven't booked yet</h4>
      <p class="small muted">These are linked into your itinerary but there's no confirmed booking — treat the total above as a rough estimate.</p>
      <div class="stack">
        ${s.unbooked.map(l => `<div class="stop"><div class="stop__body"><div class="spread"><div>${esc(l.name)} <span class="small muted">· ${esc(l.location)}</span></div><b>$${l.basePrice}</b></div></div></div>`).join('')}
      </div>` : ''}
    `;

    document.getElementById('expense-form').onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const errEl = document.getElementById('expense-error');
      try {
        Budget.addExpense({ itineraryId: itinerary.id, userId: user.id, label: fd.get('label'), amount: fd.get('amount'), category: fd.get('category') });
        renderBudgetBody(itinerary, user);
      } catch (err) { errEl.textContent = err.message; errEl.hidden = false; }
    };
    body.querySelectorAll('[data-exp-remove]').forEach(btn => {
      btn.onclick = () => { Budget.removeExpense(btn.dataset.expRemove); renderBudgetBody(itinerary, user); };
    });
  }

  /* ---------------------------- MAP ---------------------------- */
  function renderMap() {
    const user = Auth.currentUser();
    const itineraries = user ? Itineraries.listFor(user.id) : [];
    viewEl().innerHTML = `
      <div class="section-head">
        <h2>Map</h2>
        <span class="sub">Every listing plotted geographically — or follow a trip stop by stop.</span>
      </div>
      ${itineraries.length ? `
      <div class="field" style="max-width:340px;">
        <label>View</label>
        <select id="map-mode-select">
          <option value="all">All destinations</option>
          ${itineraries.map(it => `<option value="${it.id}">${esc(it.name)} — route</option>`).join('')}
        </select>
      </div>` : ''}
      <div id="trip-map" class="trip-map"></div>
      <p class="small muted" style="margin-top:8px;">Map data &copy; OpenStreetMap contributors.</p>
    `;

    const listingLookup = (id) => DB.getById('listings', id);

    if (typeof L === 'undefined') {
      document.getElementById('trip-map').outerHTML =
        `<div class="center-empty">Map tiles couldn't load (no internet connection, or the Leaflet CDN is blocked). Everything else in the app still works offline.</div>`;
      return;
    }

    function draw(mode) {
      if (mode === 'all' || !mode) {
        TripMap.renderListings('trip-map', DB.all('listings'), { onView: openListingModal });
      } else {
        const itinerary = itineraries.find(it => it.id === mode);
        const map = itinerary ? TripMap.renderItinerary('trip-map', itinerary, listingLookup, { onView: openListingModal }) : null;
        if (!map) {
          Notifications.toast('This itinerary has no stops linked to a bookable listing yet.', 'warning');
          TripMap.renderListings('trip-map', DB.all('listings'), { onView: openListingModal });
        }
      }
    }

    const select = document.getElementById('map-mode-select');
    if (select) select.onchange = () => draw(select.value);
    draw('all');
  }

  /* ---------------------------- mobile nav ---------------------------- */
  function wireMobileNav() {
    const toggle = document.getElementById('nav-toggle');
    const nav = document.getElementById('mainnav');
    if (!toggle || !nav) return;
    toggle.onclick = () => {
      const isOpen = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(isOpen));
      toggle.textContent = isOpen ? '✕' : '☰';
    };
    nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
      nav.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.textContent = '☰';
    }));
  }

  /* ---------------------------- back to top ---------------------------- */
  function wireBackToTop() {
    const btn = document.getElementById('to-top');
    if (!btn) return;
    window.addEventListener('scroll', () => {
      btn.classList.toggle('visible', window.scrollY > 420);
    }, { passive: true });
    btn.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------------------------- init ---------------------------- */
  function init() {
    seedDatabase();
    renderAuthSlot();
    renderNotifBadge();
    wireDrawer();
    wireMobileNav();
    wireBackToTop();
    window.addEventListener('hashchange', () => { navigate(); renderNotifBadge(); });
    if (!location.hash) location.hash = '#/home';
    navigate();
  }

  return { init };
})();

document.addEventListener('DOMContentLoaded', App.init);