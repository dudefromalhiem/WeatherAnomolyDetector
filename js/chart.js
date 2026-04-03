/**
 * chart.js
 * Wrapper for Chart.js rendering
 */

let chartInstance = null;

// CSS Variables extraction for Chart.js
const styles = getComputedStyle(document.documentElement);
const colorCyan = styles.getPropertyValue('--accent-cyan').trim() || '#00e5ff';
const colorNeon = styles.getPropertyValue('--accent-neon').trim() || '#39ff14';
const colorAmber = styles.getPropertyValue('--severity-amber').trim() || '#ffb800';
const colorRed = styles.getPropertyValue('--severity-red').trim() || '#ff2346';
const colorPanel = styles.getPropertyValue('--bg-panel').trim() || '#0a1628';
const colorText = styles.getPropertyValue('--text-primary').trim() || '#e8f4ff';
const colorMuted = styles.getPropertyValue('--text-muted').trim() || '#5a7fa8';

export function renderChart(canvasId, dataList, activeVar) {
  const ctx = document.getElementById(canvasId).getContext('2d');

  if (chartInstance) {
    chartInstance.destroy();
  }

  const labels = dataList.map(d => d.datetime);
  const dataPoints = dataList.map(d => d[activeVar]);

  // Point styling based on severity and position (last = live)
  const pointColors = dataList.map((d, i) => {
    if (i === dataList.length - 1) return colorNeon; // Today's live marker
    if (d.severity === 'severe') return colorRed;
    if (d.severity === 'moderate') return colorAmber;
    return colorCyan; // Normal
  });

  const pointRadii = dataList.map((d, i) => {
    if (i === dataList.length - 1) return 8; // Pulsing handled by CSS if possible, else just larger
    if (d.severity !== 'normal') return 6;
    return 1;
  });

  const pointBorderColors = dataList.map((d, i) => {
    if (i === dataList.length - 1) return '#ffffff';
    if (d.severity !== 'normal') return colorPanel;
    return colorCyan;
  });

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [{
        label: activeVar.toUpperCase(),
        data: dataPoints,
        borderColor: colorCyan,
        backgroundColor: 'rgba(0, 229, 255, 0.05)',
        borderWidth: 1.5,
        tension: 0.3,
        fill: true,
        pointBackgroundColor: pointColors,
        pointBorderColor: pointBorderColors,
        pointRadius: pointRadii,
        pointHoverRadius: pointRadii.map(r => r + 2),
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: colorPanel,
          titleColor: colorCyan,
          bodyColor: colorText,
          borderColor: colorCyan,
          borderWidth: 1,
          titleFont: { family: 'Orbitron', size: 13 },
          bodyFont: { family: 'IBM Plex Mono', size: 12 },
          callbacks: {
            title: function(context) {
              return context[0].label; // Datetime
            },
            afterBody: function(context) {
              const idx = context[0].dataIndex;
              const d = dataList[idx];
              const isToday = idx === dataList.length - 1;
              let suffix = isToday ? '\n[TODAY LIVE READING]' : '';
              return `\nZ-Score: ${d.zScore.toFixed(2)}\nVerdict: ${d.severity.toUpperCase()}${suffix}`;
            }
          }
        }
      },
      scales: {
        x: {
          ticks: { color: colorMuted, maxTicksLimit: 12, maxRotation: 45, minRotation: 45, font: { family: 'IBM Plex Mono' } },
          grid: { color: 'rgba(90, 127, 168, 0.1)' }
        },
        y: {
          ticks: { color: colorMuted, font: { family: 'IBM Plex Mono' } },
          grid: { color: 'rgba(90, 127, 168, 0.1)' }
        }
      },
      animation: {
        duration: 400
      }
    }
  });
}
