/* =====================================================================
   payments.js — (Functional Req: Online Payment)
   ---------------------------------------------------------------------
   No real payment processor can be reached from a static front end, so
   this simulates a gateway: it validates card input properly (Luhn
   checksum, expiry, CVC) the way a real integration (Stripe/PayPal
   style) would before ever sending data over the wire, then produces a
   receipt record. Card numbers are NEVER stored — only a masked last4.
   ===================================================================== */

const Payments = (() => {
  function luhnValid(numberStr) {
    const digits = numberStr.replace(/\s+/g, '');
    if (!/^\d{13,19}$/.test(digits)) return false;
    let sum = 0, alt = false;
    for (let i = digits.length - 1; i >= 0; i--) {
      let d = parseInt(digits[i], 10);
      if (alt) { d *= 2; if (d > 9) d -= 9; }
      sum += d; alt = !alt;
    }
    return sum % 10 === 0;
  }

  function validateExpiry(mmYY) {
    const m = /^(\d{2})\/(\d{2})$/.exec(mmYY || '');
    if (!m) return false;
    const month = parseInt(m[1], 10), year = 2000 + parseInt(m[2], 10);
    if (month < 1 || month > 12) return false;
    const expiry = new Date(year, month, 0, 23, 59, 59);
    return expiry >= new Date();
  }

  function validateCard({ cardName, cardNumber, expiry, cvc }) {
    if (!cardName || !cardName.trim()) throw new Error('Enter the name on the card.');
    if (!luhnValid(cardNumber)) throw new Error('Card number is invalid.');
    if (!validateExpiry(expiry)) throw new Error('Card expiry is invalid or in the past.');
    if (!/^\d{3,4}$/.test(cvc || '')) throw new Error('CVC must be 3 or 4 digits.');
  }

  /** Simulates gateway latency and returns a Promise resolving to a receipt. */
  function process({ bookingId, method, cardName, cardNumber, expiry, cvc }) {
    return new Promise((resolve, reject) => {
      try {
        const booking = DB.getById('bookings', bookingId);
        if (!booking) throw new Error('Booking not found.');
        if (booking.status === 'confirmed') throw new Error('This booking is already paid.');

        if (method === 'card') validateCard({ cardName, cardNumber, expiry, cvc });

        setTimeout(() => {
          const last4 = method === 'card' ? cardNumber.replace(/\s+/g, '').slice(-4) : null;
          const payment = DB.insert('payments', {
            bookingId, userId: booking.userId, amount: booking.total,
            method, last4, status: 'succeeded',
            reference: `PAY-${Date.now().toString(36).toUpperCase()}`
          });
          Bookings.confirm(bookingId);
          Notifications.push(booking.userId, 'payment', `Payment of $${booking.total.toFixed(2)} for ${booking.listingName} succeeded. Ref ${payment.reference}.`);
          resolve(payment);
        }, 900);
      } catch (err) { reject(err); }
    });
  }

  function receiptsFor(userId) {
    return DB.filter('payments', p => p.userId === userId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  return { process, receiptsFor, luhnValid, validateExpiry };
})();
