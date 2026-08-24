/* =====================================================================
   test-suites.js — automated tests for the app's logic modules.
   ---------------------------------------------------------------------
   Uses TestKit (test-framework.js). Runs against the REAL modules
   (DB, Search, Favorites, Compare, Budget) exactly as shipped — nothing
   here is mocked. tests.html wraps the whole run in a localStorage
   snapshot/restore so nothing written during testing (favorites,
   compare selections, scratch DB rows) survives afterwards or pollutes
   a real user's saved data on the same browser.
   ===================================================================== */

const { describe, it, assertEqual, assertTrue, assertFalse, assertThrows } = TestKit;

/* ---------------------------------------------------------------------
   DB (data.js) — CRUD roundtrip, using a scratch table so real app
   tables (listings, bookings, etc.) are never touched.
   --------------------------------------------------------------------- */
describe('DB — CRUD layer', () => {
  const TABLE = 'test_scratch';

  it('insert() assigns an id and createdAt, and stores the record', () => {
    const row = DB.insert(TABLE, { name: 'Sample' });
    assertTrue(!!row.id, 'expected an id to be generated');
    assertTrue(!!row.createdAt, 'expected a createdAt timestamp');
    assertEqual(row.name, 'Sample');
  });

  it('getById() retrieves an inserted record', () => {
    const row = DB.insert(TABLE, { name: 'Findme' });
    const found = DB.getById(TABLE, row.id);
    assertTrue(!!found, 'expected to find the inserted record');
    assertEqual(found.name, 'Findme');
  });

  it('filter() returns only matching records', () => {
    DB.insert(TABLE, { name: 'FilterA', tag: 'x' });
    DB.insert(TABLE, { name: 'FilterB', tag: 'y' });
    const matches = DB.filter(TABLE, r => r.tag === 'x');
    assertTrue(matches.length >= 1);
    assertTrue(matches.every(r => r.tag === 'x'));
  });

  it('remove() deletes a record so getById() no longer finds it', () => {
    const row = DB.insert(TABLE, { name: 'Removeme' });
    const removed = DB.remove(TABLE, row.id);
    assertTrue(removed, 'expected remove() to report success');
    assertEqual(DB.getById(TABLE, row.id), null);
  });

  it('cleanup: scratch table left empty', () => {
    localStorage.removeItem(`${DB_NAMESPACE}:${TABLE}`);
    assertEqual(DB.all(TABLE), []);
  });
});

/* ---------------------------------------------------------------------
   Search (search.js)
   --------------------------------------------------------------------- */
describe('Search — filtering & sorting', () => {
  it('returns every listing when no filters are applied', () => {
    const all = DB.all('listings');
    const results = Search.run({});
    assertEqual(results.length, all.length);
  });

  it('filters by type', () => {
    const results = Search.run({ type: 'hotel' });
    assertTrue(results.length > 0, 'expected at least one hotel in the seed data');
    assertTrue(results.every(l => l.type === 'hotel'));
  });

  it('filters by minimum rating', () => {
    const results = Search.run({ minRating: 4.5 });
    assertTrue(results.every(l => l.rating >= 4.5));
  });

  it('filters by max price', () => {
    const results = Search.run({ maxPrice: 100 });
    assertTrue(results.every(l => l.basePrice <= 100));
  });

  it('sorts by price ascending', () => {
    const results = Search.run({ sort: 'price_low' });
    for (let i = 1; i < results.length; i++) {
      assertTrue(results[i].basePrice >= results[i - 1].basePrice, 'expected non-decreasing price order');
    }
  });

  it('keyword search matches name, location, description or tags', () => {
    const results = Search.run({ q: 'bali' });
    assertTrue(results.length > 0, 'expected at least one Bali result in the seed data');
    results.forEach(l => {
      const haystack = `${l.name} ${l.location} ${l.desc} ${l.tags.join(' ')}`.toLowerCase();
      assertTrue(haystack.includes('bali'), `"${l.name}" did not actually match "bali"`);
    });
  });

  it('allLocations() returns a de-duplicated, sorted list', () => {
    const locations = Search.allLocations();
    const unique = [...new Set(locations)];
    assertEqual(locations.length, unique.length, 'expected no duplicate locations');
    const sorted = [...locations].sort();
    assertEqual(locations, sorted, 'expected locations to already be sorted');
  });
});

/* ---------------------------------------------------------------------
   Favorites (favorites.js)
   --------------------------------------------------------------------- */
describe('Favorites — wishlist', () => {
  it('starts empty after clear()', () => {
    Favorites.clear();
    assertEqual(Favorites.count(), 0);
  });

  it('toggle() saves a listing and reports it as saved', () => {
    Favorites.clear();
    const listing = DB.all('listings')[0];
    const nowSaved = Favorites.toggle(listing.id);
    assertTrue(nowSaved, 'expected toggle() to return true after saving');
    assertTrue(Favorites.isFavorite(listing.id));
    assertEqual(Favorites.count(), 1);
  });

  it('all() returns the full listing objects, not just ids', () => {
    Favorites.clear();
    const listing = DB.all('listings')[1];
    Favorites.toggle(listing.id);
    const saved = Favorites.all();
    assertEqual(saved.length, 1);
    assertEqual(saved[0].id, listing.id);
    assertEqual(saved[0].name, listing.name);
  });

  it('toggle() again removes the listing', () => {
    Favorites.clear();
    const listing = DB.all('listings')[0];
    Favorites.toggle(listing.id);      // save
    const nowSaved = Favorites.toggle(listing.id); // un-save
    assertFalse(nowSaved);
    assertFalse(Favorites.isFavorite(listing.id));
    assertEqual(Favorites.count(), 0);
  });
});

/* ---------------------------------------------------------------------
   Compare (compare.js)
   --------------------------------------------------------------------- */
describe('Compare — side-by-side selection (max 3)', () => {
  it('starts empty after clear()', () => {
    Compare.clear();
    assertEqual(Compare.count(), 0);
  });

  it('allows selecting up to MAX listings', () => {
    Compare.clear();
    const listings = DB.all('listings').slice(0, 3);
    listings.forEach(l => {
      const result = Compare.toggle(l.id);
      assertTrue(result.ok, `expected toggle to succeed for ${l.id}`);
    });
    assertEqual(Compare.count(), 3);
  });

  it('rejects a 4th selection with a reason, leaving the set unchanged', () => {
    const fourth = DB.all('listings')[5];
    const result = Compare.toggle(fourth.id);
    assertFalse(result.ok, 'expected the 4th toggle to be rejected');
    assertTrue(!!result.reason, 'expected a human-readable reason');
    assertEqual(Compare.count(), 3);
    assertFalse(Compare.isSelected(fourth.id));
  });

  it('toggling an already-selected listing removes it', () => {
    const listings = DB.all('listings').slice(0, 3);
    const result = Compare.toggle(listings[0].id);
    assertTrue(result.ok);
    assertEqual(Compare.count(), 2);
    assertFalse(Compare.isSelected(listings[0].id));
  });

  it('all() returns full listing objects for the current selection', () => {
    const items = Compare.all();
    assertEqual(items.length, Compare.count());
    items.forEach(l => assertTrue(!!l.name, 'expected a real listing object, not just an id'));
  });
});

/* ---------------------------------------------------------------------
   Budget (budget.js)
   --------------------------------------------------------------------- */
describe('Budget — expenses & totals', () => {
  const itinerary = { id: 'test_itin_budget', stops: [] };
  const userId = 'test_user_budget';

  it('rejects an expense with an empty label', () => {
    assertThrows(() => Budget.addExpense({ itineraryId: itinerary.id, userId, label: '  ', amount: 10, category: 'food' }));
  });

  it('rejects an expense with a non-positive amount', () => {
    assertThrows(() => Budget.addExpense({ itineraryId: itinerary.id, userId, label: 'Snacks', amount: 0, category: 'food' }));
  });

  it('addExpense() stores a valid expense', () => {
    const row = Budget.addExpense({ itineraryId: itinerary.id, userId, label: 'Taxi', amount: 20, category: 'transport' });
    assertTrue(!!row.id);
    const list = Budget.expensesFor(itinerary.id);
    assertEqual(list.length, 1);
    assertEqual(list[0].amount, 20);
  });

  it('summary() totals manual expenses correctly when there are no bookings or stops', () => {
    const s = Budget.summary(itinerary, userId);
    assertEqual(s.expensesTotal, 20);
    assertEqual(s.bookedTotal, 0);
    assertEqual(s.unbookedTotal, 0);
    assertEqual(s.grandEstimate, 20);
  });

  it('removeExpense() deletes it and totals drop back to zero', () => {
    const [row] = Budget.expensesFor(itinerary.id);
    Budget.removeExpense(row.id);
    const s = Budget.summary(itinerary, userId);
    assertEqual(s.expensesTotal, 0);
    assertEqual(s.grandEstimate, 0);
  });
});
