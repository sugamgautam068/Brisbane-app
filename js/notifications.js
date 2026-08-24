/* =====================================================================
   notifications.js — (Functional Req: Notifications)
   Two layers: ephemeral toast popups for immediate feedback, and a
   persisted notification center per user (booking confirmations,
   itinerary reminders, payment receipts, promotions).
   ===================================================================== */

const Notifications = (() => {
  function push(userId, type, message) {
    return DB.insert('notifications', { userId, type, message, read: false });
  }

  function listFor(userId) {
    return DB.filter('notifications', n => n.userId === userId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  function unreadCount(userId) {
    return listFor(userId).filter(n => !n.read).length;
  }

  function markRead(id) { DB.update('notifications', id, { read: true }); }

  function markAllRead(userId) {
    listFor(userId).forEach(n => { if (!n.read) DB.update('notifications', n.id, { read: true }); });
  }

  function toast(message, kind = 'info') {
    const host = document.getElementById('toast-host');
    if (!host) return;
    const el = document.createElement('div');
    el.className = `toast toast--${kind}`;
    const icons = { success: '✓', error: '⚠', info: 'ℹ', warning: '!' };
    el.innerHTML = `<span class="toast__icon">${icons[kind] || icons.info}</span><span class="toast__msg"></span>`;
    el.querySelector('.toast__msg').textContent = message;
    host.appendChild(el);
    requestAnimationFrame(() => el.classList.add('toast--in'));
    setTimeout(() => {
      el.classList.remove('toast--in');
      setTimeout(() => el.remove(), 300);
    }, 4200);
  }

  return { push, listFor, unreadCount, markRead, markAllRead, toast };
})();
