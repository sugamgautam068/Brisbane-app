/* =====================================================================
   bookings.js — (Functional Req: Booking Management)
   Statuses: pending -> confirmed (after payment) -> completed | cancelled
   ===================================================================== */

const Bookings = (() => {
  function create({ userId, listingId, startDate, endDate, guests }) {
    const listing = DB.getById('listings', listingId);
    if (!listing) throw new Error('Listing not found.');
    if (!startDate) throw new Error('Please choose a start date.');
    if (new Date(startDate) < new Date(new Date().toDateString())) {
      throw new Error('Start date cannot be in the past.');
    }
    if (!guests || guests < 1) throw new Error('At least one guest is required.');

    const nights = endDate ? Math.max(1, Math.round((new Date(endDate) - new Date(startDate)) / 86400000)) : 1;
    const unitPrice = listing.type === 'hotel' ? listing.basePrice * nights : listing.basePrice;
    const total = +(unitPrice * guests).toFixed(2);

    const booking = DB.insert('bookings', {
      userId, listingId, listingName: listing.name, listingType: listing.type,
      startDate, endDate: endDate || startDate, guests, nights: listing.type === 'hotel' ? nights : null,
      total, status: 'pending'
    });

    Notifications.push(userId, 'booking', `Booking request created for ${listing.name}. Complete payment to confirm.`);
    return booking;
  }

  function modify(bookingId, patch) {
    const booking = DB.getById('bookings', bookingId);
    if (!booking) throw new Error('Booking not found.');
    if (booking.status === 'cancelled') throw new Error('Cancelled bookings cannot be modified.');
    const updated = DB.update('bookings', bookingId, patch);
    Notifications.push(booking.userId, 'booking', `Booking for ${booking.listingName} was updated.`);
    return updated;
  }

  function cancel(bookingId) {
    const booking = DB.getById('bookings', bookingId);
    if (!booking) throw new Error('Booking not found.');
    const updated = DB.update('bookings', bookingId, { status: 'cancelled' });
    Notifications.push(booking.userId, 'booking', `Booking for ${booking.listingName} was cancelled.`);
    return updated;
  }

  function confirm(bookingId) {
    return DB.update('bookings', bookingId, { status: 'confirmed' });
  }

  function listFor(userId) {
    return DB.filter('bookings', b => b.userId === userId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  return { create, modify, cancel, confirm, listFor };
})();
