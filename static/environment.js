/* =============================================
   DERMATRACK — environment.js
   Polls /sensor_state every 5s, updates all UI
   ============================================= */

// ─── CHART SETUP ─────────────────────────────
const ctx = document.getElementById('envChart').getContext('2d');

const envChart = new Chart(ctx, {
  type: 'line',
  data: {
    labels: [],
    datasets: [
      {
        label: 'Temperature (°C)',
        data: [],
        borderColor: '#FF6B6B',
        backgroundColor: 'rgba(255,107,107,0.08)',
        borderWidth: 2,
        pointRadius: 3,
        pointBackgroundColor: '#FF6B6B',
        tension: 0.4,
        fill: true,
        yAxisID: 'y'
      },
      {
        label: 'Humidity (%)',
        data: [],
        borderColor: '#4ECDC4',
        backgroundColor: 'rgba(78,205,196,0.08)',
        borderWidth: 2,
        pointRadius: 3,
        pointBackgroundColor: '#4ECDC4',
        tension: 0.4,
        fill: true,
        yAxisID: 'y1'
      }
    ]
  },
  options: {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        labels: { font: { family: 'Inter', size: 12 }, color: '#4A6572' }
      },
      tooltip: {
        backgroundColor: 'white',
        titleColor: '#1A2E35',
        bodyColor: '#4A6572',
        borderColor: '#DCE9E8',
        borderWidth: 1,
        padding: 10
      }
    },
    scales: {
      x: {
        ticks: { font: { family: 'Inter', size: 11 }, color: '#7A9299', maxTicksLimit: 10 },
        grid: { color: 'rgba(220,233,232,0.5)' }
      },
      y: {
        type: 'linear',
        position: 'left',
        title: { display: true, text: 'Temp (°C)', font: { size: 11 }, color: '#FF6B6B' },
        ticks: { font: { family: 'Inter', size: 11 }, color: '#FF6B6B' },
        grid: { color: 'rgba(220,233,232,0.5)' }
      },
      y1: {
        type: 'linear',
        position: 'right',
        title: { display: true, text: 'Humidity (%)', font: { size: 11 }, color: '#4ECDC4' },
        ticks: { font: { family: 'Inter', size: 11 }, color: '#4ECDC4' },
        grid: { drawOnChartArea: false }
      }
    }
  }
});

// ─── POLL SENSOR STATE ───────────────────────
async function fetchSensorState() {
  try {
    const res  = await fetch('/sensor_state');
    const data = await res.json();
    updateDashboard(data);
  } catch (err) {
    console.warn('Sensor poll failed:', err.message);
    setDisconnected();
  }
}

// ─── UPDATE ALL UI ───────────────────────────
function updateDashboard(data) {
  const connected = data.connected;

  // Status badge
  const dot  = document.getElementById('hwDot');
  const text = document.getElementById('hwStatusText');
  if (connected) {
    dot.className  = 'hw-dot connected';
    text.textContent = `ESP32 Connected · Last: ${data.timestamp}`;
  } else {
    dot.className  = 'hw-dot disconnected';
    text.textContent = 'ESP32 not sending data';
  }

  if (!connected || data.temperature === null) return;

  const temp     = data.temperature;
  const humidity = data.humidity;
  const heat     = data.heat_index;
  const risk     = data.risk_level;   // 0 / 1 / 2
  const riskLbl  = data.risk_label;   // LOW RISK / MODERATE / HIGH RISK

  // ── Temperature card
  document.getElementById('tempValue').textContent = temp;
  document.getElementById('tempSub').textContent   = tempDescription(temp);
  document.getElementById('tempBar').style.width   = `${Math.min((temp / 50) * 100, 100)}%`;

  // ── Humidity card
  document.getElementById('humidValue').textContent = humidity;
  document.getElementById('humidSub').textContent   = humidDescription(humidity);
  document.getElementById('humidBar').style.width   = `${Math.min(humidity, 100)}%`;

  // ── Heat index card
  document.getElementById('heatValue').textContent = heat;
  document.getElementById('heatBar').style.width   = `${Math.min((heat / 50) * 100, 100)}%`;

  // ── Risk card
  const riskCard = document.getElementById('riskCard');
  const riskEl   = document.getElementById('riskValue');
  riskEl.textContent = riskLbl;

  riskCard.className = 'reading-card risk-card';
  if (risk === 0) riskCard.classList.add('low');
  if (risk === 1) riskCard.classList.add('moderate');
  if (risk === 2) riskCard.classList.add('high');

  // LEDs
  document.getElementById('ledGreen').className  = `risk-led green-led  ${risk === 0 ? 'active' : ''}`;
  document.getElementById('ledYellow').className = `risk-led yellow-led ${risk === 1 ? 'active' : ''}`;
  document.getElementById('ledRed').className    = `risk-led red-led    ${risk === 2 ? 'active' : ''}`;

  // Last update
  document.getElementById('lastUpdate').textContent = `Updated ${data.timestamp}`;

  // ── Chart — sync history
  if (data.history && data.history.length) {
    envChart.data.labels              = data.history.map(h => h.time);
    envChart.data.datasets[0].data   = data.history.map(h => h.temperature);
    envChart.data.datasets[1].data   = data.history.map(h => h.humidity);
    envChart.update('none');
  }

  // ── Disease risk list (sidebar)
  renderDiseaseRiskList(data.disease_risks || []);

  // ── Condition explainer (main panel)
  renderConditionExplainer(temp, humidity, risk, data.disease_risks || []);
}

// ─── DISEASE RISK LIST ───────────────────────
function renderDiseaseRiskList(risks) {
  const el = document.getElementById('diseaseRiskList');
  if (!risks.length) {
    el.innerHTML = '<div class="disease-risk-placeholder"><p>No data yet.</p></div>';
    return;
  }

  el.innerHTML = risks.map(r => `
    <div class="disease-risk-row">
      <span class="dr-icon">${r.icon}</span>
      <span class="dr-name">${r.disease}</span>
      <span class="dr-badge drb-${r.risk.toLowerCase()}">${r.risk}</span>
    </div>
  `).join('');
}

// ─── CONDITION EXPLAINER ─────────────────────
function renderConditionExplainer(temp, humidity, risk, diseaseRisks) {
  const el = document.getElementById('conditionExplainer');

  // Show high + moderate risk diseases with their reasons
  const notable = diseaseRisks.filter(r => r.risk === 'High' || r.risk === 'Moderate');
  const low      = diseaseRisks.filter(r => r.risk === 'Low');

  if (!notable.length && !low.length) {
    el.innerHTML = '<div class="explainer-placeholder"><p>Analysis will appear here once sensor data is received.</p></div>';
    return;
  }

  let html = '';

  if (notable.length) {
    notable.forEach(r => {
      html += `
        <div class="condition-row">
          <div class="cond-icon">${r.icon}</div>
          <div class="cond-body">
            <h4>${r.disease}</h4>
            <p>${r.reason}</p>
          </div>
          <span class="cond-risk-badge crb-${r.risk.toLowerCase()}">${r.risk}</span>
        </div>`;
    });
  }

  if (low.length) {
    html += `
      <div class="condition-row">
        <div class="cond-icon">✅</div>
        <div class="cond-body">
          <h4>Low Risk Conditions</h4>
          <p>Current conditions are not favourable for: ${low.map(r => r.disease).join(', ')}.</p>
        </div>
        <span class="cond-risk-badge crb-low">Low</span>
      </div>`;
  }

  el.innerHTML = html;
}

// ─── HELPER DESCRIPTIONS ─────────────────────
function tempDescription(t) {
  if (t > 35) return '🔥 Very Hot — high bacterial activity risk';
  if (t > 30) return '☀️ Hot — elevated fungal & bacterial risk';
  if (t > 25) return '🌤 Warm — moderate skin stress';
  if (t > 18) return '✅ Comfortable — low skin disease risk';
  return '❄️ Cool — viral conditions may spread easier';
}

function humidDescription(h) {
  if (h > 80) return '💦 Very Humid — high fungal risk';
  if (h > 65) return '💧 Humid — moderate fungal conditions';
  if (h > 45) return '✅ Comfortable — normal skin conditions';
  return '🌵 Dry — low humidity, watch for dry skin';
}

// ─── DISCONNECTED STATE ──────────────────────
function setDisconnected() {
  const dot  = document.getElementById('hwDot');
  const text = document.getElementById('hwStatusText');
  dot.className    = 'hw-dot disconnected';
  text.textContent = 'ESP32 not reachable';
}

// ─── START POLLING ───────────────────────────
fetchSensorState();
setInterval(fetchSensorState, 5000);
