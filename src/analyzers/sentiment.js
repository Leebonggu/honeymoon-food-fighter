import Sentiment from 'sentiment';

const sentiment = new Sentiment();

/**
 * Analyze sentiment of review texts
 * @param {string[]} reviews - Array of review texts
 * @returns {number} - Normalized sentiment score (-1.0 to 1.0)
 */
export function analyzeReviews(reviews) {
  if (!reviews || reviews.length === 0) {
    return 0;
  }

  const results = reviews.map(review => sentiment.analyze(review));

  // Calculate average comparative score (normalized by word count)
  const avgComparative = results.reduce((sum, result) => sum + result.comparative, 0) / results.length;

  // Clamp to -1.0 to 1.0 range
  return Math.max(-1, Math.min(1, avgComparative));
}

/**
 * Get sentiment label
 * @param {number} score - Sentiment score (-1.0 to 1.0)
 * @returns {string} - Sentiment label
 */
export function getSentimentLabel(score) {
  if (score > 0.3) return 'Positive';
  if (score < -0.3) return 'Negative';
  return 'Neutral';
}
