import { fetchWeatherData } from './api.js';
import { computeBaselines, flagAnomalies, getMonthFromDate } from './stats.js';
import { renderChart } from './chart.js';

// Application State
let appData = [];
let monthStatsGlobal = {};
let activeVariable = 'temp';
let sensitivityK = 1.5;

// DOM Elements
const cityForm = document.getElementById('city-form');
const cityInput = document.getElementById('city-input');
const loadingOverlay = document.getElementById('loading-overlay');
const variableToggles = document.getElementById('variable-toggles');
const badges = {
  temp: document.getElementById('badge-temp'),
  precip: document.getElementById('badge-precip'),
  humidity: document.getElementById('badge-humidity'),
  windspeed: document.getElementById('badge-windspeed'),
  pressure: document.getElementById('badge-pressure')
};
const slider = document.getElementById('sensitivity-slider');
const sliderValDisplay = document.getElementById('slider-val-display');

// Summary Card Elements
const sMonth = document.getElementById('summary-month');
const sTodayVal = document.getElementById('summary-today-val');
const sMu = document.getElementById('summary-mu');
const sSigma = document.getElementById('summary-sigma');
const sBounds = document.getElementById('summary-bounds');
const sZscore = document.getElementById('summary-zscore');
const sVerdictLabel = document.getElementById('summary-verdict-label');

// Export CSV elements
const dropZone = document.getElementById('drop-zone');
const csvFileInput = document.getElementById('csv-file-input');
const exportBtn = document.getElementById('export-btn');

// Months Array
const monthNames = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

// Event Listeners
cityForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const city = cityInput.value.trim();
  if (!city) return;
  await loadRemoteData(city);
});

slider.addEventListener('input', (e) => {
  sensitivityK = parseFloat(e.target.value);
  sliderValDisplay.textContent = `k=${sensitivityK.toFixed(1)}`;
  if (appData.length > 0) {
    processAndRender();
  }
});

variableToggles.addEventListener('click', (e) => {
  const btn = e.target.closest('.toggle-pill');
  if (!btn) return;
  for (let b of variableToggles.querySelectorAll('.toggle-pill')) {
    b.classList.remove('active');
  }
  btn.classList.add('active');
  activeVariable = btn.dataset.var;
  if (appData.length > 0) {
    processAndRender();
  }
});

// CSV Upload logic
dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('dragover');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  if (e.dataTransfer.files.length) {
    handleCSV(e.dataTransfer.files[0]);
  }
});
csvFileInput.addEventListener('change', (e) => {
  if (e.target.files.length) {
    handleCSV(e.target.files[0]);
  }
});

// CSV Export logic
exportBtn.addEventListener('click', exportAnomalies);

async function loadRemoteData(city) {
  loadingOverlay.classList.remove('hidden');
  try {
    const rawData = await fetchWeatherData(city);
    appData = rawData;
    cityInput.value = '';
    cityInput.placeholder = city.toUpperCase();
    exportBtn.disabled = false;
    processAndRender();
  } catch (err) {
    alert(err.message);
  } finally {
    loadingOverlay.classList.add('hidden');
  }
}

function handleCSV(file) {
  loadingOverlay.classList.remove('hidden');
  Papa.parse(file, {
    header: true,
    skipEmptyLines: true,
    complete: function(results) {
      if (!results.data || !results.data.length) {
        alert("Empty or invalid CSV.");
        loadingOverlay.classList.add('hidden');
        return;
      }
      
      const firstRow = results.data[0];
      const requiredCols = ['datetime', 'temp', 'precip', 'humidity', 'windspeed', 'pressure'];
      const missing = requiredCols.filter(c => !(c in firstRow));
      if (missing.length) {
        alert(`CSV missing required columns: ${missing.join(', ')}`);
        loadingOverlay.classList.add('hidden');
        return;
      }

      appData = results.data.map(d => ({
        datetime: d.datetime,
        temp: parseFloat(d.temp) || 0,
        precip: parseFloat(d.precip) || 0,
        humidity: parseFloat(d.humidity) || 0,
        windspeed: parseFloat(d.windspeed) || 0,
        pressure: parseFloat(d.pressure) || 0
      }));

      // Sort by datetime
      appData.sort((a, b) => new Date(a.datetime) - new Date(b.datetime));
      
      cityInput.placeholder = "FILE LOADED";
      exportBtn.disabled = false;
      processAndRender();
      loadingOverlay.classList.add('hidden');
    },
    error: function(err) {
      alert("Error parsing CSV");
      loadingOverlay.classList.add('hidden');
    }
  });
}

function processAndRender() {
  // Update badges counts for all vars
  updateBadges();

  const baselines = computeBaselines(appData, activeVariable);
  const flaggedData = flagAnomalies(appData, activeVariable, baselines, sensitivityK);
  
  renderChart('anomaly-chart', flaggedData, activeVariable);
  updateSummaryCard(flaggedData);
}

function updateBadges() {
  const vars = ['temp', 'precip', 'humidity', 'windspeed', 'pressure'];
  vars.forEach(v => {
    const baselines = computeBaselines(appData, v);
    const flaggedData = flagAnomalies(appData, v, baselines, sensitivityK);
    const anomaliesCount = flaggedData.filter(d => d.severity !== 'normal').length;
    
    const badge = badges[v];
    if (anomaliesCount > 0) {
      badge.textContent = anomaliesCount;
      badge.classList.add('has-anomalies');
    } else {
      badge.classList.remove('has-anomalies');
    }
  });
}

function updateSummaryCard(flaggedData) {
  const todayEntry = flaggedData[flaggedData.length - 1];
  const m = getMonthFromDate(todayEntry.datetime);
  
  sMonth.textContent = monthNames[m];
  sTodayVal.textContent = todayEntry[activeVariable].toFixed(1);
  sMu.textContent = todayEntry.mean.toFixed(2);
  sSigma.textContent = todayEntry.stdDev.toFixed(2);
  sBounds.textContent = `[${todayEntry.lowerBound.toFixed(1)}, ${todayEntry.upperBound.toFixed(1)}]`;
  sZscore.textContent = todayEntry.zScore.toFixed(2);
  
  sVerdictLabel.textContent = `VERDICT: ${todayEntry.severity.toUpperCase()}`;
  sVerdictLabel.className = `verdict-label verdict-${todayEntry.severity}`;
}

function exportAnomalies() {
  if (appData.length === 0) return;
  const baselines = computeBaselines(appData, activeVariable);
  const flaggedData = flagAnomalies(appData, activeVariable, baselines, sensitivityK);
  
  const anomaliesOnly = flaggedData.filter(d => d.severity !== 'normal').map(d => ({
    date: d.datetime,
    variable: activeVariable,
    value: d[activeVariable],
    z_score: d.zScore.toFixed(2),
    iqr_verdict: 'OUTLIER',
    severity: d.severity.toUpperCase()
  }));

  if (anomaliesOnly.length === 0) {
    alert("No anomalies to export at current sensitivity limit.");
    return;
  }

  const csvStr = Papa.unparse(anomaliesOnly);
  const blob = new Blob([csvStr], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `anomalies_${activeVariable}_k${sensitivityK}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
