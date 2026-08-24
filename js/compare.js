/* =====================================================================
   compare.js — Side-by-side listing comparison module.
   ---------------------------------------------------------------------
   Keeps a short-list of up to MAX listing ids the user has picked to
   compare, persisted per user (or "guest") like favorites.js. Depends
   on DB (data.js) and Auth (auth.js).
   ===================================================================== */

const Compare = (() => {
  const KEY_PREFIX = `${DB_NAMESPACE}:compare:`;
  const MAX = 3;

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
    MAX,

    isSelected(listingId) {
      return getIds().includes(listingId);
    },

    count() {
      return getIds().length;
    },

    /** Toggles a listing in/out of the compare set.
     *  Returns { ok, ids, reason } — ok is false only when adding would
     *  exceed MAX, in which case the set is left unchanged. */
    toggle(listingId) {
      let ids = getIds();
      if (ids.includes(listingId)) {
        ids = ids.filter(id => id !== listingId);
        setIds(ids);
        return { ok: true, ids };
      }
      if (ids.length >= MAX) {
        return { ok: false, ids, reason: `You can compare up to ${MAX} listings at a time. Remove one first.` };
      }
      ids.push(listingId);
      setIds(ids);
      return { ok: true, ids };
    },

    all() {
      return getIds().map(id => DB.getById('listings', id)).filter(Boolean);
    },

    clear() {
      setIds([]);
    }
  };
})();
