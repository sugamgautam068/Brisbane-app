/* =====================================================================
   search.js — (Functional Req: Hotel and Tour Search)
   ===================================================================== */

const Search = (() => {
  function run({ q = '', type = 'all', location = 'all', maxPrice = Infinity, minRating = 0, sort = 'relevance' } = {}) {
    let results = DB.all('listings');

    if (type !== 'all') results = results.filter(l => l.type === type);
    if (location !== 'all') results = results.filter(l => l.location === location);
    results = results.filter(l => l.basePrice <= maxPrice);
    results = results.filter(l => l.rating >= minRating);

    if (q.trim()) {
      const needle = q.trim().toLowerCase();
      results = results.filter(l =>
        l.name.toLowerCase().includes(needle) ||
        l.location.toLowerCase().includes(needle) ||
        l.desc.toLowerCase().includes(needle) ||
        l.tags.some(t => t.includes(needle))
      );
    }

    switch (sort) {
      case 'price_low': results.sort((a, b) => a.basePrice - b.basePrice); break;
      case 'price_high': results.sort((a, b) => b.basePrice - a.basePrice); break;
      case 'rating': results.sort((a, b) => b.rating - a.rating); break;
      default: break; // relevance = catalog order
    }
    return results;
  }

  function allLocations() {
    return [...new Set(DB.all('listings').map(l => l.location))].sort();
  }

  return { run, allLocations };
})();
