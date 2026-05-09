const sources = [
  { key: 'solar', label: '太陽能', value: 30, carbon: 45, color: '#ffd36b' },
  { key: 'wind', label: '風力', value: 25, carbon: 12, color: '#65e6c2' },
  { key: 'nuclear', label: '核能', value: 15, carbon: 12, color: '#b69cff' },
  { key: 'hydro', label: '水力', value: 10, carbon: 24, color: '#5cc8ff' },
  { key: 'gas', label: '天然氣', value: 12, carbon: 490, color: '#ffad66' },
  { key: 'coal', label: '燃煤', value: 8, carbon: 820, color: '#ff8d8d' },
];

const baselineTemp = 1.30;
const netZeroCarbonTarget = 40;
const defaultMix = sources.map((source) => source.value);
const controls = document.querySelector('#controls');
const chart = document.querySelector('#tempChart');
const ctx = chart.getContext('2d');
const legend = document.querySelector('#legend');

const elements = {
  totalPercent: document.querySelector('#totalPercent'),
  temp2050: document.querySelector('#temp2050'),
  carbon2050: document.querySelector('#carbon2050'),
  cleanShare: document.querySelector('#cleanShare'),
  netZeroGap: document.querySelector('#netZeroGap'),
  scenarioLabel: document.querySelector('#scenarioLabel'),
  resetBtn: document.querySelector('#resetBtn'),
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function normalizeMix(changedIndex, nextValue) {
  const oldValue = sources[changedIndex].value;
  const delta = nextValue - oldValue;
  sources[changedIndex].value = nextValue;

  const adjustable = sources
    .map((source, index) => ({ source, index }))
    .filter((item) => item.index !== changedIndex && item.source.value > 0);
  const adjustableTotal = adjustable.reduce((sum, item) => sum + item.source.value, 0);

  adjustable.forEach((item) => {
    const share = adjustableTotal === 0 ? 1 / adjustable.length : item.source.value / adjustableTotal;
    item.source.value = clamp(item.source.value - delta * share, 0, 100);
  });

  const total = sources.reduce((sum, source) => sum + source.value, 0);
  const correction = 100 - total;
  const correctionTarget = sources.find((_, index) => index !== changedIndex) ?? sources[changedIndex];
  correctionTarget.value = clamp(correctionTarget.value + correction, 0, 100);
}

function carbonIntensity() {
  return sources.reduce((sum, source) => sum + (source.value / 100) * source.carbon, 0);
}

function cleanShare() {
  return sources
    .filter((source) => source.carbon <= netZeroCarbonTarget)
    .reduce((sum, source) => sum + source.value, 0);
}

function buildSeries() {
  const intensity2050 = carbonIntensity();
  const businessAsUsual = 390;
  const years = [];
  const temps = [];
  const emissions = [];

  for (let year = 2026; year <= 2050; year += 1) {
    const progress = (year - 2026) / (2050 - 2026);
    const curvedProgress = 1 - Math.pow(1 - progress, 1.65);
    const intensity = businessAsUsual + (intensity2050 - businessAsUsual) * curvedProgress;
    const annualForcing = (intensity - netZeroCarbonTarget) / 350;
    const temp = baselineTemp + 0.52 * progress * annualForcing;
    years.push(year);
    emissions.push(intensity);
    temps.push(temp);
  }

  return { years, temps, emissions };
}

function scenarioText(temp, clean) {
  if (temp <= baselineTemp - 0.05 && clean >= 82) return '降溫路徑';
  if (temp <= baselineTemp + 0.1) return '接近淨零';
  if (temp <= baselineTemp + 0.28) return '轉型中';
  return '高升溫風險';
}

function drawChart(series) {
  const rect = chart.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  chart.width = Math.max(640, Math.floor(rect.width * dpr));
  chart.height = Math.max(260, Math.floor(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const width = chart.width / dpr;
  const height = chart.height / dpr;
  const pad = { top: 28, right: 22, bottom: 42, left: 54 };
  const plotWidth = width - pad.left - pad.right;
  const plotHeight = height - pad.top - pad.bottom;
  const minTemp = Math.min(1.05, ...series.temps) - 0.03;
  const maxTemp = Math.max(1.75, ...series.temps) + 0.03;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(5, 12, 22, 0.28)';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 1;
  ctx.fillStyle = 'rgba(237,246,255,0.62)';
  ctx.font = '12px system-ui, sans-serif';

  for (let i = 0; i <= 4; i += 1) {
    const y = pad.top + (plotHeight / 4) * i;
    const temp = maxTemp - ((maxTemp - minTemp) / 4) * i;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(width - pad.right, y);
    ctx.stroke();
    ctx.fillText(`${temp.toFixed(2)}°C`, 10, y + 4);
  }

  const yearTicks = [2026, 2030, 2035, 2040, 2045, 2050];
  yearTicks.forEach((year) => {
    const x = pad.left + ((year - 2026) / 24) * plotWidth;
    ctx.fillStyle = 'rgba(237,246,255,0.58)';
    ctx.fillText(String(year), x - 15, height - 16);
  });

  const zeroY = pad.top + ((maxTemp - baselineTemp) / (maxTemp - minTemp)) * plotHeight;
  ctx.strokeStyle = 'rgba(101,230,194,0.36)';
  ctx.setLineDash([6, 7]);
  ctx.beginPath();
  ctx.moveTo(pad.left, zeroY);
  ctx.lineTo(width - pad.right, zeroY);
  ctx.stroke();
  ctx.setLineDash([]);

  const gradient = ctx.createLinearGradient(0, pad.top, 0, height - pad.bottom);
  gradient.addColorStop(0, 'rgba(255,141,141,0.30)');
  gradient.addColorStop(1, 'rgba(101,230,194,0.04)');

  ctx.beginPath();
  series.temps.forEach((temp, index) => {
    const x = pad.left + (index / (series.temps.length - 1)) * plotWidth;
    const y = pad.top + ((maxTemp - temp) / (maxTemp - minTemp)) * plotHeight;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.lineTo(width - pad.right, height - pad.bottom);
  ctx.lineTo(pad.left, height - pad.bottom);
  ctx.closePath();
  ctx.fillStyle = gradient;
  ctx.fill();

  ctx.beginPath();
  series.temps.forEach((temp, index) => {
    const x = pad.left + (index / (series.temps.length - 1)) * plotWidth;
    const y = pad.top + ((maxTemp - temp) / (maxTemp - minTemp)) * plotHeight;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = '#65e6c2';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  const lastTemp = series.temps.at(-1);
  const lastY = pad.top + ((maxTemp - lastTemp) / (maxTemp - minTemp)) * plotHeight;
  ctx.fillStyle = '#65e6c2';
  ctx.beginPath();
  ctx.arc(width - pad.right, lastY, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#edf6ff';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(`2050 ΔT ${(lastTemp - baselineTemp).toFixed(2)}°C`, width - pad.right - 132, lastY - 12);
}

function renderControls() {
  controls.innerHTML = sources.map((source, index) => `
    <label class="control-row">
      <span class="control-label">
        <span class="color-dot" style="color:${source.color}; background:${source.color}"></span>
        ${source.label}
      </span>
      <span class="control-value" id="value-${source.key}">${Math.round(source.value)}%</span>
      <input type="range" min="0" max="100" value="${Math.round(source.value)}" data-index="${index}" aria-label="${source.label}比例" />
    </label>
  `).join('');
}

function renderLegend() {
  legend.innerHTML = sources.map((source) => `
    <span class="legend-item">
      <span class="legend-line" style="background:${source.color}"></span>
      ${source.label} ${Math.round(source.value)}%
    </span>
  `).join('');
}

function updateDashboard() {
  const total = sources.reduce((sum, source) => sum + source.value, 0);
  const intensity = carbonIntensity();
  const clean = cleanShare();
  const series = buildSeries();
  const temp = series.temps.at(-1);
  const gap = intensity - netZeroCarbonTarget;

  elements.totalPercent.textContent = `${Math.round(total)}%`;
  elements.temp2050.textContent = `${(temp - baselineTemp >= 0 ? '+' : '')}${(temp - baselineTemp).toFixed(2)}°C`;
  elements.carbon2050.textContent = `${Math.round(intensity)} gCO₂/kWh`;
  elements.cleanShare.textContent = `${Math.round(clean)}%`;
  elements.netZeroGap.textContent = `${gap > 0 ? '+' : ''}${Math.round(gap)} g`;
  elements.scenarioLabel.textContent = scenarioText(temp, clean);
  elements.scenarioLabel.style.background = temp <= baselineTemp + 0.1 ? '#65e6c2' : temp <= baselineTemp + 0.28 ? '#ffd36b' : '#ff8d8d';

  sources.forEach((source) => {
    const value = Math.round(source.value);
    const label = document.querySelector(`#value-${source.key}`);
    const input = document.querySelector(`input[data-index="${sources.indexOf(source)}"]`);
    if (label) label.textContent = `${value}%`;
    if (input) input.value = value;
  });

  renderLegend();
  drawChart(series);
}

controls.addEventListener('input', (event) => {
  if (!event.target.matches('input[type="range"]')) return;
  normalizeMix(Number(event.target.dataset.index), Number(event.target.value));
  updateDashboard();
});

elements.resetBtn.addEventListener('click', () => {
  defaultMix.forEach((value, index) => {
    sources[index].value = value;
  });
  updateDashboard();
});

window.addEventListener('resize', () => updateDashboard());

renderControls();
updateDashboard();
