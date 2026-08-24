/* =====================================================================
   recommendations.js — (Functional Req: AI-Based Recommendation)
   ---------------------------------------------------------------------
   Implements the hybrid approach identified as strongest in the
   literature review (content-based + collaborative signal + context),
   entirely client-side so it is transparent and inspectable:

   score(listing) =
        0.55 * tagAffinity        (content-based: overlap between the
                                    traveller's stated + inferred
                                    interests and the listing's tags)
      + 0.25 * socialProof        (collaborative signal: normalised
                                    rating weighted by review volume)
      + 0.20 * contextBoost       (context-aware: season / budget fit)

   Interests are inferred from three sources, each contributing tags:
     1) preferences the user selected at signup
     2) tags of listings the user has booked
     3) tags of listings the user rated 4★ or higher
   ===================================================================== */

const Recommendations = (() => {
  function inferInterestWeights(user) {
    const weights = {};
    const bump = (tag, amount) => { weights[tag] = (weights[tag] || 0) + amount; };

    (user.preferences || []).forEach(t => bump(t, 3));

    DB.filter('bookings', b => b.userId === user.id).forEach(b => {
      const listing = DB.getById('listings', b.listingId);
      if (listing) listing.tags.forEach(t => bump(t, 2));
    });

    DB.filter('reviews', r => r.userId === user.id && r.rating >= 4).forEach(r => {
      const listing = DB.getById('listings', r.listingId);
      if (listing) listing.tags.forEach(t => bump(t, 2.5));
    });

    return weights;
  }

  function tagAffinity(listing, weights) {
    const total = Object.values(weights).reduce((a, b) => a + b, 0);
    if (total === 0) return 0.3; // neutral baseline for brand-new users (cold start)
    const matched = listing.tags.reduce((sum, t) => sum + (weights[t] || 0), 0);
    return Math.min(1, matched / total);
  }

  function socialProof(listing) {
    const ratingScore = listing.rating / 5;
    const volumeConfidence = Math.min(1, listing.reviewCount / 150);
    return ratingScore * (0.6 + 0.4 * volumeConfidence);
  }

  function contextBoost(listing, { season, budget } = {}) {
    let boost = 0.5;
    if (budget && listing.basePrice <= budget) boost += 0.3;
    if (budget && listing.basePrice > budget) boost -= 0.3;
    if (season === 'winter' && listing.tags.includes('mountain')) boost += 0.2;
    if (season === 'summer' && listing.tags.includes('beach')) boost += 0.2;
    return Math.max(0, Math.min(1, boost));
  }

  function currentSeason() {
    const m = new Date().getMonth();
    if ([11, 0, 1].includes(m)) return 'winter';
    if ([5, 6, 7].includes(m)) return 'summer';
    return 'shoulder';
  }

  /** Returns top-N ranked listings for a user, each annotated with a score and "why" explanation. */
  function forUser(user, { limit = 6, budget = null, excludeBooked = true } = {}) {
    const weights = inferInterestWeights(user);
    const bookedIds = new Set(DB.filter('bookings', b => b.userId === user.id).map(b => b.listingId));
    const season = currentSeason();

    let pool = DB.all('listings');
    if (excludeBooked) pool = pool.filter(l => !bookedIds.has(l.id));

    const ranked = pool.map(listing => {
      const affinity = tagAffinity(listing, weights);
      const proof = socialProof(listing);
      const context = contextBoost(listing, { season, budget });
      const score = 0.55 * affinity + 0.25 * proof + 0.20 * context;

      const topTag = listing.tags.find(t => weights[t]) || listing.tags[0];
      const why = affinity > 0.4
        ? `Matches your interest in ${topTag}`
        : proof > 0.7
          ? 'Highly rated by other travellers'
          : `Popular for ${season === 'shoulder' ? 'this season' : season} travel`;

      return { ...listing, _score: score, _why: why };
    });

    ranked.sort((a, b) => b._score - a._score);
    return ranked.slice(0, limit);
  }

  return { forUser, inferInterestWeights, currentSeason };
})();
