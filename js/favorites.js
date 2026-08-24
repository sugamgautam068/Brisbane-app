/* =====================================================================
   favorites.js — Wishlist / saved-listings module.
   ---------------------------------------------------------------------
   Stores a list of favourited listing ids per user (or under a "guest"
   bucket when signed out), the same pattern the rest of the app uses
   for local persistence. Depends on DB (data.js) and Auth (auth.js),
   both loaded before this script.
   ===================================================================== */

const Favorites = (() => {
  const KEY_PREFIX = `${DB_NAMESPACE}:favorites:`;

  function scopeKey() {
    const user = Auth.currentUser();
    return KEY_PREFIX + (user ? user.id : 'guest');
  }

  function getIds() {
    try {
      return JSON.parse(localStorage.getItem(scopeKey()) || '[]');
    } catch (e) {
      return [];
    }
  }

  function setIds(ids) {
    localStorage.setItem(scopeKey(), JSON.stringify(ids));
  }

  return {
    isFavorite(listingId) {
      return getIds().includes(listingId);
    },

    /** Adds/removes a listing and returns the new saved state (true = now saved). */
    toggle(listingId) {
      const ids = getIds();
      const idx = ids.indexOf(listingId);
      if (idx >= 0) {
        ids.splice(idx, 1);
      } else {
        ids.push(listingId);
      }
      setIds(ids);
      return ids.includes(listingId);
    },

    /** Returns the full listing objects currently saved, most-recently-added first. */
    all() {
      return getIds()
        .slice()
        .reverse()
        .map(id => DB.getById('listings', id))
        .filter(Boolean);
    },

    count() {
      return getIds().length;
    },

    clear() {
      setIds([]);
    }
  };
})();
