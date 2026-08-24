/* =====================================================================
   itineraries.js — (Functional Req: Itinerary Management)
   An itinerary is a named trip with a date range containing a list of
   "stops": either a booked listing or a free-text activity, each
   assigned to a day number and an optional time.
   ===================================================================== */

const Itineraries = (() => {
  function create({ userId, name, startDate, endDate }) {
    if (!name || !name.trim()) throw new Error('Please name your itinerary.');
    if (!startDate || !endDate || new Date(endDate) < new Date(startDate)) {
      throw new Error('Please provide a valid date range.');
    }
    const days = Math.max(1, Math.round((new Date(endDate) - new Date(startDate)) / 86400000) + 1);
    return DB.insert('itineraries', { userId, name: name.trim(), startDate, endDate, days, stops: [] });
  }

  function addStop(itineraryId, { day, time, title, listingId, note }) {
    const it = DB.getById('itineraries', itineraryId);
    if (!it) throw new Error('Itinerary not found.');
    if (day < 1 || day > it.days) throw new Error(`Day must be between 1 and ${it.days}.`);
    const stop = { id: `stop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, day, time: time || '', title, listingId: listingId || null, note: note || '' };
    const stops = [...it.stops, stop].sort((a, b) => a.day - b.day || (a.time || '').localeCompare(b.time || ''));
    return DB.update('itineraries', itineraryId, { stops });
  }

  function removeStop(itineraryId, stopId) {
    const it = DB.getById('itineraries', itineraryId);
    if (!it) throw new Error('Itinerary not found.');
    return DB.update('itineraries', itineraryId, { stops: it.stops.filter(s => s.id !== stopId) });
  }

  function remove(itineraryId) { return DB.remove('itineraries', itineraryId); }

  function listFor(userId) {
    return DB.filter('itineraries', i => i.userId === userId)
      .sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
  }

  return { create, addStop, removeStop, remove, listFor };
})();
