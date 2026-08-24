/* =====================================================================
   budget.js — Trip budget module.
   ---------------------------------------------------------------------
   Two kinds of cost live on a trip:
   1. Money already committed — bookings the user has made whose listing
      is linked to a stop in the itinerary.
   2. Money the user logs manually — food, local transport, shopping,
      etc. Stored as rows in the "expenses" table (DB.insert/filter/remove).
   It also surfaces an "unbooked estimate" for stops that reference a
   listing the user hasn't actually booked yet, so they can see what's
   still pending. Depends on DB (data.js) and Auth (auth.js).
   ===================================================================== */

const Budget = (() => {
  const CATEGORIES = ['transport', 'food', 'activities', 'shopping', 'other'];

  function expensesFor(itineraryId) {
    return DB.filter('expenses', e => e.itineraryId === itineraryId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  function addExpense({ itineraryId, userId, label, amount, category }) {
    const clean = (label || '').trim();
    const amt = Number(amount);
    if (!clean) throw new Error('Give the expense a short label.');
    if (!Number.isFinite(amt) || amt <= 0) throw new Error('Enter an amount greater than 0.');
    return DB.insert('expenses', {
      itineraryId, userId, label: clean, amount: amt,
      category: CATEGORIES.includes(category) ? category : 'other'
    });
  }

  function removeExpense(id) {
    return DB.remove('expenses', id);
  }

  /** Bookings the user made that are actually linked into this itinerary's stops. */
  function bookedBookingsFor(itinerary, userId) {
    const linkedListingIds = new Set(
      itinerary.stops.filter(s => s.listingId).map(s => s.listingId)
    );
    if (!linkedListingIds.size) return [];
    return DB.filter('bookings', b =>
      b.userId === userId &&
      b.status !== 'cancelled' &&
      linkedListingIds.has(b.listingId)
    );
  }

  /** Stops that reference a listing the user hasn't actually booked — a rough estimate only. */
  function unbookedStopsFor(itinerary, userId) {
    const bookedListingIds = new Set(bookedBookingsFor(itinerary, userId).map(b => b.listingId));
    return itinerary.stops
      .filter(s => s.listingId && !bookedListingIds.has(s.listingId))
      .map(s => DB.getById('listings', s.listingId))
      .filter(Boolean);
  }

  function summary(itinerary, userId) {
    const booked = bookedBookingsFor(itinerary, userId);
    const bookedTotal = booked.reduce((sum, b) => sum + b.total, 0);

    const unbooked = unbookedStopsFor(itinerary, userId);
    const unbookedTotal = unbooked.reduce((sum, l) => sum + l.basePrice, 0);

    const expenses = expensesFor(itinerary.id);
    const expensesTotal = expenses.reduce((sum, e) => sum + e.amount, 0);

    return {
      booked, bookedTotal,
      unbooked, unbookedTotal,
      expenses, expensesTotal,
      committedTotal: bookedTotal + expensesTotal,   // money spent or locked in
      grandEstimate: bookedTotal + expensesTotal + unbookedTotal // + rough guess for the rest
    };
  }

  return { CATEGORIES, expensesFor, addExpense, removeExpense, summary };
})();
