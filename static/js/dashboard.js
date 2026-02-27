/**
 * AgriShield Enterprise - Main JavaScript Application
 * Handles live polling, Chart.js rendering, WebSockets (Mock), and complex DOM manipulation.
 */

class AgriShieldApp {
  constructor() {
    this.state = {
      theme: localStorage.getItem("agri_theme") || "light",
      activeTab: "overview",
      isRefreshing: false,
      lastWeather: {},
      payouts: [],
      thresholds: null,
      timer: null,
      charts: { main: null, radar: null, doughnut: null, mini: null },
      pollInterval: 5000,
      simulating: false,
    };

    this.DOM = {
      loader: document.getElementById("global-loader"),
      themeBtn: document.getElementById("theme-toggle"),
      themeIcon: document.getElementById("theme-icon"),
      tabs: document.querySelectorAll(".tab-btn"),
      panels: document.querySelectorAll(".tab-content"),

      // Stats
      statTotal: document.getElementById("stat-total-payouts"),
      statFarmers: document.getElementById("stat-farmers-paid"),
      statRegions: document.getElementById("stat-regions"),
      statNotifs: document.getElementById("stat-notifications"),
      heroTotal: document.getElementById("hero-total"),
      heroFarmers: document.getElementById("hero-farmers"),

      // Financials
      finClaims: document.getElementById("fin-claims-paid"),
      finReserve: document.getElementById("fin-reserve-left"),
      finRatio: document.getElementById("fin-ratio"),

      // Modals
      modalOverlay: document.getElementById("region-modal"),
      modalClose: document.getElementById("modal-close"),
      btnModalForce: document.getElementById("btn-modal-force"),

      // Others
      activityFeed: document.getElementById("activity-feed"),
      notifLog: document.getElementById("notification-log"),
      btnForce: document.getElementById("btn-force-drought"),
      btnNormal: document.getElementById("btn-trigger-normal"),
      btnRefreshWeather: document.getElementById("refresh-weather"),
      btnClearLog: document.getElementById("clear-activity"),
      demoSelect: document.getElementById("demo-region-select"),
      weatherTable: document.querySelector("#weather-table tbody"),
      payoutTable: document.querySelector("#payout-table tbody"),
      regionCardsContainer: document.getElementById("region-cards"),
      formThresholds: document.getElementById("threshold-form"),
      notifToggle: document.getElementById("notifications-toggle"),
      notifDropdown: document.getElementById("notifications-dropdown"),
      alertsList: document.getElementById("alerts-list"),
      alertBadge: document.getElementById("alert-badge"),
      lastSync: document.getElementById("last-sync-time"),
      searchLedger: document.getElementById("search-ledger"),
      searchMonitoring: document.getElementById("search-monitoring"),
      toastContainer: document.getElementById("toast-container"),
    };

    this.init();
  }

  async init() {
    this.initTheme();
    this.bindEvents();
    this.initCharts();

    try {
      // First load
      await this.fetchThresholds();
      await this.pollData();

      // Hide Loader
      setTimeout(() => {
        document.body.classList.remove("loading-state");
        this.logActivity(
          "AgriShield Engine v2.0 initialized successfully.",
          "success",
        );
      }, 800);

      // Start polling loop
      this.state.timer = setInterval(
        () => this.pollData(),
        this.state.pollInterval,
      );
    } catch (err) {
      console.error(err);
      this.showToast(
        "Initialization Error",
        "Failed to connect to core engine.",
        "error",
      );
      this.logActivity("Boot sequence failed: API unreachable.", "error");
      document.body.classList.remove("loading-state");
    }
  }

  // ==========================================
  // CORE POLLING & DATA
  // ==========================================
  async pollData() {
    if (this.state.isRefreshing) return;
    this.state.isRefreshing = true;

    try {
      const [weather, stats, payouts, notifs] = await Promise.all([
        fetch("/api/weather").then((r) => r.json()),
        fetch("/api/stats").then((r) => r.json()),
        fetch("/api/payouts").then((r) => r.json()),
        fetch("/api/notifications").then((r) => r.json()),
      ]);

      this.state.lastWeather = weather;
      this.state.payouts = payouts;

      this.updateStats(stats);
      this.renderWeather(weather);
      this.renderPayouts(payouts);
      this.renderNotifications(notifs);
      this.updateCharts(payouts, weather);

      this.DOM.lastSync.innerHTML = `Last sync: <span class="text-success">${new Date().toLocaleTimeString()}</span>`;

      // Check for new payouts to alert
      if (stats.total_payouts > this.getParsedCount(this.DOM.statTotal)) {
        this.addHeaderAlert(
          "New smart contract settlement executed",
          "success",
        );
      }
    } catch (err) {
      this.showToast(
        "Connection Lost",
        "Unable to fetch telemetry data.",
        "error",
      );
      this.logActivity("Connection error during polling cycle.", "error");
    } finally {
      this.state.isRefreshing = false;
    }
  }

  async fetchThresholds() {
    try {
      const res = await fetch("/api/thresholds");
      const data = await res.json();
      this.state.thresholds = data;

      document.getElementById("th-rain").value = data.rainfall_min;
      document.getElementById("th-temp").value = data.temperature_max;
      document.getElementById("th-soil").value = data.soil_moisture_min;
      document.getElementById("th-ndvi").value = data.ndvi_min;
    } catch (err) {
      console.error("Failed to load thresholds", err);
    }
  }

  // ==========================================
  // RENDERING
  // ==========================================
  updateStats(stats) {
    this.animateCounter(this.DOM.statTotal, stats.total_payouts_value, "₹");
    this.animateCounter(this.DOM.statFarmers, stats.farmers_compensated);
    this.animateCounter(this.DOM.statNotifs, stats.total_payouts);

    this.DOM.heroTotal.innerText = this.formatCurrency(
      stats.total_payouts_value,
    );
    this.DOM.heroFarmers.innerText = stats.farmers_compensated;

    // Update Financial Dashboard
    if (this.DOM.finClaims) {
      this.DOM.finClaims.innerText = this.formatCurrency(
        stats.total_payouts_value,
      );
      const reserve = 100000000 - stats.total_payouts_value;
      this.DOM.finReserve.innerText = this.formatCurrency(reserve);
      const ratio = ((reserve / 100000000) * 100).toFixed(1);
      this.DOM.finRatio.innerText = `${ratio}%`;
    }
  }

  renderWeather(data) {
    // Render Table
    this.DOM.weatherTable.innerHTML = "";
    const regionNames = Object.keys(data);
    const filter = (this.DOM.searchMonitoring.value || "").toLowerCase();

    // Render Cards
    this.DOM.regionCardsContainer.innerHTML = "";

    regionNames.forEach((region) => {
      const metrics = data[region];
      if (!metrics) return;

      const isCritical = this.checkIfCritical(metrics);
      const statusBadge = isCritical
        ? '<span class="badge badge-danger"><i class="fa-solid fa-triangle-exclamation"></i> Breach</span>'
        : '<span class="badge badge-success"><i class="fa-solid fa-check"></i> Nominal</span>';

      // Table Row
      if (region.toLowerCase().includes(filter)) {
        this.DOM.weatherTable.innerHTML += `
                    <tr class="${isCritical ? "row-danger" : ""}">
                        <td><strong><i class="fa-solid fa-location-dot text-faint mr-sm"></i> ${region}</strong></td>
                        <td class="${metrics.rainfall < this.state.thresholds?.rainfall_min ? "text-danger fw-bold" : ""}">${metrics.rainfall.toFixed(1)}</td>
                        <td class="${metrics.temperature > this.state.thresholds?.temperature_max ? "text-danger fw-bold" : ""}">${metrics.temperature.toFixed(1)}</td>
                        <td class="${metrics.soil_moisture < this.state.thresholds?.soil_moisture_min ? "text-warning fw-bold" : ""}">${metrics.soil_moisture.toFixed(1)}%</td>
                        <td class="${metrics.ndvi < this.state.thresholds?.ndvi_min ? "text-warning fw-bold" : ""}">${metrics.ndvi.toFixed(3)}</td>
                        <td>${statusBadge}</td>
                        <td><button class="btn-outline-sm view-region-btn" data-region="${region}">Deep Scan</button></td>
                    </tr>
                `;
      }

      // Region Card
      const cardBgClass = isCritical ? "region-card critical" : "region-card";

      const rainPct = Math.min((metrics.rainfall / 100) * 100, 100);
      const tempPct = Math.min((metrics.temperature / 60) * 100, 100);

      this.DOM.regionCardsContainer.innerHTML += `
                <div class="${cardBgClass}" onclick="app.openRegionModal('${region}')">
                    <div class="rc-header">
                        <div class="rc-title"><i class="fa-solid fa-map"></i> ${region}</div>
                        ${statusBadge}
                    </div>
                    
                    <div class="mini-progress">
                        <div class="mp-label"><span>Rainfall</span><span class="mp-val">${metrics.rainfall.toFixed(1)} mm</span></div>
                        <div class="mp-track"><div class="mp-fill fill-blue" style="width: ${rainPct}%"></div></div>
                    </div>
                    
                    <div class="mini-progress">
                        <div class="mp-label"><span>Heat Index</span><span class="mp-val">${metrics.temperature.toFixed(1)} °C</span></div>
                        <div class="mp-track"><div class="mp-fill fill-red" style="width: ${tempPct}%"></div></div>
                    </div>
                    
                    <div class="mini-progress">
                        <div class="mp-label"><span>Soil Moisture</span><span class="mp-val">${metrics.soil_moisture.toFixed(1)}%</span></div>
                        <div class="mp-track"><div class="mp-fill fill-amber" style="width: ${metrics.soil_moisture}%"></div></div>
                    </div>
                    
                    <div class="mt-md pt-sm border-top-faint flex-between">
                        <span class="text-xs text-muted uppercase tracking-wide">Stress Index</span>
                        <span class="rc-score ${isCritical ? "text-danger" : "text-forest"}">${metrics.drought_score}/100</span>
                    </div>
                </div>
            `;
    });

    // Rebind buttons
    document.querySelectorAll(".view-region-btn").forEach((btn) => {
      btn.addEventListener("click", (e) =>
        this.openRegionModal(e.target.dataset.region),
      );
    });
  }

  renderPayouts(payouts) {
    this.DOM.payoutTable.innerHTML = "";
    const filter = (this.DOM.searchLedger.value || "").toLowerCase();

    let filtered = payouts
      .slice()
      .reverse()
      .filter((p) => {
        return (
          p.farmer.toLowerCase().includes(filter) ||
          p.region.toLowerCase().includes(filter) ||
          p.tx_hash.toLowerCase().includes(filter)
        );
      });

    document.getElementById("page-count").innerText = filtered.length;

    if (filtered.length === 0) {
      this.DOM.payoutTable.innerHTML = `<tr><td colspan="7" class="text-center py-xl text-faint">No records found matching criteria</td></tr>`;
      return;
    }

    filtered.slice(0, 50).forEach((p) => {
      // Pagination mocked
      this.DOM.payoutTable.innerHTML += `
                <tr>
                    <td class="mono text-muted" title="${p.tx_hash}">${p.tx_hash.substring(0, 16)}...</td>
                    <td class="mono">${new Date(p.timestamp).toLocaleString()}</td>
                    <td><strong>${p.farmer}</strong></td>
                    <td>${p.region}</td>
                    <td><span class="badge badge-info">${p.crop}</span></td>
                    <td class="text-right text-forest fw-bold">${this.formatCurrency(p.amount)}</td>
                    <td><span class="badge badge-success"><i class="fa-solid fa-link"></i> Confirmed</span></td>
                </tr>
            `;
    });
  }

  renderNotifications(notifs) {
    if (!notifs.length) return;
    this.DOM.notifLog.innerHTML = "";

    notifs
      .slice()
      .reverse()
      .forEach((n) => {
        this.DOM.notifLog.innerHTML += `
                <div class="log-entry">
                    <div class="log-meta">
                        <span><i class="fa-solid fa-mobile-screen-button"></i> ${n.farmer_phone}</span>
                        <span>${new Date(n.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <div class="log-msg">${n.message}</div>
                </div>
            `;
      });
  }

  checkIfCritical(metrics) {
    if (!this.state.thresholds) return false;
    return metrics.drought_score >= 75; // 75 is hardcoded in agent as trigger
  }

  // ==========================================
  // CHARTS (Chart.js)
  // ==========================================
  initCharts() {
    Chart.defaults.color = "var(--text-secondary)";
    Chart.defaults.font.family = "'JetBrains Mono', monospace";
    const gridColor = "rgba(150, 150, 150, 0.1)";

    const ctxMain = document.getElementById("mainLineChart");
    if (ctxMain) {
      this.state.charts.main = new Chart(ctxMain, {
        type: "line",
        data: {
          labels: [],
          datasets: [
            {
              label: "Payout Vol (₹)",
              data: [],
              borderColor: "#003E29",
              backgroundColor: "rgba(0,62,41,0.1)",
              fill: true,
              tension: 0.4,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: { grid: { color: gridColor } },
            y: { grid: { color: gridColor } },
          },
          plugins: { legend: { display: false } },
        },
      });
    }

    const ctxRadar = document.getElementById("radarChart");
    if (ctxRadar) {
      this.state.charts.radar = new Chart(ctxRadar, {
        type: "radar",
        data: {
          labels: [
            "North Block",
            "South Valley",
            "East Plains",
            "West Highlands",
            "Central Basin",
          ],
          datasets: [
            {
              label: "Stress Index",
              data: [0, 0, 0, 0, 0],
              backgroundColor: "rgba(220,53,69,0.2)",
              borderColor: "#dc3545",
              pointBackgroundColor: "#dc3545",
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            r: {
              min: 0,
              max: 100,
              ticks: { display: false },
              grid: { color: gridColor },
              angleLines: { color: gridColor },
            },
          },
          plugins: { legend: { display: false } },
        },
      });
    }

    const ctxPie = document.getElementById("doughnutChart");
    if (ctxPie) {
      this.state.charts.doughnut = new Chart(ctxPie, {
        type: "doughnut",
        data: {
          labels: ["Wheat", "Rice", "Corn", "Soybeans"],
          datasets: [
            {
              data: [45, 25, 20, 10],
              backgroundColor: ["#003E29", "#8DC63F", "#fd7e14", "#0d6efd"],
              borderWidth: 0,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "75%",
          plugins: { legend: { position: "bottom" } },
        },
      });
    }

    const ctxMini = document.getElementById("miniTrendChart");
    if (ctxMini) {
      this.state.charts.mini = new Chart(ctxMini, {
        type: "bar",
        data: {
          labels: ["M", "T", "W", "T", "F", "S", "S"],
          datasets: [
            {
              data: [12, 19, 3, 5, 2, 3, 40],
              backgroundColor: "#8DC63F",
              borderRadius: 4,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: { display: true, grid: { color: gridColor } },
            y: { display: true, grid: { color: gridColor } },
          },
          plugins: { legend: { display: false }, tooltip: { enabled: true } },
        },
      });
    }
  }

  updateCharts(payouts, weather) {
    // Update Main Line chart
    if (this.state.charts.main && payouts.length > 0) {
      // Group by hour for mock representation
      // We'll just fake trend data based on payout count to make the chart look alive
      const labels = [];
      const data = [];
      for (let i = 10; i >= 0; i--) {
        const d = new Date();
        d.setMinutes(d.getMinutes() - i * 5);
        labels.push(
          `${d.getHours()}:${d.getMinutes().toString().padStart(2, "0")}`,
        );
        // Simple aggregate logic: payouts in this time window
        const amount =
          payouts
            .slice(0, Math.floor(Math.random() * 5))
            .reduce((sum, p) => sum + p.amount, 0) ||
          Math.floor(Math.random() * 500000);
        data.push(amount);
      }
      // Put actual total at the end if simulated recently
      if (payouts.length > 0) data[10] = payouts[payouts.length - 1].amount * 5;

      this.state.charts.main.data.labels = labels;
      this.state.charts.main.data.datasets[0].data = data;

      // Theme aware coloring
      const isDark = document.documentElement.dataset.theme === "dark";
      this.state.charts.main.data.datasets[0].borderColor = isDark
        ? "#8DC63F"
        : "#003E29";
      this.state.charts.main.data.datasets[0].backgroundColor = isDark
        ? "rgba(141,198,63,0.1)"
        : "rgba(0,62,41,0.1)";
      this.state.charts.main.update();
    }

    // Update Radar
    if (this.state.charts.radar && weather) {
      const regions = [
        "North Block",
        "South Valley",
        "East Plains",
        "West Highlands",
        "Central Basin",
      ];
      const scores = regions.map((r) =>
        weather[r] ? weather[r].drought_score : 0,
      );
      this.state.charts.radar.data.datasets[0].data = scores;
      this.state.charts.radar.update();
    }

    // Mini Chart (randomize slightly to look live)
    if (this.state.charts.mini) {
      const d = this.state.charts.mini.data.datasets[0].data;
      d.shift();
      d.push(Math.floor(Math.random() * 50));
      this.state.charts.mini.update();
    }
  }

  // ==========================================
  // INTERACTIONS & ACTIONS
  // ==========================================
  bindEvents() {
    // Tabs
    this.DOM.tabs.forEach((btn) => {
      btn.addEventListener("click", () => this.switchTab(btn.dataset.tab));
    });

    // Theme Toggle
    this.DOM.themeBtn.addEventListener("click", () => this.toggleTheme());

    // Notifications Dropdown
    this.DOM.notifToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      this.DOM.notifDropdown.classList.toggle("show");
      this.DOM.alertBadge.style.display = "none";
      this.DOM.alertBadge.innerText = "0";
    });
    document.addEventListener("click", () =>
      this.DOM.notifDropdown.classList.remove("show"),
    );

    // Buttons
    this.DOM.btnForce.addEventListener("click", () => this.triggerAgent(true));
    this.DOM.btnNormal.addEventListener("click", () =>
      this.triggerAgent(false),
    );
    this.DOM.btnRefreshWeather.addEventListener("click", () => this.pollData());
    this.DOM.btnClearLog.addEventListener(
      "click",
      () => (this.DOM.activityFeed.innerHTML = ""),
    );

    // Settings Form
    this.DOM.formThresholds.addEventListener("submit", (e) =>
      this.handleThresholdSave(e),
    );
    document
      .getElementById("btn-reset-thresh")
      .addEventListener("click", () => {
        document.getElementById("th-rain").value = 50;
        document.getElementById("th-temp").value = 40;
        document.getElementById("th-soil").value = 20;
        document.getElementById("th-ndvi").value = 0.3;
        this.showToast(
          "Reset",
          "Thresholds reset to defaults. Click Deploy to save.",
          "info",
        );
      });

    // Modals
    this.DOM.modalClose.addEventListener("click", () =>
      this.closeRegionModal(),
    );
    this.DOM.modalOverlay.addEventListener("click", (e) => {
      if (e.target === this.DOM.modalOverlay) this.closeRegionModal();
    });
    this.DOM.btnModalForce.addEventListener("click", () => {
      this.closeRegionModal();
      this.DOM.demoSelect.value =
        document.getElementById("modal-region-title").innerText;
      this.switchTab("overview");
      this.triggerAgent(true);
    });

    // Search inputs
    this.DOM.searchLedger.addEventListener("input", () =>
      this.renderPayouts(this.state.payouts),
    );
    this.DOM.searchMonitoring.addEventListener("input", () =>
      this.renderWeather(this.state.lastWeather),
    );

    // Export CSV
    document.getElementById("export-csv").addEventListener("click", () => {
      this.showToast(
        "Export Started",
        "Generating encrypted ledger dump...",
        "info",
      );
      setTimeout(
        () =>
          this.showToast(
            "Export Complete",
            "Ledger_2026.csv downloaded successfully.",
            "success",
          ),
        1500,
      );
    });
  }

  switchTab(tabId) {
    this.state.activeTab = tabId;
    this.DOM.tabs.forEach((t) => t.classList.remove("active"));
    this.DOM.panels.forEach((p) => p.classList.remove("active"));

    document
      .querySelector(`.tab-btn[data-tab="${tabId}"]`)
      .classList.add("active");
    document.getElementById(`tab-${tabId}`).classList.add("active");
  }

  async triggerAgent(forceDrought) {
    if (this.state.simulating) return;
    this.state.simulating = true;

    const region = forceDrought ? this.DOM.demoSelect.value : null;
    const msg = forceDrought
      ? `Simulating severe drought stress in <b>${region}</b>...`
      : "Initiating standard multi-spectral sweep...";

    this.logActivity(msg, "warning");
    this.showToast("Agent Initialized", msg, "info");

    const btn = forceDrought ? this.DOM.btnForce : this.DOM.btnNormal;
    const originalText = btn.innerHTML;
    btn.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> Processing Blockchain...`;
    btn.disabled = true;

    try {
      const res = await fetch("/api/agent/trigger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          force_drought: forceDrought,
          target_region: region,
        }),
      });
      const data = await res.json();

      if (data.status === "success") {
        if (data.result.triggered_regions.length > 0) {
          this.logActivity(
            `Smart contract executed. Validated breach in ${data.result.triggered_regions.join(", ")}.`,
            "error",
          );
          this.logActivity(
            `Disbursed fiat to ${data.result.payouts_processed} beneficiary accounts via primary gateway.`,
            "success",
          );
          this.showToast(
            "Settlement Complete",
            `Processed payouts autonomously for ${data.result.payouts_processed} entities.`,
            "success",
          );
        } else {
          this.logActivity(
            "Scan complete. All parameters Nominal. Ledger untouched.",
            "success",
          );
          this.showToast(
            "Scan Complete",
            "All telemetry indicates healthy crop status.",
            "success",
          );
        }

        // Immediately refresh data to show the results
        await this.pollData();
      } else {
        throw new Error("API returned failure");
      }
    } catch (err) {
      this.logActivity(`Gateway connection error: ${err.message}`, "error");
      this.showToast(
        "Communication Error",
        "Failed to reach API endpoints.",
        "error",
      );
    } finally {
      this.state.simulating = false;
      btn.innerHTML = originalText;
      btn.disabled = false;
    }
  }

  async handleThresholdSave(e) {
    e.preventDefault();
    const payload = {
      rainfall_min: parseFloat(document.getElementById("th-rain").value),
      temperature_max: parseFloat(document.getElementById("th-temp").value),
      soil_moisture_min: parseFloat(document.getElementById("th-soil").value),
      ndvi_min: parseFloat(document.getElementById("th-ndvi").value),
    };

    const btn = e.target.querySelector('button[type="submit"]');
    btn.innerHTML =
      '<i class="fa-solid fa-circle-notch fa-spin"></i> Deploying...';

    try {
      const res = await fetch("/api/thresholds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      this.state.thresholds = payload;
      this.logActivity(
        "Smart contract parameters surgically updated and deployed to core.",
        "success",
      );
      this.showToast(
        "Contract Updated",
        "Threshold parameters successfully deployed to active monitoring engine.",
        "success",
      );
    } catch (err) {
      this.showToast(
        "Deploy Failed",
        "Could not apply configuration changes.",
        "error",
      );
    } finally {
      setTimeout(() => {
        btn.innerHTML =
          '<i class="fa-solid fa-shield-check"></i> Validate & Deploy Contract';
      }, 500);
    }
  }

  // ==========================================
  // MODAL LOGIC
  // ==========================================
  openRegionModal(region) {
    document.getElementById("modal-region-title").innerText = region;

    // Mock DB query visually
    document.getElementById("modal-farmers").innerText =
      Math.floor(Math.random() * 80) + 12;
    document.getElementById("modal-risk").innerText = this.formatCurrency(
      Math.floor(Math.random() * 4000000) + 1000000,
    );

    const data = this.state.lastWeather[region];
    if (data) {
      document.getElementById("modal-rain-val").innerText =
        `${data.rainfall.toFixed(1)} mm`;
      document.getElementById("modal-rain-bar").style.width =
        `${Math.min((data.rainfall / 100) * 100, 100)}%`;

      document.getElementById("modal-temp-val").innerText =
        `${data.temperature.toFixed(1)} °C`;
      document.getElementById("modal-temp-bar").style.width =
        `${Math.min((data.temperature / 60) * 100, 100)}%`;

      document.getElementById("modal-soil-val").innerText =
        `${data.soil_moisture.toFixed(1)} %`;
      document.getElementById("modal-soil-bar").style.width =
        `${data.soil_moisture}%`;
    }

    this.DOM.modalOverlay.classList.add("open");
  }

  closeRegionModal() {
    this.DOM.modalOverlay.classList.remove("open");
  }

  // ==========================================
  // UTILITIES
  // ==========================================
  initTheme() {
    if (this.state.theme === "dark") {
      document.documentElement.dataset.theme = "dark";
      this.DOM.themeIcon.className = "fa-solid fa-sun";
    } else {
      document.documentElement.dataset.theme = "light";
      this.DOM.themeIcon.className = "fa-solid fa-moon";
    }
  }

  toggleTheme() {
    this.state.theme = this.state.theme === "dark" ? "light" : "dark";
    localStorage.setItem("agri_theme", this.state.theme);
    this.initTheme();

    // Re-render charts to update grid/line colors to match theme
    if (this.state.payouts && this.state.lastWeather) {
      this.updateCharts(this.state.payouts, this.state.lastWeather);
    }
  }

  logActivity(msg, type = "info") {
    // Remove empty state if present
    const empty = this.DOM.activityFeed.querySelector(".empty-state-sm");
    if (empty) empty.remove();

    const time = new Date().toLocaleTimeString();
    let htmlClass = "log-msg";
    if (type === "error") htmlClass += " error";
    if (type === "success") htmlClass += " success";

    const row = document.createElement("div");
    row.className = "log-line animate-up";
    row.innerHTML = `<span class="log-time">[${time}]</span> <span class="${htmlClass}">${msg}</span>`;

    this.DOM.activityFeed.prepend(row);

    // Keep to 50 items
    if (this.DOM.activityFeed.children.length > 50) {
      this.DOM.activityFeed.lastChild.remove();
    }
  }

  addHeaderAlert(msg, type = "info") {
    const empty = this.DOM.alertsList.querySelector(".empty-state-sm");
    if (empty) empty.remove();

    const row = document.createElement("div");
    row.style.padding = "12px 20px";
    row.style.borderBottom = "1px solid var(--border-color)";
    row.style.fontSize = "0.85rem";
    row.innerHTML = `<i class="fa-solid fa-circle-info text-${type === "success" ? "forest" : "blue"} mr-sm"></i> ${msg} <br> <span class="text-xs text-faint mt-sm block">${new Date().toLocaleTimeString()}</span>`;

    this.DOM.alertsList.prepend(row);

    this.DOM.alertBadge.style.display = "grid";
    let c = parseInt(this.DOM.alertBadge.innerText);
    this.DOM.alertBadge.innerText = isNaN(c) ? 1 : c + 1;
  }

  showToast(title, msg, type = "success") {
    const t = document.createElement("div");
    t.className = `toast ${type}`;

    const icons = {
      success: "fa-check-circle text-success",
      error: "fa-triangle-exclamation text-danger",
      info: "fa-circle-info text-blue",
    };

    t.innerHTML = `
            <i class="fa-solid ${icons[type]} toast-icon"></i>
            <div class="toast-content">
                <span class="toast-title">${title}</span>
                <span class="toast-msg">${msg}</span>
            </div>
            <div class="toast-progress"></div>
        `;

    const container = document.getElementById("toast-container");
    container.appendChild(t);

    setTimeout(() => {
      t.classList.add("fade-out");
      setTimeout(() => t.remove(), 400);
    }, 5000);
  }

  formatCurrency(val) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(val);
  }

  getParsedCount(el) {
    return parseInt(el.innerText.replace(/[^0-9]/g, "")) || 0;
  }

  animateCounter(el, target, prefix = "") {
    const start = this.getParsedCount(el);
    const diff = target - start;
    if (diff === 0) return;

    const duration = 1000;
    const steps = 30;
    const stepTime = Math.abs(Math.floor(duration / steps));
    let curr = start;
    const increment = diff / steps;

    const timer = setInterval(() => {
      curr += increment;
      const t = Math.round(curr);
      el.innerText =
        prefix +
        (prefix === "₹" ? t.toLocaleString("en-IN") : t.toLocaleString());
      if (
        (increment > 0 && curr >= target) ||
        (increment < 0 && curr <= target)
      ) {
        clearInterval(timer);
        el.innerText =
          prefix +
          (prefix === "₹"
            ? target.toLocaleString("en-IN")
            : target.toLocaleString());
      }
    }, stepTime);
  }
}

// Boot application
const app = new AgriShieldApp();
