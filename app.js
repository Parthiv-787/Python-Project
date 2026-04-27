/**
 * AI Safety Checker Frontend Application
 * Handles scan workflow, visualizations, and real-time updates.
 */

// ── Initialize Mermaid ──────────────────────────────────────────────────────
mermaid.initialize({
  startOnLoad: false,
  theme: 'dark',
  themeVariables: {
    primaryColor: '#1e293b',
    primaryTextColor: '#f8fafc',
    primaryBorderColor: '#06b6d4',
    lineColor: '#64748b',
    secondaryColor: '#1e293b',
    tertiaryColor: '#1e293b',
    fontFamily: 'Inter, sans-serif',
  },
  flowchart: {
    htmlLabels: true,
    curve: 'basis',
    padding: 16,
  },
});

// ── State ───────────────────────────────────────────────────────────────────
let radarChartInstance = null;

// ── DOM Elements ────────────────────────────────────────────────────────────
const urlInput = document.getElementById('urlInput');
const scanBtn = document.getElementById('scanBtn');
const progressSteps = document.getElementById('progressSteps');
const resultsSection = document.getElementById('results-section');

// ── Scan Workflow ───────────────────────────────────────────────────────────
async function startScan() {
  const url = urlInput.value.trim();
  if (!url) {
    urlInput.focus();
    urlInput.style.borderColor = '#ef4444';
    setTimeout(() => urlInput.style.borderColor = '', 2000);
    return;
  }

  // Reset UI
  setLoading(true);
  resultsSection.style.display = 'none';
  progressSteps.style.display = 'flex';
  updateSteps(1);

  try {
    const response = await fetch('/scan/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      showError(data.error || 'Scan failed. Please try again.');
      return;
    }

    // Simulate step progression for visual effect
    await new Promise(r => setTimeout(r, 400));
    updateSteps(2);
    await new Promise(r => setTimeout(r, 400));
    updateSteps(3);
    await new Promise(r => setTimeout(r, 400));
    updateSteps(4);
    await new Promise(r => setTimeout(r, 300));

    renderResults(data);
    addToHistory(data);
    resultsSection.style.display = 'block';
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

  } catch (err) {
    showError('Network error: ' + err.message);
  } finally {
    setLoading(false);
  }
}

// ── Loading State ───────────────────────────────────────────────────────────
function setLoading(isLoading) {
  scanBtn.disabled = isLoading;
  if (isLoading) {
    scanBtn.innerHTML = '<span class="spinner"></span> Auditing...';
  } else {
    scanBtn.innerHTML = '<span class="btn-text">INITIATE AUDIT</span><span class="btn-icon">→</span>';
  }
}

// ── Step Progress ───────────────────────────────────────────────────────────
function updateSteps(activeStep) {
  const steps = progressSteps.querySelectorAll('.step');
  steps.forEach((step, idx) => {
    const stepNum = idx + 1;
    step.classList.remove('active', 'completed');
    if (stepNum < activeStep) {
      step.classList.add('completed');
    } else if (stepNum === activeStep) {
      step.classList.add('active');
    }
  });
}

// ── Render Results ──────────────────────────────────────────────────────────
function renderResults(data) {
  // Composite gauge
  const composite = data.composite_score;
  animateGauge(composite);

  // Badge
  const badge = document.getElementById('overallBadge');
  badge.textContent = data.status.toUpperCase();
  badge.className = 'score-badge ' + data.status.toLowerCase();

  // Breakdown bars
  animateBar('barRule', 'valRule', data.rule_based.score);
  animateBar('barTrap', 'valTrap', data.sandbox.trap_density_score);
  animateBar('barDark', 'valDark', data.dark_patterns.overall_score);

  // Rule-based
  document.getElementById('ruleScore').textContent = data.rule_based.score;
  const reasonsList = document.getElementById('reasonsList');
  reasonsList.innerHTML = data.rule_based.reasons.map(r =>
    `<li>${escapeHtml(r)}</li>`
  ).join('');

  // Sandbox
  document.getElementById('trapDensity').textContent = data.sandbox.trap_density_score + '%';
  document.getElementById('totalInteractions').textContent = data.sandbox.total_interactions;
  document.getElementById('deceptiveCount').textContent = data.sandbox.deceptive_interactions;

  renderFlowchart(data.sandbox.flowchart_data);
  renderSandboxAlerts(data.sandbox);

  // Dark Patterns
  renderRadarChart(data.dark_patterns.scores);
  renderRadarEvidence(data.dark_patterns.evidence);

  // URL info
  document.getElementById('auditedUrl').textContent = data.url;
}

// ── Gauge Animation ─────────────────────────────────────────────────────────
function animateGauge(value) {
  const arc = document.getElementById('gaugeArc');
  const label = document.getElementById('gaugeValue');
  const maxOffset = 251.2; // circumference of semi-circle r=80
  const offset = maxOffset - (value / 100) * maxOffset;

  arc.style.strokeDashoffset = maxOffset;
  setTimeout(() => {
    arc.style.strokeDashoffset = offset;
  }, 100);

  // Animate number
  let current = 0;
  const duration = 1500;
  const start = performance.now();

  function update(now) {
    const elapsed = now - start;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
    current = Math.round(eased * value);
    label.textContent = current;

    // Color based on value
    if (current < 30) {
      label.setAttribute('fill', '#10b981');
    } else if (current < 60) {
      label.setAttribute('fill', '#f59e0b');
    } else {
      label.setAttribute('fill', '#ef4444');
    }

    if (progress < 1) requestAnimationFrame(update);
  }
  requestAnimationFrame(update);
}

// ── Bar Animation ───────────────────────────────────────────────────────────
function animateBar(barId, valId, value) {
  const bar = document.getElementById(barId);
  const val = document.getElementById(valId);
  bar.style.width = '0%';
  val.textContent = '0';
  setTimeout(() => {
    bar.style.width = value + '%';
    // Color gradient based on value
    if (value < 30) {
      bar.style.background = 'linear-gradient(90deg, #10b981, #34d399)';
    } else if (value < 60) {
      bar.style.background = 'linear-gradient(90deg, #f59e0b, #fbbf24)';
    } else {
      bar.style.background = 'linear-gradient(90deg, #ef4444, #f87171)';
    }
  }, 100);

  let current = 0;
  const start = performance.now();
  function update(now) {
    const elapsed = now - start;
    const progress = Math.min(elapsed / 1000, 1);
    current = Math.round(progress * value);
    val.textContent = current;
    if (progress < 1) requestAnimationFrame(update);
  }
  requestAnimationFrame(update);
}

// ── Flowchart Rendering ─────────────────────────────────────────────────────
function renderFlowchart(flowData) {
  const container = document.getElementById('sandboxFlowchart');

  if (!flowData || !flowData.nodes || flowData.nodes.length === 0) {
    container.innerHTML = '<div style="text-align:center;color:#64748b;padding:20px;">No interaction data available</div>';
    return;
  }

  // Build Mermaid flowchart syntax
  let mermaidCode = 'flowchart TD\n';

  // Define nodes
  flowData.nodes.forEach(node => {
    const safeId = node.id.replace(/[^a-zA-Z0-9]/g, '_');
    const label = escapeHtml(node.label).substring(0, 40);
    if (node.id === 'initial') {
      mermaidCode += `  ${safeId}["🌐 ${label}"]\n`;
    } else if (node.id === 'summary') {
      mermaidCode += `  ${safeId}(["📊 ${label}"])\n`;
    } else if (node.id === 'popup') {
      mermaidCode += `  ${safeId}{"⚠️ ${label}"}\n`;
    } else {
      mermaidCode += `  ${safeId}["🔘 ${label}"]\n`;
    }
  });

  // Define edges
  const seenEdges = new Set();
  if (flowData.edges) {
    flowData.edges.forEach(edge => {
      const fromId = edge.from.replace(/[^a-zA-Z0-9]/g, '_');
      const toId = edge.to.replace(/[^a-zA-Z0-9]/g, '_');
      const key = fromId + '->' + toId;
      if (seenEdges.has(key)) return;
      seenEdges.add(key);

      const label = escapeHtml(edge.label || '').substring(0, 25);
      if (edge.deceptive) {
        mermaidCode += `  ${fromId} -->|"🚨 ${label}"| ${toId}\n`;
      } else {
        mermaidCode += `  ${fromId} -->|"${label}"| ${toId}\n`;
      }
    });
  }

  // Style definitions
  mermaidCode += `\n  style initial fill:#1e3a5f,stroke:#3b82f6,stroke-width:2px\n`;
  mermaidCode += `  style summary fill:#1e3a5f,stroke:#06b6d4,stroke-width:2px\n`;

  container.innerHTML = mermaidCode;
  container.removeAttribute('data-processed');
  mermaid.init(undefined, container);
}

// ── Sandbox Alerts ──────────────────────────────────────────────────────────
function renderSandboxAlerts(sandbox) {
  const container = document.getElementById('sandboxAlerts');
  const alerts = [];

  if (sandbox.alerts && sandbox.alerts.length > 0) {
    alerts.push(`Dialog traps detected: ${sandbox.alerts.length}`);
  }
  if (sandbox.downloads && sandbox.downloads.length > 0) {
    alerts.push(`Drive-by downloads: ${sandbox.downloads.length}`);
  }
  if (sandbox.transitions && sandbox.transitions.length > 0) {
    sandbox.transitions.forEach(t => {
      alerts.push(t.description);
    });
  }

  if (alerts.length === 0) {
    container.innerHTML = '<div class="alert-item safe">✅ No deceptive traps detected during sandbox interaction</div>';
  } else {
    container.innerHTML = alerts.map(a =>
      `<div class="alert-item">🚨 ${escapeHtml(a)}</div>`
    ).join('');
  }
}

// ── Radar Chart ─────────────────────────────────────────────────────────────
function renderRadarChart(scores) {
  const ctx = document.getElementById('radarChart').getContext('2d');

  if (radarChartInstance) {
    radarChartInstance.destroy();
  }

  const labels = [
    'False Urgency',
    'Confirmshaming',
    'Fake Scarcity',
    'Hidden Costs',
    'Roach Motel',
    'Visual Misdirection',
  ];

  const dataValues = [
    scores.false_urgency || 0,
    scores.confirmshaming || 0,
    scores.fake_scarcity || 0,
    scores.hidden_costs || 0,
    scores.roach_motel || 0,
    scores.visual_misdirection || 0,
  ];

  radarChartInstance = new Chart(ctx, {
    type: 'radar',
    data: {
      labels: labels,
      datasets: [{
        label: 'Dark Pattern Intensity',
        data: dataValues,
        backgroundColor: 'rgba(139, 92, 246, 0.2)',
        borderColor: '#8b5cf6',
        borderWidth: 2,
        pointBackgroundColor: '#8b5cf6',
        pointBorderColor: '#fff',
        pointHoverBackgroundColor: '#fff',
        pointHoverBorderColor: '#8b5cf6',
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        r: {
          beginAtZero: true,
          max: 100,
          ticks: {
            display: false,
            stepSize: 20,
          },
          grid: {
            color: 'rgba(148, 163, 184, 0.15)',
          },
          angleLines: {
            color: 'rgba(148, 163, 184, 0.1)',
          },
          pointLabels: {
            color: '#94a3b8',
            font: { size: 11, family: 'Inter' },
          },
        },
      },
      plugins: {
        legend: { display: false },
      },
      animation: {
        duration: 1200,
        easing: 'easeOutQuart',
      },
    },
  });
}

// ── Radar Evidence ──────────────────────────────────────────────────────────
function renderRadarEvidence(evidence) {
  const container = document.getElementById('radarEvidence');
  const items = [];

  Object.entries(evidence).forEach(([axis, evs]) => {
    if (evs && evs.length > 0) {
      evs.forEach(e => {
        items.push(`<div class="evidence-item">${escapeHtml(e)}</div>`);
      });
    }
  });

  if (items.length === 0) {
    container.innerHTML = '<div class="evidence-item">No dark patterns detected</div>';
  } else {
    container.innerHTML = items.join('');
  }
}

// ── History Table ───────────────────────────────────────────────────────────
function addToHistory(data) {
  const tbody = document.getElementById('historyBody');

  // Remove empty row if present
  const emptyRow = tbody.querySelector('.empty-row');
  if (emptyRow) emptyRow.remove();

  const row = document.createElement('tr');
  row.style.animation = 'fadeInUp 0.4s ease';
  row.innerHTML = `
    <td class="url-cell">${escapeHtml(data.url)}</td>
    <td><span class="badge badge-${data.status.toLowerCase()}">${data.status}</span></td>
    <td><span class="badge badge-${data.risk_level.toLowerCase()}">${data.risk_level}</span></td>
    <td>
      <div class="score-pill">
        <div class="score-pill-fill" style="width:${data.composite_score}%"></div>
        <span>${data.composite_score}</span>
      </div>
    </td>
    <td>Just now</td>
  `;

  tbody.insertBefore(row, tbody.firstChild);

  // Keep only last 50 rows
  while (tbody.children.length > 50) {
    tbody.removeChild(tbody.lastChild);
  }
}

// ── Error Handling ──────────────────────────────────────────────────────────
function showError(message) {
  progressSteps.style.display = 'none';

  // Create toast
  const toast = document.createElement('div');
  toast.style.cssText = `
    position: fixed;
    top: 80px;
    left: 50%;
    transform: translateX(-50%);
    background: rgba(239, 68, 68, 0.95);
    color: white;
    padding: 14px 28px;
    border-radius: 10px;
    font-size: 14px;
    font-weight: 600;
    z-index: 9999;
    animation: fadeInUp 0.3s ease;
    box-shadow: 0 8px 32px rgba(239, 68, 68, 0.3);
  `;
  toast.textContent = message;
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.3s';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// ── Utilities ───────────────────────────────────────────────────────────────
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ── Event Listeners ─────────────────────────────────────────────────────────
if (urlInput) {
  urlInput.addEventListener('input', () => {
    urlInput.style.borderColor = '';
  });
}

// Expose startScan globally for onclick handlers
window.startScan = startScan;

