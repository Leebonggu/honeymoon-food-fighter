/**
 * Weight configuration for scoring
 * Since review count is hard to extract, using rating and sentiment only
 */
const WEIGHTS = {
  W1_RATING: 0.7,        // 평점 (70%)
  W2_REVIEW_COUNT: 0.0,  // 리뷰수 (disabled)
  W3_SENTIMENT: 0.3      // 감정 (30%)
};

/**
 * Calculate weighted score for a place
 * @param {Object} place - Place data
 * @param {number} place.rating - Rating (1.0-5.0)
 * @param {number} place.reviewCount - Number of reviews
 * @param {number} place.sentimentScore - Sentiment score (-1.0 to 1.0)
 * @param {number} maxReviewCount - Maximum review count for normalization
 * @returns {number} - Weighted score (0-1)
 */
export function calculateWeightedScore(place, maxReviewCount) {
  const { rating, reviewCount = 0, sentimentScore = 0 } = place;

  // Normalize values to 0-1 range
  const normalizedRating = (rating || 0) / 5;
  const normalizedSentiment = (sentimentScore + 1) / 2;

  // Calculate weighted score (rating + sentiment only)
  const weightedScore =
    (normalizedRating * WEIGHTS.W1_RATING) +
    (normalizedSentiment * WEIGHTS.W3_SENTIMENT);

  return Math.round(weightedScore * 100) / 100; // Round to 2 decimals
}

/**
 * Calculate scores for all places and sort by score
 * @param {Array} places - Array of place objects
 * @returns {Array} - Sorted array with weighted scores
 */
export function scoreAndSortPlaces(places) {
  if (!places || places.length === 0) {
    return [];
  }

  // Find max review count for normalization
  const maxReviewCount = Math.max(...places.map(p => p.reviewCount || 0));

  // Calculate weighted scores
  const scoredPlaces = places.map(place => ({
    ...place,
    weightedScore: calculateWeightedScore(place, maxReviewCount)
  }));

  // Sort by weighted score (descending)
  return scoredPlaces.sort((a, b) => b.weightedScore - a.weightedScore);
}

export { WEIGHTS };
