/* SHONA GIS Land & Carbon MRV Console — application logic */

(function () {
  const DATA = window.DASHBOARD_DATA;
  if (!DATA) {
    console.error('Dashboard data missing');
    return;
  }

  const state = {
    programme: 'All',
    round: DATA.meta.latest_round,
    selectedId: null,
    map: null,
    markers: [],
    trendChart: null,
  };

  const fmt = {
    int: (n) => Math.round(n).toLocaleString('en-US'),
    compact: (n) => {
      if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
      if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1) + 'k';
      return Math.round(n).toLocaleString('en-US');
    },
    ha: (n) =>
      n >= 1000
        ? (n / 1000).toFixed(1) + 'k'
        : n.toLocaleString('en-US', { maximumFractionDigits: 1 }),
    moneyM: (n) => (n / 1e6).toFixed(1),
  };

  function filteredEnterprises() {
    return DATA.enterprises.filter((e) => {
      if (state.programme === 'All') return true;
      return e.programme === state.programme;
    });
  }

  function animateValue(el, target, formatter, duration = 900) {
    const start = performance.now();
    const from = 0;
    function frame(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = from + (target - from) * eased;
      el.textContent = formatter(val);
      if (t < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function updateGauges() {
    const ents = filteredEnterprises();
    const k = DATA.kpis;
    const c = DATA.carbon;
    const t = DATA.targets;

    // Scale portfolio KPIs by programme filter (enterprise-level sums)
    const land = ents.reduce((s, e) => s + e.ha, 0);
    const farmers = ents.reduce((s, e) => s + e.farmers, 0);
    const jobs = ents.reduce((s, e) => s + e.jobs, 0);
    const finance = ents.reduce((s, e) => s + e.finance, 0);
    const carbon = ents.reduce((s, e) => s + e.net_carbon, 0);
    const womenJobs = ents.reduce((s, e) => s + e.women_jobs, 0);
    const womenFarmers = Math.round(
      farmers * (k.women_farmers / Math.max(k.active_farmers, 1))
    );

    const scale =
      state.programme === 'All' ? 1 : ents.length / Math.max(k.enterprises, 1);

    animateValue(document.getElementById('gLand'), land, fmt.ha);
    animateValue(document.getElementById('gCarbon'), carbon, (n) => fmt.compact(n));
    animateValue(document.getElementById('gFarmers'), farmers, fmt.compact);
    animateValue(document.getElementById('gJobs'), jobs, fmt.int);
    animateValue(document.getElementById('gFinance'), finance / 1e6, (n) => n.toFixed(1));

    document.getElementById('gLandSub').textContent =
      `${fmt.int(land)} ha · target ${fmt.int(t.land_ha)} ha`;
    document.getElementById('gCarbonSub').textContent =
      `Pathway to ${fmt.int(t.carbon_tco2e)} tCO₂e (5yr)`;
    document.getElementById('gFarmersSub').textContent =
      `${fmt.int(womenFarmers)} women · ${fmt.int(Math.round(farmers * (k.youth_farmers / Math.max(k.active_farmers, 1))))} youth`;
    document.getElementById('gJobsSub').textContent =
      `${Math.round((100 * womenJobs) / Math.max(jobs, 1))}% women · target ${t.jobs}`;
    document.getElementById('gFinanceSub').textContent =
      `Revenue ${fmt.moneyM(ents.reduce((s, e) => s + e.revenue, 0))}M KES`;

    document.getElementById('gLandBar').style.width =
      Math.min(100, (land / t.land_ha) * 100 * 8).toFixed(1) + '%';
    document.getElementById('gCarbonBar').style.width =
      Math.min(100, (carbon / t.carbon_tco2e) * 100 * 6).toFixed(1) + '%';
    document.getElementById('gFarmersBar').style.width =
      Math.min(100, (farmers / t.households) * 100 * 5).toFixed(1) + '%';
    document.getElementById('gJobsBar').style.width =
      Math.min(100, (jobs / t.jobs) * 100).toFixed(1) + '%';
    document.getElementById('gFinanceBar').style.width =
      Math.min(100, 55 + scale * 30) + '%';

    // Map stats / carbon (portfolio GIS — scale lightly when filtered)
    const gee = DATA.gee;
    const carb = DATA.carbon;
    document.getElementById('msMapped').textContent = fmt.ha(gee.mapped_ha * scale);
    document.getElementById('msCover').textContent = fmt.ha(gee.current_cover * scale);
    document.getElementById('msGain').textContent =
      '+' + fmt.ha((gee.gain - gee.loss) * scale);

    document.getElementById('cRemovals').textContent = fmt.compact(carb.removals * scale);
    document.getElementById('cAvoided').textContent = fmt.compact(carb.avoided * scale);
    document.getElementById('cEmissions').textContent = fmt.compact(
      carb.gross_emissions * scale
    );
    document.getElementById('cNet').textContent = fmt.compact(carb.net_benefit * scale);

    const ndvi = gee.ndvi;
    document.getElementById('ndviVal').textContent =
      (ndvi >= 0 ? '+' : '') + ndvi.toFixed(3);
    // Map NDVI (-0.1..0.2) onto meter
    const pct = Math.max(5, Math.min(95, ((ndvi + 0.05) / 0.25) * 100));
    document.getElementById('ndviNeedle').style.left = pct + '%';

    document.getElementById('verifyNote').textContent =
      `Field verified ${gee.field_verified}% of mapped area · Tree cover gain ${fmt.ha(gee.gain)} ha / loss ${fmt.ha(gee.loss)} ha · Agroforestry ${fmt.ha(carb.agroforestry_ha)} ha`;

    document.getElementById('insWomenJobs').textContent =
      Math.round((100 * womenJobs) / Math.max(jobs, 1)) + '%';
    document.getElementById('insWomenFarmers').textContent =
      Math.round((100 * k.women_farmers) / Math.max(k.active_farmers, 1)) + '%';
    document.getElementById('insYouthJobs').textContent =
      Math.round((100 * k.youth_jobs) / Math.max(k.total_jobs, 1)) + '%';
    document.getElementById('insSpecies').textContent = k.species_avg.toFixed(1);
    document.getElementById('insIndigenous').textContent = k.indigenous_avg.toFixed(1);
    document.getElementById('insFmnr').textContent = fmt.ha(k.fmnr_ha * scale) + ' ha';
    document.getElementById('insSurvival').textContent = k.survival_pct.toFixed(1) + '%';
  }

  function initMap() {
    state.map = L.map('map', {
      zoomControl: true,
      attributionControl: true,
      scrollWheelZoom: true,
    }).setView([0.15, 35.5], 7);

    L.tileLayer(
      'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
      {
        attribution:
          '&copy; OpenStreetMap &copy; CARTO · Demonstration basemap',
        maxZoom: 18,
      }
    ).addTo(state.map);

    updateMarkers();
    setTimeout(() => state.map.invalidateSize(), 200);
    setTimeout(() => state.map.invalidateSize(), 800);
  }

  function updateMarkers() {
    state.markers.forEach((m) => state.map.removeLayer(m));
    state.markers = [];

    const ents = filteredEnterprises();
    const maxHa = Math.max(...ents.map((e) => e.ha), 1);
    const bounds = [];

    // Jitter overlapping county pins
    const countyCount = {};
    ents.forEach((e) => {
      const key = e.county;
      countyCount[key] = (countyCount[key] || 0) + 1;
      const idx = countyCount[key] - 1;
      const angle = idx * 1.1;
      const lat = e.lat + Math.sin(angle) * 0.08 * idx;
      const lng = e.lng + Math.cos(angle) * 0.1 * idx;
      const size = 16 + (e.ha / maxHa) * 16;

      const icon = L.divIcon({
        className: 'custom-marker',
        html: `<div class="pin ${e.programme.toLowerCase()}" style="width:${size}px;height:${size}px"></div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size],
        popupAnchor: [0, -size],
      });

      const marker = L.marker([lat, lng], { icon })
        .addTo(state.map)
        .bindPopup(
          `<strong>${e.name}</strong>
           <div style="font-family:IBM Plex Mono,monospace;font-size:11px;line-height:1.55;margin-top:4px">
           ${e.programme} · ${e.value_chain}<br>
           ${e.county} · ${e.stage}<br>
           Restoration: <b>${e.ha.toFixed(1)} ha</b><br>
           Farmers: ${e.farmers} · Jobs: ${e.jobs}<br>
           Tree cover: ${e.tree_cover.toFixed(1)} ha · NDVI Δ ${e.ndvi.toFixed(3)}<br>
           Net carbon: <b>${e.net_carbon.toFixed(1)} tCO₂e</b>
           </div>`
        );

      marker.on('click', () => {
        state.selectedId = e.id;
        renderLedger();
      });

      state.markers.push(marker);
      bounds.push([lat, lng]);
    });

    if (bounds.length) {
      state.map.fitBounds(bounds, { padding: [40, 40], maxZoom: 8 });
    }
  }

  function renderLedger() {
    const ents = filteredEnterprises().slice().sort((a, b) => b.ha - a.ha);
    const body = document.getElementById('ledgerBody');
    body.innerHTML = ents
      .map(
        (e) => `
      <tr data-id="${e.id}" class="${e.id === state.selectedId ? 'selected' : ''}">
        <td class="name">${e.name.replace(/^Rootical |^Neycha /, '')}</td>
        <td><span class="tag ${e.programme.toLowerCase()}">${e.programme.slice(0, 3)}</span></td>
        <td>${e.county}</td>
        <td>${e.value_chain}</td>
        <td>${e.ha.toFixed(0)}</td>
        <td>${e.farmers}</td>
        <td>${e.jobs}</td>
        <td>${e.net_carbon.toFixed(0)}</td>
        <td>${e.survival.toFixed(0)}%</td>
      </tr>`
      )
      .join('');

    document.getElementById('ledgerCount').textContent =
      `${ents.length} enterprises`;

    body.querySelectorAll('tr').forEach((tr) => {
      tr.addEventListener('click', () => {
        state.selectedId = tr.dataset.id;
        renderLedger();
        const ent = DATA.enterprises.find((e) => e.id === state.selectedId);
        if (ent && state.map) {
          state.map.flyTo([ent.lat, ent.lng], 9, { duration: 0.8 });
          const m = state.markers.find((mk) => {
            const ll = mk.getLatLng();
            return Math.abs(ll.lat - ent.lat) < 0.2;
          });
          if (m) m.openPopup();
        }
      });
    });
  }

  function renderBars() {
    const vc = DATA.value_chains;
    const maxHa = Math.max(...Object.values(vc).map((v) => v.ha), 1);
    const vcEl = document.getElementById('valueChainBars');
    vcEl.innerHTML = Object.entries(vc)
      .sort((a, b) => b[1].ha - a[1].ha)
      .map(
        ([name, v]) => `
      <div class="bar-row">
        <div class="label-row">
          <span class="name">${name}</span>
          <span class="val">${v.ha.toFixed(0)} ha · ${v.enterprises} ent.</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${(v.ha / maxHa) * 100}%"></div></div>
      </div>`
      )
      .join('');

    const inter = DATA.interventions;
    const maxI = Math.max(...Object.values(inter), 1);
    const iEl = document.getElementById('interventionBars');
    iEl.innerHTML = Object.entries(inter)
      .sort((a, b) => b[1] - a[1])
      .map(
        ([name, v]) => `
      <div class="bar-row">
        <div class="label-row">
          <span class="name">${name}</span>
          <span class="val">${v} sites</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${(v / maxI) * 100}%;background:linear-gradient(90deg,#8a6f2f,#3d6b45)"></div></div>
      </div>`
      )
      .join('');
  }

  function initTrendChart() {
    const ctx = document.getElementById('trendChart').getContext('2d');
    const labels = DATA.trend.map((t) => t.round);
    const rest = DATA.trend.map((t) => t.restoration_ha);
    const farmers = DATA.trend.map((t) => t.active_farmers);

    Chart.defaults.font.family = "'IBM Plex Mono', monospace";

    state.trendChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Restoration ha',
            data: rest,
            borderColor: '#5c4a1c',
            backgroundColor: 'rgba(61, 107, 69, 0.18)',
            fill: true,
            tension: 0.35,
            borderWidth: 2.5,
            pointRadius: 4,
            pointBackgroundColor: '#8a6f2f',
            pointBorderColor: '#1a1712',
            yAxisID: 'y',
          },
          {
            label: 'Active farmers',
            data: farmers,
            borderColor: '#3d6b45',
            backgroundColor: 'transparent',
            tension: 0.35,
            borderWidth: 2,
            borderDash: [4, 3],
            pointRadius: 3,
            pointBackgroundColor: '#3d6b45',
            yAxisID: 'y1',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            labels: {
              color: '#3d372c',
              font: { size: 10, family: "'Libre Baskerville', serif" },
              boxWidth: 12,
            },
          },
          tooltip: {
            backgroundColor: '#1c2618',
            titleColor: '#e2c98a',
            bodyColor: '#e7dfc8',
            borderColor: '#c4a35a',
            borderWidth: 1,
          },
        },
        scales: {
          x: {
            ticks: { color: '#5c4a1c', font: { size: 9 } },
            grid: { color: 'rgba(90,70,30,0.12)' },
          },
          y: {
            position: 'left',
            ticks: { color: '#5c4a1c', font: { size: 9 } },
            grid: { color: 'rgba(90,70,30,0.1)' },
            title: {
              display: true,
              text: 'ha',
              color: '#5c4a1c',
              font: { size: 9 },
            },
          },
          y1: {
            position: 'right',
            ticks: { color: '#3d6b45', font: { size: 9 } },
            grid: { drawOnChartArea: false },
            title: {
              display: true,
              text: 'farmers',
              color: '#3d6b45',
              font: { size: 9 },
            },
          },
        },
        animation: { duration: 1200, easing: 'easeOutQuart' },
      },
    });
  }

  function bindControls() {
    document.querySelectorAll('#programmeToggles .toggle-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document
          .querySelectorAll('#programmeToggles .toggle-btn')
          .forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.programme = btn.dataset.programme;
        refresh();
      });
    });

    document.getElementById('roundSelect').addEventListener('change', (e) => {
      state.round = e.target.value;
      document.getElementById('footerRound').textContent = state.round;
      // Trend highlight — data is latest-round snapshot; show round in UI
      if (state.trendChart) {
        const idx = DATA.trend.findIndex((t) => t.round === state.round);
        state.trendChart.setActiveElements(
          idx >= 0
            ? [
                { datasetIndex: 0, index: idx },
                { datasetIndex: 1, index: idx },
              ]
            : []
        );
        state.trendChart.update();
      }
    });
  }

  function refresh() {
    updateGauges();
    updateMarkers();
    renderLedger();
  }

  function boot() {
    document.getElementById('roundSelect').value = state.round;
    document.getElementById('footerRound').textContent = state.round;
    bindControls();
    initMap();
    initTrendChart();
    renderBars();
    updateGauges();
    renderLedger();

    // Subtle entrance: animate bar fills after paint
    requestAnimationFrame(() => {
      document.querySelectorAll('.bar-fill').forEach((el) => {
        const w = el.style.width;
        el.style.width = '0%';
        requestAnimationFrame(() => {
          el.style.width = w;
        });
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
