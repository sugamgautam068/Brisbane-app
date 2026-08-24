/* =====================================================================
   map.js — Interactive map module (Leaflet + OpenStreetMap tiles).
   ---------------------------------------------------------------------
   Leaflet is free, keyless, and loaded from a CDN in index.html
   (see the <link>/<script> tags for leaflet in <head>/before app.js).
   This module only ever touches the DOM node it's given and keeps its
   own registry of live map instances so re-rendering the same
   container (e.g. re-visiting the Map page) doesn't throw Leaflet's
   "Map container is already initialized" error.
   ===================================================================== */

const TripMap = (() => {
  const instances = {};

  function destroy(containerId) {
    if (instances[containerId]) {
      instances[containerId].remove();
      delete instances[containerId];
    }
  }

  function baseMap(containerId, center, zoom) {
    destroy(containerId);
    const map = L.map(containerId, { scrollWheelZoom: false }).setView(center, zoom);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
    instances[containerId] = map;
    return map;
  }

  function popupHtml(listing) {
    const price = listing.type === 'hotel' ? `$${listing.basePrice}/night` : `$${listing.basePrice}/person`;
    return `
      <div class="map-popup">
        <div class="map-popup__title">${listing.name}</div>
        <div class="map-popup__meta">${listing.location} · ★ ${listing.rating}</div>
        <div class="map-popup__price">${price}</div>
        <button class="btn btn-primary btn-sm map-popup__btn" data-map-view="${listing.id}">View</button>
      </div>`;
  }

  /** Wires the "View" button inside a just-opened Leaflet popup back to the app. */
  function wirePopup(map, onView) {
    map.on('popupopen', (e) => {
      const btn = e.popup.getElement()?.querySelector('[data-map-view]');
      if (btn && onView) btn.onclick = () => onView(btn.dataset.mapView);
    });
  }

  return {
    /** Plots every given listing (with lat/lng) as its own marker. */
    renderListings(containerId, listings, { onView } = {}) {
      const geoListings = listings.filter(l => typeof l.lat === 'number' && typeof l.lng === 'number');
      if (!geoListings.length) return null;

      const map = baseMap(containerId, [geoListings[0].lat, geoListings[0].lng], 3);
      wirePopup(map, onView);

      const bounds = [];
      geoListings.forEach(listing => {
        const marker = L.marker([listing.lat, listing.lng]).addTo(map);
        marker.bindPopup(popupHtml(listing));
        bounds.push([listing.lat, listing.lng]);
      });
      if (bounds.length > 1) map.fitBounds(bounds, { padding: [30, 30] });
      return map;
    },

    /** Plots an itinerary's stops in day/time order and connects them with a route line. */
    renderItinerary(containerId, itinerary, listingLookup, { onView } = {}) {
      const ordered = itinerary.stops
        .filter(s => s.listingId && listingLookup(s.listingId))
        .slice()
        .sort((a, b) => (a.day - b.day) || String(a.time || '').localeCompare(String(b.time || '')));

      if (!ordered.length) return null;

      const first = listingLookup(ordered[0].listingId);
      const map = baseMap(containerId, [first.lat, first.lng], 6);
      wirePopup(map, onView);

      const latlngs = [];
      ordered.forEach((stop, i) => {
        const listing = listingLookup(stop.listingId);
        if (!listing || typeof listing.lat !== 'number') return;
        const icon = L.divIcon({
          className: 'map-stop-icon',
          html: `<span>${i + 1}</span>`,
          iconSize: [26, 26]
        });
        const marker = L.marker([listing.lat, listing.lng], { icon }).addTo(map);
        marker.bindPopup(popupHtml(listing));
        latlngs.push([listing.lat, listing.lng]);
      });

      if (latlngs.length > 1) {
        L.polyline(latlngs, { color: '#C99A3B', weight: 3, dashArray: '6 8' }).addTo(map);
        map.fitBounds(latlngs, { padding: [40, 40] });
      }
      return map;
    },

    destroy
  };
})();
