let allLaunches = [];
let filteredLaunches = [];
let currentStatus = 'All';
let currentYearRange = 'all';
let chartInstance = null;

const searchInput = document.getElementById('searchInput');
const sortSelect = document.getElementById('sortSelect');
const missionList = document.getElementById('missionList');

// 1. Live Data Retrieval (with automatic backup API)
async function fetchData() {
  try {
    const res = await fetch('https://api.spacexdata.com/v4/launches');
    if (!res.ok) throw new Error('Primary SpaceX API unreachable');
    allLaunches = await res.json();
    updateDashboard();
  } catch (err) {
    try {
      const backupRes = await fetch(
        'https://ll.thespacedevs.com/2.2.0/launch/?search=SpaceX&limit=50'
      );
      if (!backupRes.ok) throw new Error('Unable to load launch data');
      const backupData = await backupRes.json();

      allLaunches = backupData.results.map((item, idx) => ({
        id: item.id || String(idx),
        name: item.name,
        flight_number: idx + 1,
        date_utc: item.net,
        success: item.status?.id === 3 ? true : item.status?.id === 4 ? false : null,
        details: item.mission?.description || 'Orbital launch telemetry logged.',
        links: {
          patch: { small: item.image },
          webcast: item.vidURLs?.[0]?.url || 'https://www.spacex.com/launches/',
        },
      }));
      updateDashboard();
    } catch (backupErr) {
      missionList.innerHTML = `<div class="loader-state">Error: ${backupErr.message}</div>`;
    }
  }
}

// 2. Filtering, Sorting & Updating UI
function updateDashboard() {
  const query = searchInput.value.toLowerCase();
  const sortBy = sortSelect.value;

  filteredLaunches = allLaunches.filter((launch) => {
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
  filteredLaunches.sort((a, b) => {
    if (sortBy === 'date-desc') return new Date(b.date_utc) - new Date(a.date_utc);
    if (sortBy === 'date-asc') return new Date(a.date_utc) - new Date(b.date_utc);
    return a.name.localeCompare(b.name);
  });

  // Update KPI Cards
  const total = filteredLaunches.length;
  const successes = filteredLaunches.filter((l) => l.success === true).length;
  const completed = filteredLaunches.filter((l) => l.success !== null).length;
  const rate = completed > 0 ? ((successes / completed) * 100).toFixed(1) : '0.0';

  document.getElementById('totalMissions').textContent = total.toLocaleString();
  document.getElementById('successRate').textContent = `${rate}%`;
  document.getElementById('successCountText').textContent = `↗ ${successes} nominal`;

  renderChart(filteredLaunches);
  renderMissionList(filteredLaunches.slice(0, 35));
}

// 3. Clean Blue Line Chart (Matches Dribbble Reference)
function renderChart(launches) {
  const ctx = document.getElementById('launchesChart').getContext('2d');
  if (chartInstance) chartInstance.destroy();

  const yearCounts = {};
  launches.forEach((l) => {
    const yr = new Date(l.date_utc).getFullYear();
    yearCounts[yr] = (yearCounts[yr] || 0) + 1;
  });

  let years = Object.keys(yearCounts).sort();
  if (currentYearRange !== 'all') {
    years = years.slice(-Number(currentYearRange));
  }
  const counts = years.map((y) => yearCounts[y]);

  const gradient = ctx.createLinearGradient(0, 0, 0, 260);
  gradient.addColorStop(0, 'rgba(37, 99, 235, 0.14)');
  gradient.addColorStop(1, 'rgba(37, 99, 235, 0.0)');

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: years,
      datasets: [
        {
          label: 'Missions',
          data: counts,
          borderColor: '#2563eb',
          backgroundColor: gradient,
          borderWidth: 2,
          fill: true,
          tension: 0.25,
          pointRadius: 4,
          pointBackgroundColor: '#ffffff',
          pointBorderColor: '#2563eb',
          pointBorderWidth: 2,
          pointHoverRadius: 6,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0f172a',
          padding: 10,
          cornerRadius: 8,
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#64748b', font: { size: 11 } },
        },
        y: {
          beginAtZero: true,
          border: { display: false },
          grid: { color: '#f1f5f9' },
          ticks: { color: '#64748b', font: { size: 11 }, precision: 0 },
        },
      },
    },
  });
}

// 4. Render Clean Mission Rows (Right Panel)
function renderMissionList(launches) {
  if (!launches.length) {
    missionList.innerHTML = `<div class="loader-state">No missions match your filter.</div>`;
    return;
  }

  missionList.innerHTML = launches
    .map((m) => {
      const date = new Date(m.date_utc).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
      const patch =
        m.links?.patch?.small || 'https://images2.imgbox.com/3c/0e/T8iJcSN3_o.png';

      let statusClass = 'tbd';
      let statusText = '↗ Upcoming';
      if (m.success === true) {
        statusClass = 'ok';
        statusText = '↗ Success';
      } else if (m.success === false) {
        statusClass = 'fail';
        statusText = '↘ Failed';
      }

      return `
        <div class="mission-row" data-id="${m.id}">
          <div class="row-left">
            <img src="${patch}" alt="${m.name}" class="patch-thumb" loading="lazy" />
            <div class="row-info">
              <div class="row-title">${m.name}</div>
              <div class="row-sub">${date}</div>
            </div>
          </div>
          <div class="row-right">
            <div class="row-flight">#${m.flight_number}</div>
            <div class="row-status ${statusClass}">${statusText}</div>
          </div>
        </div>
      `;
    })
    .join('');

  document.querySelectorAll('.mission-row').forEach((row) => {
    row.addEventListener('click', () => {
      const mission = allLaunches.find((item) => String(item.id) === row.dataset.id);
      if (mission) openMissionModal(mission);
    });
  });
}

// 5. Mission Detail Modal
const modal = document.getElementById('missionModal');
function openMissionModal(m) {
  document.getElementById('modalFlight').textContent = `Flight #${m.flight_number}`;
  document.getElementById('modalTitle').textContent = m.name;
  document.getElementById('modalDesc').textContent =
    m.details || 'No mission description provided in SpaceX telemetry.';
  document.getElementById('modalPatch').src =
    m.links?.patch?.small || 'https://images2.imgbox.com/3c/0e/T8iJcSN3_o.png';
  document.getElementById('modalDate').textContent = new Date(m.date_utc).toLocaleDateString(
    'en-US',
    { year: 'numeric', month: 'long', day: 'numeric' }
  );
  document.getElementById('modalStatus').textContent =
    m.success === true ? 'Successful' : m.success === false ? 'Failed' : 'Upcoming';
  document.getElementById('modalWebcast').href =
    m.links?.webcast || 'https://www.spacex.com/launches/';

  modal.classList.add('open');
}

document.getElementById('closeModal').addEventListener('click', () => {
  modal.classList.remove('open');
});
modal.addEventListener('click', (e) => {
  if (e.target === modal) modal.classList.remove('open');
});

// 6. Export Functionality (CSV & JSON)
const exportBtn = document.getElementById('exportBtn');
const exportMenu = document.getElementById('exportMenu');

exportBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  exportMenu.classList.toggle('open');
});
document.addEventListener('click', () => exportMenu.classList.remove('open'));

document.getElementById('exportCsv').addEventListener('click', () => {
  const rows = [
    ['Flight Number', 'Mission Name', 'Date UTC', 'Status'],
    ...filteredLaunches.map((m) => [
      m.flight_number,
      `"${m.name.replace(/"/g, '""')}"`,
      m.date_utc,
      m.success === true ? 'Success' : m.success === false ? 'Failed' : 'Upcoming',
    ]),
  ];
  const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' });
  downloadFile(blob, 'spacex-launches.csv');
});

document.getElementById('exportJson').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(filteredLaunches, null, 2)], {
    type: 'application/json',
  });
  downloadFile(blob, 'spacex-launches.json');
});

function downloadFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// Event Listeners
searchInput.addEventListener('input', updateDashboard);
sortSelect.addEventListener('change', updateDashboard);

document.querySelectorAll('#statusFilterGroup .pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#statusFilterGroup .pill').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentStatus = btn.dataset.status;
    updateDashboard();
  });
});

document.querySelectorAll('#rangeFilter .seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#rangeFilter .seg-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentYearRange = btn.dataset.years;
    renderChart(filteredLaunches);
  });
});

// Initialize
fetchData();