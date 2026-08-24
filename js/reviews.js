/* =====================================================================
   reviews.js — (Functional Req: Reviews and Ratings)
   ===================================================================== */

const Reviews = (() => {
  function submit({ userId, listingId, rating, comment }) {
    rating = Number(rating);
    if (!rating || rating < 1 || rating > 5) throw new Error('Rating must be between 1 and 5.');
    if (!comment || comment.trim().length < 5) throw new Error('Please write at least a short comment (5+ characters).');

    const listing = DB.getById('listings', listingId);
    if (!listing) throw new Error('Listing not found.');

    const review = DB.insert('reviews', { userId, listingId, rating, comment: comment.trim() });
    recalculate(listingId);
    Notifications.push(userId, 'review', `Thanks for reviewing ${listing.name}!`);
    return review;
  }

  function recalculate(listingId) {
    // Blend the new set of on-platform reviews into the listing's displayed
    // rating using a weighted average against its existing (seed) review
    // volume, then bump the visible review count by one per submission.
    const listing = DB.getById('listings', listingId);
    if (!listing) return;
    const onPlatform = DB.filter('reviews', r => r.listingId === listingId);
    const onPlatformAvg = onPlatform.reduce((s, r) => s + r.rating, 0) / onPlatform.length;
    const priorWeight = Math.max(0, listing.reviewCount - onPlatform.length);
    const blended = (listing.rating * priorWeight + onPlatformAvg * onPlatform.length) / (priorWeight + onPlatform.length);
    DB.update('listings', listingId, {
      rating: +blended.toFixed(1),
      reviewCount: listing.reviewCount + 1
    });
  }

  function listFor(listingId) {
    return DB.filter('reviews', r => r.listingId === listingId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  function byUser(userId) {
    return DB.filter('reviews', r => r.userId === userId);
  }

  return { submit, listFor, byUser };
})();
