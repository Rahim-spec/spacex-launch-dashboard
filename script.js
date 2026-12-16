let allLaunches = [];
let currentStatus = 'All';
let currentSort = 'date-desc';
let selectedMissionId = null;
let chartInstance = null;

const searchInput = document.getElementById('searchInput');
const manifestList = document.getElementById('manifestList');

// Live UTC Mission Clock
setInterval(() => {
  const now = new Date();
  document.getElementById('liveClock').textContent = now.toUTCString().slice(17, 25) + ' UTC';
}, 1000);

// 1. Live Data Retrieval (with automatic backup API)
async function fetchData() {
  const startTime = performance.now();
  try {
    const res = await fetch('https://api.spacexdata.com/v4/launches');
    if (!res.ok) throw new Error('Primary SpaceX API offline');
    allLaunches = await res.json();
    const latency = Math.round(performance.now() - startTime);
    document.getElementById('apiLatency').textContent = `${latency} ms`;
    updateDashboard();
  } catch (err) {
    try {
      const backupRes = await fetch(
        'https://ll.thespacedevs.com/2.2.0/launch/?search=SpaceX&limit=50'
      );
      if (!backupRes.ok) throw new Error('Telemetry link failed');
      const backupData = await backupRes.json();
      allLaunches = backupData.results.map((item, idx) => ({
        id: item.id || String(idx),
        name: item.name,
        flight_number: idx + 1,
        date_utc: item.net,
        success: item.status?.id === 3 ? true : item.status?.id === 4 ? false : null,
        details: item.mission?.description || 'Orbital telemetry logged via Space Devs relay.',
        links: { patch: { small: item.image }, webcast: item.vidURLs?.[0]?.url || '#' },
      }));
      const latency = Math.round(performance.now() - startTime);
      document.getElementById('apiLatency').textContent = `${latency} ms`;
      document.getElementById('downlinkStatus').textContent = 'RELAY ●';
      updateDashboard();
    } catch (backupErr) {
      manifestList.innerHTML = `<div class="hud-loader">LINK ERROR: ${backupErr.message}</div>`;
    }
  }
}

// 2. Filter, Sort & Render HUD
function updateDashboard() {
  const query = searchInput.value.toLowerCase();

  let filtered = allLaunches.filter((launch) => {
    const matchesSearch =
      launch.name.toLowerCase().includes(query) ||
      String(launch.flight_number).includes(query);

    let matchesStatus = true;
    if (currentStatus === 'Success') matchesStatus = launch.success === true;
    else if (currentStatus === 'Failure') matchesStatus = launch.success === false;
    else if (currentStatus === 'Upcoming') matchesStatus = launch.success === null;

    return matchesSearch && matchesStatus;
  });

  // Sort
  filtered.sort((a, b) => {
    if (currentSort === 'date-desc') return new Date(b.date_utc) - new Date(a.date_utc);
    if (currentSort === 'date-asc') return new Date(a.date_utc) - new Date(b.date_utc);
    if (currentSort === 'name-asc') return a.name.localeCompare(b.name);
    return b.flight_number - a.flight_number;
  });

  // Update Left Telemetry KPIs
  const total = filtered.length;
  const successes = filtered.filter((l) => l.success === true).length;
  const completed = filtered.filter((l) => l.success !== null).length;
  const rate = completed > 0 ? ((successes / completed) * 100).toFixed(1) : '0.0';

  document.getElementById('manifestCount').textContent = `${total} LOGS`;
  document.getElementById('totalMissions').textContent = total;
  document.getElementById('successCount').textContent = successes;
  document.getElementById('successRate').textContent = `${rate}%`;
  document.getElementById('activeFilterLabel').textContent = currentStatus.toUpperCase();

  renderManifest(filtered.slice(0, 40));
  renderChart(filtered);

  // Set default active mission in center reticle
  if (filtered.length > 0) {
    const active = filtered.find((m) => m.id === selectedMissionId) || filtered[0];
    selectMission(active);
  }
}

// Render Left Manifest Rows
function renderManifest(launches) {
  if (!launches.length) {
    manifestList.innerHTML = `<div class="hud-loader">NO MATCHING TELEMETRY</div>`;
    return;
  }

  manifestList.innerHTML = launches
    .map((m) => {
      const statusClass = m.success === true ? 'ok' : m.success === false ? 'fail' : 'tbd';
      const statusLabel = m.success === true ? 'Nominal' : m.success === false ? 'Anomaly' : 'Sched';
      const isSelected = m.id === selectedMissionId ? 'selected' : '';

      return `
        <div class="manifest-item ${isSelected}" data-id="${m.id}">
          <div class="m-item-left">
            <span class="m-code">#${m.flight_number} ${m.name}</span>
          </div>
          <span class="m-status-tag ${statusClass}">${statusLabel}</span>
        </div>
      `;
    })
    .join('');

  // Attach click handlers to inspect any mission in the center HUD
  document.querySelectorAll('.manifest-item').forEach((el) => {
    el.addEventListener('click', () => {
      const mission = allLaunches.find((item) => String(item.id) === el.dataset.id);
      if (mission) selectMission(mission);
    });
  });
}

// Update Center Target Reticle & Right Diagnostics
function selectMission(m) {
  selectedMissionId = m.id;

  document.querySelectorAll('.manifest-item').forEach((el) => {
    el.classList.toggle('selected', el.dataset.id === String(m.id));
  });

  document.getElementById('activeFlightTag').textContent = `FLIGHT #${m.flight_number}`;
  document.getElementById('activeTitle').textContent = m.name.toUpperCase();
  document.getElementById('activeBrief').textContent =
    m.details || 'Classified or unavailable mission payload summary in telemetry archive.';
  document.getElementById('activePatch').src =
    m.links?.patch?.small || 'https://images2.imgbox.com/3c/0e/T8iJcSN3_o.png';

  const formattedDate = new Date(m.date_utc).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  document.getElementById('activeDate').textContent = formattedDate;
  document.getElementById('latestDate').textContent = formattedDate;

  const statusEl = document.getElementById('activeStatusText');
  const progressEl = document.getElementById('statusProgress');

  if (m.success === true) {
    statusEl.textContent = 'NOMINAL';
    statusEl.style.color = '#22c55e';
    progressEl.style.width = '100%';
    progressEl.style.background = '#22c55e';
  } else if (m.success === false) {
    statusEl.textContent = 'ANOMALY';
    statusEl.style.color = '#ef4444';
    progressEl.style.width = '34%';
    progressEl.style.background = '#ef4444';
  } else {
    statusEl.textContent = 'STANDBY';
    statusEl.style.color = '#f97316';
    progressEl.style.width = '68%';
    progressEl.style.background = '#f97316';
  }

  const webcast = document.getElementById('webcastLink');
  webcast.href = m.links?.webcast || 'https://www.spacex.com/launches/';
}

// 3. Tactical Orange Area/Line Chart (Matches Navigation Panel in Reference)
function renderChart(launches) {
  const ctx = document.getElementById('launchesChart').getContext('2d');
  if (chartInstance) chartInstance.destroy();

  const yearCounts = {};
  launches.forEach((l) => {
    const yr = new Date(l.date_utc).getFullYear();
    yearCounts[yr] = (yearCounts[yr] || 0) + 1;
  });

  const years = Object.keys(yearCounts).sort();
  const values = years.map((y) => yearCounts[y]);

  // Calculate peak year metric
  if (years.length > 0) {
    const maxVal = Math.max(...values);
    const peakYr = years[values.indexOf(maxVal)];
    document.getElementById('peakYear').textContent = `${peakYr} (${maxVal})`;
  } else {
    document.getElementById('peakYear').textContent = '--';
  }

  const gradient = ctx.createLinearGradient(0, 0, 0, 200);
  gradient.addColorStop(0, 'rgba(249, 115, 22, 0.45)');
  gradient.addColorStop(1, 'rgba(249, 115, 22, 0.0)');

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: years,
      datasets: [
        {
          label: 'Launches',
          data: values,
          borderColor: '#f97316',
          backgroundColor: gradient,
          borderWidth: 2,
          fill: true,
          tension: 0.35,
          pointRadius: 3,
          pointBackgroundColor: '#f97316',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: {
          ticks: { color: '#7c8794', font: { family: 'JetBrains Mono', size: 10 } },
          grid: { display: false },
        },
        y: {
          ticks: { color: '#7c8794', font: { family: 'JetBrains Mono', size: 10 } },
          grid: { color: 'rgba(255,255,255,0.05)' },
        },
      },
    },
  });
}

// Event Listeners
searchInput.addEventListener('input', updateDashboard);

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentStatus = btn.dataset.status;
    updateDashboard();
  });
});

document.querySelectorAll('.wp-node').forEach((node) => {
  node.addEventListener('click', () => {
    document.querySelectorAll('.wp-node').forEach((n) => n.classList.remove('active'));
    node.classList.add('active');
    currentSort = node.dataset.sort;
    updateDashboard();
  });
});

// Initialize
fetchData();