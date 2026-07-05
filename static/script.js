/* =============================================
   DERMATRACK — script.js
   ============================================= */

// ─── TAB SWITCHING ──────────────────────────────────
function switchTab(tab) {
  const uploadPanel = document.getElementById('uploadPanel');
  const cameraPanel = document.getElementById('cameraPanel');
  const tabUpload   = document.getElementById('tabUpload');
  const tabCamera   = document.getElementById('tabCamera');

  if (!uploadPanel) return;

  if (tab === 'upload') {
    uploadPanel.style.display = 'block';
    cameraPanel.classList.remove('active');
    tabUpload.classList.add('active');
    tabCamera.classList.remove('active');
    stopCamera();
  } else {
    uploadPanel.style.display = 'none';
    cameraPanel.classList.add('active');
    tabUpload.classList.remove('active');
    tabCamera.classList.add('active');
  }
}

// ─── FILE UPLOAD PREVIEW ────────────────────────────
const fileInput = document.getElementById('fileInput');
const preview   = document.getElementById('preview');
const analyzeBtn = document.getElementById('analyzeBtn');

let capturedBlob = null; // for camera captures

if (fileInput) {
  // Drag & drop
  const dropZone = document.getElementById('dropZone');

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragging');
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('dragging');
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragging');
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      fileInput.files = e.dataTransfer.files;
      showPreview(file);
    }
  });

  fileInput.addEventListener('change', function () {
    const file = this.files[0];
    if (file) {
      capturedBlob = null;
      showPreview(file);
    }
  });
}

function showPreview(file) {
  if (!preview) return;
  preview.src = URL.createObjectURL(file);
  preview.style.display = 'block';
  if (analyzeBtn) analyzeBtn.disabled = false;
}

// ─── CAMERA ─────────────────────────────────────────
let stream = null;

async function startCamera() {
  const video      = document.getElementById('cameraFeed');
  const captureBtn = document.getElementById('captureBtn');
  const stopBtn    = document.getElementById('stopBtn');

  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    video.srcObject = stream;
    video.style.display = 'block';
    captureBtn.style.display = 'inline-flex';
    stopBtn.style.display    = 'inline-flex';
  } catch (err) {
    alert('Camera access denied or not available: ' + err.message);
  }
}

function capturePhoto() {
  const video    = document.getElementById('cameraFeed');
  const canvas   = document.getElementById('cameraCanvas');
  const camPrev  = document.getElementById('cameraPreview');

  canvas.width  = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0);

  canvas.toBlob((blob) => {
    capturedBlob = blob;
    camPrev.src  = URL.createObjectURL(blob);
    camPrev.style.display = 'block';
    if (analyzeBtn) analyzeBtn.disabled = false;
  }, 'image/jpeg', 0.9);
}

function stopCamera() {
  if (stream) {
    stream.getTracks().forEach(t => t.stop());
    stream = null;
  }
  const video      = document.getElementById('cameraFeed');
  const captureBtn = document.getElementById('captureBtn');
  const stopBtn    = document.getElementById('stopBtn');
  if (video)      video.style.display = 'none';
  if (captureBtn) captureBtn.style.display = 'none';
  if (stopBtn)    stopBtn.style.display    = 'none';
}

// ─── ANALYZE IMAGE ───────────────────────────────────
async function analyzeImage() {
  const loadingEl  = document.getElementById('loading');
  const resultEl   = document.getElementById('result');

  let file = fileInput && fileInput.files[0] ? fileInput.files[0] : null;
  if (!file && capturedBlob) {
    file = new File([capturedBlob], 'capture.jpg', { type: 'image/jpeg' });
  }

  if (!file) {
    alert('Please select or capture an image first.');
    return;
  }

  const formData = new FormData();
  formData.append('file', file);

  loadingEl.style.display = 'block';
  resultEl.style.display  = 'none';
  resultEl.innerHTML      = '';
  if (analyzeBtn) analyzeBtn.disabled = true;

  try {
    const response = await fetch('/predict', { method: 'POST', body: formData });
    const data = await response.json();

    loadingEl.style.display = 'none';

    if (data.error) {
      resultEl.style.display = 'block';
      resultEl.innerHTML = `
        <div class="result-section full-width">
          <h3>❌ Error</h3>
          <p>${data.error}</p>
        </div>`;
      return;
    }

    renderResult(data);

  } catch (err) {
    loadingEl.style.display = 'none';
    resultEl.style.display  = 'block';
    resultEl.innerHTML = `
      <div class="result-section full-width">
        <h3>❌ Analysis Failed</h3>
        <p>${err.message}</p>
      </div>`;
  }

  if (analyzeBtn) analyzeBtn.disabled = false;
}

// ─── RENDER RESULT ───────────────────────────────────
function renderResult(data) {
  const resultEl = document.getElementById('result');

  // Severity badge class
  let sevClass = 'badge-severity-moderate';
  const sev = (data.severity || '').toLowerCase();
  if (sev.includes('mild') && !sev.includes('moderate') && !sev.includes('severe')) {
    sevClass = 'badge-severity-mild';
  } else if (sev.includes('severe')) {
    sevClass = 'badge-severity-severe';
  }

  const contagBadge = (data.contagious || '').toLowerCase().includes('no')
    ? `<span class="badge badge-safe">✅ Not Contagious</span>`
    : `<span class="badge badge-contagious">⚠️ ${data.contagious}</span>`;

  // Confidence bars for all predictions
  const allConf = (data.all_confidences || []).map(item => `
    <div class="conf-bar-row">
      <span class="conf-label">${item.disease}</span>
      <div class="conf-bar-track">
        <div class="conf-bar-fill" style="width:${item.confidence}%"></div>
      </div>
      <span class="conf-pct">${item.confidence}%</span>
    </div>
  `).join('');

  const listItems = (arr) => (arr || []).map(i => `<li>${i}</li>`).join('');

  resultEl.style.display = 'block';
  resultEl.innerHTML = `

    <!-- Result Header -->
    <div class="result-header">
      <div class="result-disease-icon">${data.icon}</div>
      <div class="result-disease-info">
        <h2>${data.predicted_disease}</h2>
        <div class="result-meta">
          <span class="badge badge-confidence">🎯 ${data.confidence}% Confidence</span>
          <span class="badge ${sevClass}">🔰 ${data.severity}</span>
          ${contagBadge}
        </div>
      </div>
      ${data.image_base64 ? `
        <div class="result-image-wrap">
          <img src="data:image/jpeg;base64,${data.image_base64}" class="result-image" alt="Analyzed">
        </div>` : ''}
    </div>

    <!-- Description -->
    <div class="result-section full-width">
      <h3>📖 About This Condition</h3>
      <p>${data.description}</p>
    </div>

    <!-- Confidence bars -->
    <div class="result-section full-width">
      <h3>📊 AI Confidence Across All Conditions</h3>
      <div class="confidence-bars">${allConf}</div>
    </div>

    <!-- 2-col grid -->
    <div class="result-grid">

      <div class="result-section">
        <h3>🧬 Possible Causes</h3>
        <ul class="result-list">${listItems(data.causes)}</ul>
      </div>

      <div class="result-section">
        <h3>🩺 Symptoms</h3>
        <ul class="result-list">${listItems(data.symptoms)}</ul>
      </div>

      <div class="result-section">
        <h3>🛡️ Precautions</h3>
        <ul class="result-list">${listItems(data.precautions)}</ul>
      </div>

      <div class="result-section">
        <h3>💊 Treatments</h3>
        <ul class="result-list">${listItems(data.treatments)}</ul>
      </div>

    </div>

    <!-- Doctor Alert -->
    <div class="doctor-alert">
      <div class="doctor-alert-icon">🏥</div>
      <div>
        <h4>When to See a Doctor</h4>
        <p>${data.when_to_see_doctor}</p>
      </div>
    </div>

    <!-- Download btn -->
    <button class="report-btn" onclick="downloadReport(${JSON.stringify(data).split('"').join('&quot;')})">
      📥 Download Full Medical Report (PDF)
    </button>

    <div class="result-timestamp">Report generated: ${data.timestamp}</div>
  `;

  // Store for PDF
  window._lastResult = data;
}

// ─── PDF REPORT ──────────────────────────────────────
function downloadReport(data) {
  if (!data && window._lastResult) data = window._lastResult;
  if (!data) { alert('No result available to download.'); return; }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const pageW = 210;
  const margin = 18;
  const contentW = pageW - margin * 2;
  let y = 20;

  const addLine = (text, size, bold, color, indent) => {
    doc.setFontSize(size || 11);
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setTextColor(...(color || [30, 46, 53]));
    const lines = doc.splitTextToSize(text, contentW - (indent || 0));
    lines.forEach(line => {
      if (y > 270) { doc.addPage(); y = 20; }
      doc.text(line, margin + (indent || 0), y);
      y += size ? size * 0.45 : 5.5;
    });
    y += 1.5;
  };

  const addSection = (title) => {
    y += 4;
    doc.setFillColor(230, 250, 248);
    doc.roundedRect(margin, y - 4, contentW, 9, 2, 2, 'F');
    addLine(title, 11, true, [44, 122, 123]);
    y += 1;
  };

  const addBullets = (items) => {
    (items || []).forEach(item => {
      addLine(`• ${item}`, 10, false, [74, 101, 114], 3);
    });
  };

  // Header
  doc.setFillColor(44, 122, 123);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  doc.text('DermaTrack', margin, 14);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text('AI Skin Disease Detection Report', margin, 22);
  doc.text(data.timestamp || '', pageW - margin, 22, { align: 'right' });
  y = 42;

  // Title
  addLine(`${data.icon || ''} Diagnosed Condition: ${data.predicted_disease}`, 16, true, [30, 46, 53]);

  // Badges row
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(74, 101, 114);
  doc.text(`Confidence: ${data.confidence}%   |   Severity: ${data.severity}   |   Contagious: ${data.contagious}`, margin, y);
  y += 10;

  // Image
  if (data.image_base64) {
    try {
      doc.addImage(`data:image/jpeg;base64,${data.image_base64}`, 'JPEG', pageW - margin - 50, 42, 50, 50);
    } catch (e) {}
  }

  addSection('📖 About This Condition');
  addLine(data.description, 10, false, [74, 101, 114]);

  addSection('🧬 Possible Causes');
  addBullets(data.causes);

  addSection('🩺 Symptoms');
  addBullets(data.symptoms);

  addSection('🛡️ Precautions');
  addBullets(data.precautions);

  addSection('💊 Treatments');
  addBullets(data.treatments);

  addSection('🏥 When to See a Doctor');
  addLine(data.when_to_see_doctor, 10, false, [155, 35, 53]);

  addSection('📊 AI Confidence Scores');
  (data.all_confidences || []).forEach(item => {
    addLine(`${item.disease}: ${item.confidence}%`, 10, false, [74, 101, 114], 3);
  });

  y += 6;
  doc.setFillColor(255, 250, 240);
  doc.rect(margin, y, contentW, 16, 'F');
  doc.setFontSize(8);
  doc.setTextColor(123, 73, 18);
  doc.setFont('helvetica', 'italic');
  doc.text(
    'DISCLAIMER: This report is generated by an AI tool for educational screening only. It does not constitute medical advice.',
    margin + 3, y + 6
  );
  doc.text(
    'Always consult a qualified dermatologist or healthcare professional for proper diagnosis and treatment.',
    margin + 3, y + 11
  );

  doc.save(`DermaTrack_Report_${data.predicted_disease.replace(/ /g,'_')}.pdf`);
}

// ─── GOOGLE MAPS ─────────────────────────────────────
function loadNearbyDermatologists() {
  const mapEl = document.getElementById('map');
  if (!mapEl) return;

  if (!navigator.geolocation) {
    mapEl.innerHTML = '<div class="map-placeholder"><p>Geolocation is not supported by your browser.</p></div>';
    return;
  }

  mapEl.innerHTML = '<div class="map-placeholder"><div class="loading-anim"></div><p>Getting your location…</p></div>';

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      // Opens Google Maps search for dermatologists nearby in a new tab
      // (embedding requires a paid API key — we open Maps directly for reliability)
      window.open(
        `https://www.google.com/maps/search/dermatologist+near+me/@${lat},${lng},13z`,
        '_blank'
      );
      // Restore map placeholder with embedded iframe (works without key for basic embed)
      mapEl.innerHTML = `
        <iframe
          width="100%" height="380"
          style="border:0;border-radius:18px;"
          loading="lazy" allowfullscreen
          referrerpolicy="no-referrer-when-downgrade"
          src="https://maps.google.com/maps?q=dermatologist+near+${lat},${lng}&z=13&output=embed">
        </iframe>`;
    },
    (err) => {
      mapEl.innerHTML = `
        <div class="map-placeholder">
          <div class="map-placeholder-icon">❌</div>
          <p>Location access denied. <a href="https://www.google.com/maps/search/dermatologist+near+me" target="_blank" style="color:var(--teal);">Search on Google Maps →</a></p>
        </div>`;
    }
  );
}

// ─── FORM SUBMIT FALLBACK ────────────────────────────
// Support if someone still uses a <form> submit event
const uploadForm = document.getElementById('uploadForm');
if (uploadForm) {
  uploadForm.addEventListener('submit', (e) => {
    e.preventDefault();
    analyzeImage();
  });
}
