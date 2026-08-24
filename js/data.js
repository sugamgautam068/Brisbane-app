/* =====================================================================
   data.js — Persistence layer
   ---------------------------------------------------------------------
   A static site has no server, so this module plays the role of the
   database described in the proposal (MySQL in the real architecture).
   It exposes the same shape an app would expect from a REST/DB layer —
   tables, CRUD, ids, timestamps — but persists to localStorage so the
   whole system genuinely works when opened as index.html, and every
   other module is written as if it were talking to a real backend.
   Swapping this file for `fetch('/api/...')` calls is the only change
   needed to move to a real Node/Express/MySQL backend later.
   ===================================================================== */

const DB_NAMESPACE = 'stis'; // Smart Tourism Information System

const DB = (() => {
  const TABLES = [
    'users',
    'sessions',
    'destinations',
    'listings',
    'bookings',
    'itineraries',
    'reviews',
    'notifications',
    'payments',
    'expenses'
  ];

  function key(table) {
    return `${DB_NAMESPACE}:${table}`;
  }

  function readTable(table) {
    try {
      const raw = localStorage.getItem(key(table));
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      console.error('DB read error', table, e);
      return [];
    }
  }

  function writeTable(table, rows) {
    localStorage.setItem(key(table), JSON.stringify(rows));
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 8)}`;
  }

  const api = {
    all(table) {
      return readTable(table);
    },

    find(table, predicate) {
      return readTable(table).find(predicate);
    },

    filter(table, predicate) {
      return readTable(table).filter(predicate);
    },

    getById(table, id) {
      return readTable(table).find(record => record.id === id) || null;
    },

    insert(table, record) {
      const rows = readTable(table);

      const row = {
        id: uid(table.slice(0, 3)),
        createdAt: new Date().toISOString(),
        ...record
      };

      rows.push(row);
      writeTable(table, rows);

      return row;
    },

    update(table, id, patch) {
      const rows = readTable(table);
      const index = rows.findIndex(record => record.id === id);

      if (index === -1) {
        return null;
      }

      rows[index] = {
        ...rows[index],
        ...patch,
        updatedAt: new Date().toISOString()
      };

      writeTable(table, rows);

      return rows[index];
    },

    remove(table, id) {
      const rows = readTable(table);
      const nextRows = rows.filter(record => record.id !== id);

      writeTable(table, nextRows);

      return nextRows.length !== rows.length;
    },

    clearAll() {
      TABLES.forEach(table => {
        localStorage.removeItem(key(table));
      });
    },

    isSeeded() {
      return localStorage.getItem(`${DB_NAMESPACE}:seeded`) === 'v8';
    },

    markSeeded() {
      localStorage.setItem(`${DB_NAMESPACE}:seeded`, 'v8');
    }
  };

  return api;
})();

/* ---------------------------------------------------------------------
   Seed data — destinations and bookable listings
   ---------------------------------------------------------------------
   Each listing contains:
   - type
   - name
   - location
   - tags
   - basePrice
   - rating
   - reviewCount
   - img
   - imgAlt
   - imgFallback
   - desc

   The image links use LoremFlickr with a fixed lock value. The lock value
   helps the same image remain attached to each destination instead of
   changing every time the page reloads.
   --------------------------------------------------------------------- */

function seedDatabase() {
  if (DB.isSeeded()) {
    return;
  }

  // A version bump means the seed shape changed (e.g. new fields added to
  // destinations). Clear out any rows left behind by a previous seed
  // version before inserting the new ones, otherwise old and new rows
  // both end up in the table and render as duplicates.
  DB.clearAll();

  const listings = [
    {
      type: 'hotel',
      name: 'Himal Ridge Boutique Lodge',
      location: 'Pokhara, Nepal',
      lat: 28.2096,
      lng: 83.9856,
      tags: ['mountain', 'relaxation', 'scenic', 'couples'],
      basePrice: 95,
      rating: 4.7,
      reviewCount: 128,
      img: 'https://picsum.photos/seed/101/800/600',
      imgAlt:
        'Phewa Lake with the Annapurna mountain range in the background in Pokhara',
      imgFallback: '🏔️',
      desc:
        'Lakeside lodge with Annapurna views and a quiet garden terrace.'
    },

    {
      type: 'hotel',
      name: 'Kathmandu Heritage Inn',
      location: 'Kathmandu, Nepal',
      lat: 27.7052,
      lng: 85.307,
      tags: ['culture', 'history', 'city', 'family'],
      basePrice: 60,
      rating: 4.4,
      reviewCount: 212,
      img: 'https://picsum.photos/seed/102/800/600',
      imgAlt:
        'Historic temples and traditional pagodas in Kathmandu, Nepal',
      imgFallback: '🏯',
      desc:
        'Newari-style courtyard hotel steps from Durbar Square.'
    },

    {
      type: 'hotel',
      name: 'Coral Bay Beach Resort',
      location: 'Bali, Indonesia',
      lat: -8.8005,
      lng: 115.2312,
      tags: ['beach', 'relaxation', 'honeymoon', 'luxury'],
      basePrice: 140,
      rating: 4.8,
      reviewCount: 340,
      img: 'https://picsum.photos/seed/103/800/600',
      imgAlt:
        'A tropical beach and resort in Bali, Indonesia',
      imgFallback: '🏖️',
      desc:
        'Overwater villas with private plunge pools and sunset views.'
    },

    {
      type: 'hotel',
      name: 'Alpine Meadow Chalet',
      location: 'Interlaken, Switzerland',
      lat: 46.693,
      lng: 7.857,
      tags: ['mountain', 'adventure', 'scenic', 'family'],
      basePrice: 210,
      rating: 4.6,
      reviewCount: 98,
      img: 'https://picsum.photos/seed/104/800/600',
      imgAlt:
        'Snow-covered mountains near Interlaken in Switzerland',
      imgFallback: '⛰️',
      desc:
        'Timber chalet at the foot of the Jungfrau with hiking trails at the door.'
    },

    {
      type: 'hotel',
      name: 'Old Town Riad',
      location: 'Marrakech, Morocco',
      lat: 31.6295,
      lng: -7.9811,
      tags: ['culture', 'history', 'city', 'budget'],
      basePrice: 45,
      rating: 4.5,
      reviewCount: 176,
      img: 'https://picsum.photos/seed/105/800/600',
      imgAlt:
        'Traditional courtyard riad in Marrakech, Morocco',
      imgFallback: '🕌',
      desc:
        'A restored riad hidden in the medina, minutes from Jemaa el-Fnaa.'
    },

    {
      type: 'tour',
      name: 'Annapurna Base Camp Trek',
      location: 'Annapurna, Nepal',
      lat: 28.53,
      lng: 83.88,
      tags: ['mountain', 'adventure', 'trekking', 'nature'],
      basePrice: 480,
      rating: 4.9,
      reviewCount: 87,
      img: 'https://picsum.photos/seed/106/800/600',
      imgAlt:
        'A trekking route in the Annapurna mountain region of Nepal',
      imgFallback: '🥾',
      desc:
        '7-day guided trek through rhododendron forests to base camp.'
    },

    {
      type: 'tour',
      name: 'Kathmandu Valley Heritage Walk',
      location: 'Kathmandu, Nepal',
      lat: 27.7172,
      lng: 85.324,
      tags: ['culture', 'history', 'city', 'budget'],
      basePrice: 35,
      rating: 4.6,
      reviewCount: 154,
      img: 'https://picsum.photos/seed/107/800/600',
      imgAlt:
        'Historic temples and heritage buildings in Kathmandu, Nepal',
      imgFallback: '🛕',
      desc:
        'Full-day guided walk across three UNESCO World Heritage sites.'
    },

    {
      type: 'tour',
      name: 'Bali Volcano Sunrise Trek',
      location: 'Bali, Indonesia',
      lat: -8.2425,
      lng: 115.3752,
      tags: ['adventure', 'nature', 'scenic', 'trekking'],
      basePrice: 65,
      rating: 4.7,
      reviewCount: 203,
      img: 'https://picsum.photos/seed/108/800/600',
      imgAlt:
        'Mount Batur volcano in Bali, Indonesia',
      imgFallback: '🌋',
      desc:
        'Pre-dawn climb up Mount Batur followed by a hot-spring soak.'
    },

    {
      type: 'tour',
      name: 'Sahara Desert Camel Safari',
      location: 'Merzouga, Morocco',
      lat: 31.0801,
      lng: -4.0133,
      tags: ['adventure', 'desert', 'culture', 'scenic'],
      basePrice: 120,
      rating: 4.8,
      reviewCount: 96,
      img: 'https://picsum.photos/seed/109/800/600',
      imgAlt:
        'Camel caravan travelling across the Sahara Desert in Morocco',
      imgFallback: '🐫',
      desc:
        'Two-day camel trek with an overnight in a Berber desert camp.'
    },

    {
      type: 'tour',
      name: 'Swiss Alps Rail & Hike',
      location: 'Interlaken, Switzerland',
      lat: 46.5369,
      lng: 7.9647,
      tags: ['mountain', 'scenic', 'family', 'relaxation'],
      basePrice: 150,
      rating: 4.5,
      reviewCount: 61,
      img: 'https://picsum.photos/seed/110/800/600',
      imgAlt:
        'A mountain railway and hiking landscape in the Swiss Alps',
      imgFallback: '🚋',
      desc:
        'Scenic rail journey followed by an easy alpine ridge walk.'
    },

    {
      type: 'package',
      name: 'Nepal Culture & Trek Combo',
      location: 'Nepal',
      lat: 27.7,
      lng: 85.32,
      tags: ['mountain', 'culture', 'adventure', 'trekking'],
      basePrice: 620,
      rating: 4.8,
      reviewCount: 54,
      img: 'https://picsum.photos/seed/111/800/600',
      imgAlt:
        'Nepalese culture and trekking scenery in the Annapurna region',
      imgFallback: '🎒',
      desc:
        '10 days combining Kathmandu heritage sites with an Annapurna foothills trek.'
    },

    {
      type: 'package',
      name: 'Bali Romance Package',
      location: 'Bali, Indonesia',
      lat: -8.6905,
      lng: 115.1729,
      tags: ['beach', 'honeymoon', 'relaxation', 'luxury'],
      basePrice: 890,
      rating: 4.9,
      reviewCount: 71,
      img: 'https://picsum.photos/seed/112/800/600',
      imgAlt:
        'A romantic beachfront resort in Bali, Indonesia',
      imgFallback: '💑',
      desc:
        '5 nights beach resort with spa credit and a private sunset cruise.'
    }
  ];

  const destinations = [
    ...new Set(listings.map(listing => listing.location))
  ].map(location => {
    const inLocation = listings.filter(l => l.location === location);
    // Use the highest-rated listing in each destination as its cover photo
    // so the "Explore destinations" cards feel curated rather than random.
    const cover = [...inLocation].sort((a, b) => b.rating - a.rating)[0];
    return {
      name: location,
      listingCount: inLocation.length,
      img: cover.img,
      imgAlt: cover.imgAlt,
      imgFallback: cover.imgFallback,
      fromPrice: Math.min(...inLocation.map(l => l.basePrice))
    };
  });

  listings.forEach(listing => {
    DB.insert('listings', listing);
  });

  destinations.forEach(destination => {
    DB.insert('destinations', destination);
  });

  // Demo account for immediate testing.
  DB.insert('users', {
    name: 'Demo Traveller',
    email: 'demo@stis.travel',
    passwordHash: null,
    preferences: ['mountain', 'culture', 'adventure'],
    role: 'tourist'
  });

  DB.markSeeded();
}