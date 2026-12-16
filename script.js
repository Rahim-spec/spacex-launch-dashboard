let allLaunches = [];
let chartInstance = null;

const searchInput = document.getElementById('searchInput');
const statusFilter = document.getElementById('statusFilter');
const sortFilter = document.getElementById('sortFilter');
const cardsContainer = document.getElementById('cardsContainer');
const statusMessage = document.getElementById('statusMessage');

// 1. Live Data Retrieval from SpaceX API
async function fetchData() {
  try {
    const res = await fetch('https://api.spacexdata.com/v4/launches');
    if (!res.ok) throw new Error('Failed to fetch SpaceX API data');
    allLaunches = await res.json();
    statusMessage.style.display = 'none';
    updateDashboard();
  } catch (err) {
    statusMessage.textContent = `Telemetry Error: ${err.message}`;
  }
}

// 2. Filtering & Sorting Logic
function updateDashboard() {
  const searchTerm = searchInput.value.toLowerCase();
  const selectedStatus = statusFilter.value;
  const sortBy = sortFilter.value;

  let filtered = allLaunches.filter((launch) => {
    const matchesSearch =
      launch.name.toLowerCase().includes(searchTerm) ||
      String(launch.flight_number).includes(searchTerm);

    let matchesStatus = true;
    if (selectedStatus === 'Success') matchesStatus = launch.success === true;
    else if (selectedStatus === 'Failure') matchesStatus = launch.success === false;
    else if (selectedStatus === 'Upcoming') matchesStatus = launch.success === null;

    return matchesSearch && matchesStatus;
  });

  // Sort
  filtered.sort((a, b) => {
    if (sortBy === 'date-desc') return new Date(b.date_utc) - new Date(a.date_utc);
    if (sortBy === 'date-asc') return new Date(a.date_utc) - new Date(b.date_utc);
    return a.name.localeCompare(b.name);
  });

  // Update KPIs
  const total = filtered.length;
  const successes = filtered.filter((l) => l.success === true).length;
  const completed = filtered.filter((l) => l.success !== null).length;
  const rate = completed > 0 ? ((successes / completed) * 100).toFixed(1) : 0;

  document.getElementById('totalMissions').textContent = total;
  document.getElementById('successCount').textContent = successes;
  document.getElementById('successRate').textContent = `${rate}%`;

  renderChart(filtered);
  renderCards(filtered.slice(0, 24)); // Render top 24 cards for smooth performance
}

// 3. Visual Presentation: Launches per Year Bar Chart
function renderChart(launches) {
  const ctx = document.getElementById('launchesChart').getContext('2d');
  if (chartInstance) chartInstance.destroy();

  // Group filtered launches by year
  const yearCounts = {};
  launches.forEach((launch) => {
    const year = new Date(launch.date_utc).getFullYear();
    yearCounts[year] = (yearCounts[year] || 0) + 1;
  });

  const sortedYears = Object.keys(yearCounts).sort();
  const counts = sortedYears.map((year) => yearCounts[year]);

  chartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: sortedYears,
      datasets: [
        {
          label: 'Launches Per Year (Filtered)',
          data: counts,
          backgroundColor: '#38bdf8',
          borderRadius: 5,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#f1f5f9' } },
      },
      scales: {
        x: { ticks: { color: '#94a3b8' }, grid: { color: '#263042' } },
        y: { ticks: { color: '#94a3b8', stepSize: 1 }, grid: { color: '#263042' } },
      },
    },
  });
}

// Render Mission Cards
function renderCards(launches) {
  cardsContainer.innerHTML = launches
    .map((launch) => {
      const date = new Date(launch.date_utc).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });

      const patchUrl =
        launch.links?.patch?.small ||
        'https://images2.imgbox.com/3c/0e/T8iJcSN3_o.png';

      let badgeClass = 'upcoming';
      let badgeText = 'Upcoming / TBD';
      if (launch.success === true) {
        badgeClass = 'success';
        badgeText = 'Success';
      } else if (launch.success === false) {
        badgeClass = 'failure';
        badgeText = 'Failure';
      }

      return `
        <div class="mission-card">
          <div>
            <div class="card-header">
              <img src="${patchUrl}" alt="${launch.name} patch" class="mission-patch" />
              <div>
                <h4>${launch.name}</h4>
                <span class="flight-num">Flight #${launch.flight_number}</span>
              </div>
            </div>
            <p class="mission-details">
              ${launch.details || 'No mission briefing available in telemetry logs.'}
            </p>
          </div>
          <div class="card-footer">
            <span>📅 ${date}</span>
            <span class="badge ${badgeClass}">${badgeText}</span>
          </div>
        </div>
      `;
    })
    .join('');
}

// Event Listeners
searchInput.addEventListener('input', updateDashboard);
statusFilter.addEventListener('change', updateDashboard);
sortFilter.addEventListener('change', updateDashboard);

// Initialize
fetchData();