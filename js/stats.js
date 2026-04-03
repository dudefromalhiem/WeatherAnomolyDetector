/**
 * stats.js
 * Contains statistical functions (Mean, StdDev, IQR, Z-Score) for anomaly detection.
 */

// Helper to get month index from a datetime string (YYYY-MM-DD)
export function getMonthFromDate(datetimeStr) {
  // extract month (0-11)
  return new Date(datetimeStr).getMonth();
}

// Calculate mean
function getMean(arr) {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

// Calculate standard deviation (population)
function getStdDev(arr, mean) {
  if (arr.length <= 1) return 0;
  const variance = arr.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / arr.length;
  return Math.sqrt(variance);
}

// Sort for quartiles
function asc(arr) {
  return [...arr].sort((a, b) => a - b);
}

// Get quartile
function getQuartile(sortedArr, q) {
  if (sortedArr.length === 0) return 0;
  const pos = (sortedArr.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sortedArr[base + 1] !== undefined) {
    return sortedArr[base] + rest * (sortedArr[base + 1] - sortedArr[base]);
  } else {
    return sortedArr[base];
  }
}

/**
 * Compute the baseline stats for a specific variable, grouped by month.
 * @param {Array} data - Array of day objects containing {datetime, temp, etc}
 * @param {String} activeVar - The variable to analyze (e.g. 'temp', 'precip')
 * @returns {Object} Stats object configured per month (0-11)
 */
export function computeBaselines(data, activeVar) {
  const valuesByMonth = Array.from({ length: 12 }, () => []);

  // Exclude the very last data point when building the historical baseline
  // The last data point is "today"
  const historicalData = data.slice(0, -1);

  historicalData.forEach(day => {
    const m = getMonthFromDate(day.datetime);
    if (!isNaN(day[activeVar])) {
      valuesByMonth[m].push(day[activeVar]);
    }
  });

  const monthStats = {};

  valuesByMonth.forEach((vals, month) => {
    const sorted = asc(vals);
    const mean = getMean(vals);
    const stdDev = getStdDev(vals, mean);
    
    let q1 = getQuartile(sorted, 0.25);
    let q3 = getQuartile(sorted, 0.75);
    
    // Fallback for missing/sparse data
    if (vals.length < 4) {
      q1 = sorted[0] || 0;
      q3 = sorted[sorted.length - 1] || 0;
    }
    
    const iqr = q3 - q1;

    monthStats[month] = {
      mean,
      stdDev,
      q1,
      q3,
      iqr
    };
  });

  return monthStats;
}

/**
 * Detect anomalies against the given baselines.
 * Severities:
 *   Normal: |Z| <= 2 and within IQR (k multiplier)
 *   Moderate: |Z| > 2 or outside IQR (k=1.5)
 *   Severe: |Z| > 3 or outside IQR (k=1.0 - wait, instructions say Sever is k=1.0? 
 *      Actually, instructions say: "Moderate > outside IQR k=1.5, Severe > outside IQR k=1.0". Wait, lower k means MORE points are anomalies. But wait! The k is dynamic from the slider. Let's make the primary IQR bounds driven by the slider `k` multiplier. The slider sets the k multiplier.)
 * 
 * Instructions:
 *   Normal   → cyan point  (|Z| ≤ 2,  within IQR bounds)
 *   Moderate → amber point (|Z| > 2,  outside IQR k=1.5) -- wait, slider controls 'k' real time.
 *   Let's define logic:
 *   The IQR bounds are computed dynamically given `k`.
 *   lower = Q1 - k * IQR
 *   upper = Q3 + k * IQR
 *   If value < lower or value > upper -> Anomaly!
 *   If it's an anomaly, we check if k=sliderVal.
 *   Let's refine:
 *   If value is outside Q1 - k*IQR and Q3 + k*IQR, it's flagged.
 *   Wait, instructions said:
 *   - Normal → cyan point (|Z| ≤ 2, within IQR bounds)
 *   - Moderate → amber point (|Z| > 2, outside IQR k=1.5)
 *   - Severe → red point (|Z| > 3, outside IQR k=1.0)
 *   If the slider controls the 'k', we just check if it's outside the user-defined `k` bounds.
 *   If it is outside the user's `k` bound, it's an anomaly.
 *   We categorize it into moderate or severe based on Z-Score to satisfy both requests simply:
 *   If flagged by IQR(user_k):
 *     If |Z| > 3 -> Severe
 *     Else -> Moderate
 *   If not flagged by IQR(user_k):
 *     Normal
 */
export function flagAnomalies(data, activeVar, monthStats, k) {
  return data.map(day => {
    const val = day[activeVar];
    const m = getMonthFromDate(day.datetime);
    const stats = monthStats[m];

    const zScore = stats.stdDev > 0 ? (val - stats.mean) / stats.stdDev : 0;
    
    const lowerBound = stats.q1 - (k * stats.iqr);
    const upperBound = stats.q3 + (k * stats.iqr);

    let isOutlierIQR = (val < lowerBound || val > upperBound);
    
    let severity = 'normal';
    
    if (isOutlierIQR) {
      if (Math.abs(zScore) > 3) {
        severity = 'severe';
      } else {
        severity = 'moderate';
      }
    }

    return {
      ...day,
      zScore,
      lowerBound,
      upperBound,
      severity,
      mean: stats.mean,
      stdDev: stats.stdDev,
      iqr: stats.iqr
    };
  });
}
