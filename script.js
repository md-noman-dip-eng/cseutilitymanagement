
/* =====================================================
   OFFICE UTILITY MANAGEMENT SYSTEM
   Main JavaScript Application
   Version 1.0.0

   Frontend: HTML + CSS + Vanilla JavaScript
   Backend: Supabase
   Currency: BDT
   Timezone: Asia/Dhaka
===================================================== */


/* ==========================================
   1. SUPABASE CONFIGURATION
========================================== */

// এখানে তোমার Supabase Project URL এবং Anon/Publishable Key বসাবে.
// Never put Supabase service_role key in frontend code.

const SUPABASE_URL = "YOUR_SUPABASE_PROJECT_URL";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_PUBLIC_KEY";

const CLOUD_ENABLED =
  SUPABASE_URL.startsWith("https://") &&
  SUPABASE_ANON_KEY !== "YOUR_SUPABASE_ANON_PUBLIC_KEY" &&
  typeof window.supabase !== "undefined";

let db = null;

if (CLOUD_ENABLED) {
  db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
  );
}


/* ==========================================
   2. GENERATOR CONFIGURATION
========================================== */

const GENERATORS = [
  { id: "G50", name: "Generator 01", capacity: 50 },
  { id: "G300", name: "Generator 02", capacity: 300 },
  { id: "G400", name: "Generator 03", capacity: 400 }
];

const DEFAULT_DATA = {
  running: [],
  fuel: [],
  meter: [],
  tariffs: [],
  settings: {
    dieselPrice: 0,
    tank50: 0,
    tank300: 0,
    tank400: 0,
    systemName: "Office Utility Management System"
  }
};

let data = structuredClone(DEFAULT_DATA);
let currentUser = null;
let electricityChart = null;
let fuelChart = null;
let reportChart = null;


/* ==========================================
   3. GENERAL HELPERS
========================================== */

const $ = id => document.getElementById(id);

const number = value => {
  const result = Number(value);
  return Number.isFinite(result) ? result : 0;
};

const money = value =>
  "৳" + number(value).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

const liters = value =>
  number(value).toFixed(2) + " L";

const hours = value =>
  number(value).toFixed(2) + " h";

const today = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  return parts;
};

const currentMonth = () => today().slice(0, 7);

const escapeHTML = value =>
  String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

function uid() {
  return crypto.randomUUID();
}

function notify(message, error = false) {
  const toast = $("toast");

  toast.textContent = message;
  toast.classList.toggle("error", error);
  toast.classList.add("show");

  setTimeout(() => {
    toast.classList.remove("show");
  }, 2800);
}

function validateDate(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(Date.parse(date + "T00:00:00"));
}

function monthOf(date) {
  return String(date || "").slice(0, 7);
}

function generatorName(id) {
  return GENERATORS.find(g => g.id === id)?.name || id;
}

function getGenerator(id) {
  return GENERATORS.find(g => g.id === id);
}

function monthRecords(records, month) {
  return records.filter(r => monthOf(r.date) === month);
}


/* ==========================================
   4. LOCAL DEMO STORAGE
========================================== */

// Local mode is for preview/testing only.
// It is NOT a secure multi-user database.

function loadLocalData() {
  try {
    const saved = localStorage.getItem("utility_management_data");

    if (saved) {
      const parsed = JSON.parse(saved);

      data = {
        ...structuredClone(DEFAULT_DATA),
        ...parsed,
        settings: {
          ...DEFAULT_DATA.settings,
          ...(parsed.settings || {})
        }
      };
    }
  } catch (error) {
    console.error(error);
    notify("Could not load local data.", true);
  }
}

function saveLocalData() {
  if (CLOUD_ENABLED) return;

  localStorage.setItem(
    "utility_management_data",
    JSON.stringify(data)
  );
}


/* ==========================================
   5. CLOUD DATABASE
========================================== */

// Supabase table required:
// utility_records
// id, user_id, record_type, record_date,
// payload, created_at, updated_at

async function loadCloudData() {
  const { data: records, error } = await db
    .from("utility_records")
    .select("*");

  if (error) throw error;

  const fresh = structuredClone(DEFAULT_DATA);

  for (const record of records || []) {
    if (
      ["running", "fuel", "meter", "tariffs"].includes(
        record.record_type
      )
    ) {
      fresh[record.record_type].push({
        ...record.payload,
        id: record.id,
        date: record.record_date
      });
    }

    if (record.record_type === "settings") {
      fresh.settings = {
        ...fresh.settings,
        ...record.payload
      };
    }
  }

  data = fresh;
}

async function saveCloudRecord(type, record) {
  const payload = { ...record };
  delete payload.id;
  delete payload.date;

  const { data: saved, error } = await db
    .from("utility_records")
    .insert({
      user_id: currentUser.id,
      record_type: type,
      record_date: record.date,
      payload
    })
    .select()
    .single();

  if (error) throw error;

  return saved;
}

async function deleteCloudRecord(id) {
  const { error } = await db
    .from("utility_records")
    .delete()
    .eq("id", id);

  if (error) throw error;
}

async function persistRecord(type, record) {
  if (CLOUD_ENABLED) {
    const saved = await saveCloudRecord(type, record);
    record.id = saved.id;
    record.created_at = saved.created_at;
  } else {
    record.id = record.id || uid();
    record.created_at = new Date().toISOString();
    saveLocalData();
  }
}

async function deleteRecord(type, id) {
  if (CLOUD_ENABLED) {
    await deleteCloudRecord(id);
  }

  data[type] = data[type].filter(r => r.id !== id);
  saveLocalData();
}


/* ==========================================
   6. AUTHENTICATION
========================================== */

function showLogin() {
  $("loginScreen").classList.remove("hidden");
  $("app").classList.add("hidden");
}

function showApp() {
  $("loginScreen").classList.add("hidden");
  $("app").classList.remove("hidden");

  $("userEmail").textContent =
    currentUser?.email || "Demo User";

  $("userRole").textContent =
    CLOUD_ENABLED ? "Authenticated User" : "Local Demo Mode";
}

async function initializeAuth() {
  if (!CLOUD_ENABLED) {
    // Preview mode: no real authentication.
    // Configure Supabase before production deployment.
    loadLocalData();
    currentUser = { email: "Demo User", id: "local-demo" };
    showApp();
    initializeApplication();
    return;
  }

  const { data: sessionData } = await db.auth.getSession();

  currentUser = sessionData.session?.user || null;

  if (currentUser) {
    try {
      await loadCloudData();
      showApp();
      initializeApplication();
    } catch (error) {
      notify("Database connection failed: " + error.message, true);
      showLogin();
    }
  } else {
    showLogin();
  }

  db.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
      currentUser = null;
      showLogin();
    }
  });
}

$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();

  if (!CLOUD_ENABLED) {
    notify("Configure Supabase to enable real login.", true);
    return;
  }

  const email = $("loginEmail").value.trim();
  const password = $("loginPassword").value;

  const { data: result, error } = await db.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    $("authMessage").textContent = error.message;
    return;
  }

  currentUser = result.user;

  try {
    await loadCloudData();
    showApp();
    initializeApplication();
  } catch (err) {
    notify(err.message, true);
  }
});

$("signupBtn").addEventListener("click", async () => {
  if (!CLOUD_ENABLED) {
    notify("Connect Supabase first.", true);
    return;
  }

  const email = $("loginEmail").value.trim();
  const password = $("loginPassword").value;

  if (!email || password.length < 8) {
    notify("Enter email and a password of at least 8 characters.", true);
    return;
  }

  const { error } = await db.auth.signUp({
    email,
    password
  });

  notify(
    error ? error.message : "Check your email for verification."
  );
});

$("forgotBtn").addEventListener("click", async () => {
  if (!CLOUD_ENABLED) {
    notify("Configure Supabase first.", true);
    return;
  }

  const email = $("loginEmail").value.trim();

  if (!email) {
    notify("Enter your email address first.", true);
    return;
  }

  const { error } = await db.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin
  });

  notify(error ? error.message : "Password reset email sent.");
});

$("logoutBtn").addEventListener("click", async () => {
  if (CLOUD_ENABLED) {
    const { error } = await db.auth.signOut();
    if (error) return notify(error.message, true);
  }

  currentUser = null;
  showLogin();
});


/* ==========================================
   7. NAVIGATION
========================================== */

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => {
    const page = button.dataset.page;

    document.querySelectorAll(".nav-item").forEach(item =>
      item.classList.remove("active")
    );

    document.querySelectorAll(".page").forEach(item =>
      item.classList.remove("active-page")
    );

    button.classList.add("active");
    $(page).classList.add("active-page");

    $("pageTitle").textContent =
      button.textContent.trim();

    $("sidebar").classList.remove("open");

    if (page === "analytics") generateReport();
    if (page === "logbook") renderLogbook();
    if (page === "tariffs") renderTariffs();
    if (page === "dashboard") renderDashboard();
  });
});

$("menuToggle").addEventListener("click", () => {
  $("sidebar").classList.toggle("open");
});

$("themeToggle").addEventListener("click", () => {
  document.body.classList.toggle("dark");

  localStorage.setItem(
    "utility_theme",
    document.body.classList.contains("dark") ? "dark" : "light"
  );
});


/* ==========================================
   8. GENERATOR SELECT OPTIONS
========================================== */

function populateGeneratorSelects() {
  const options = GENERATORS.map(g =>
    `<option value="${g.id}">
      ${g.name} - ${g.capacity} kVA
    </option>`
  ).join("");

  $("runGenerator").innerHTML = options;
  $("fuelGenerator").innerHTML = options;
}

function renderGeneratorCards() {
  const html = GENERATORS.map(g => {
    const runs = data.running.filter(r => r.generator === g.id);
    const totalHours = runs.reduce((s, r) => s + number(r.duration), 0);

    const lastRun = [...runs].sort((a, b) =>
      b.date.localeCompare(a.date)
    )[0];

    return `
      <div class="generator-card">
        <h3>${g.name}</h3>
        <div class="capacity">${g.capacity} kVA Generator</div>
        <div class="generator-value">${hours(totalHours)}</div>
        <small>Recorded running hours</small>
        <p style="margin-top:12px">
          <span class="status ${lastRun?.status === "Standby" ? "standby" : ""}">
            ${escapeHTML(lastRun?.status || "No Record")}
          </span>
        </p>
        <p class="help-text">
          Last record: ${lastRun?.date || "Not available"}
        </p>
      </div>
    `;
  }).join("");

  $("generatorCards").innerHTML = html;
  $("generatorManagement").innerHTML = html;
}


/* ==========================================
   9. RUNNING HOURS
========================================== */

$("runningForm").addEventListener("submit", async event => {
  event.preventDefault();

  const date = $("runDate").value;
  const generator = $("runGenerator").value;
  const start = number($("startHour").value);
  const end = number($("endHour").value);

  if (!validateDate(date) || end < start) {
    return notify("Invalid date or hour meter reading.", true);
  }

  const previous = data.running
    .filter(r => r.generator === generator && r.date < date)
    .sort((a, b) => b.date.localeCompare(a.date))[0];

  if (previous && start < number(previous.end)) {
    return notify(
      "Starting meter is lower than the previous closing meter. Check for reset or rollover.",
      true
    );
  }

  const duration = end - start;

  const record = {
    date,
    generator,
    start,
    end,
    duration,
    startTime: $("startTime").value,
    stopTime: $("stopTime").value,
    status: $("runStatus").value,
    remarks: $("runRemarks").value,
    createdBy: currentUser?.email || "Demo"
  };

  try {
    await persistRecord("running", record);
    data.running.push(record);

    saveLocalData();
    $("runningForm").reset();

    $("runCalculation").textContent =
      "Calculated Running Hours: " + hours(duration);

    refreshApplication();
    notify("Running record saved successfully.");
  } catch (error) {
    notify(error.message, true);
  }
});


/* ==========================================
   10. FUEL CONSUMPTION
========================================== */

// Actual fuel consumption:
// Previous Balance + Refill - Current Balance

function calculateFuelConsumption(record) {
  if (
    record.previousBalance !== null &&
    record.currentBalance !== null &&
    record.previousBalance !== undefined &&
    record.currentBalance !== undefined
  ) {
    return number(record.previousBalance) +
      number(record.quantity) -
      number(record.currentBalance);
  }

  if (
    record.refillType === "full" &&
    record.fullStart === "yes" &&
    record.fullEnd === "yes"
  ) {
    return number(record.quantity);
  }

  return null;
}

function previousFuelEvent(generator, date) {
  return data.fuel
    .filter(r => r.generator === generator && r.date < date)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
}

$("fuelForm").addEventListener("submit", async event => {
  event.preventDefault();

  const generator = $("fuelGenerator").value;
  const date = $("fuelDate").value;
  const hourMeter = number($("fuelHour").value);
  const quantity = number($("fuelQuantity").value);

  if (!validateDate(date) || quantity <= 0) {
    return notify("Enter a valid date and fuel quantity.", true);
  }

  const previous = previousFuelEvent(generator, date);

  if (previous && hourMeter < number(previous.hourMeter)) {
    return notify("Hour meter is lower than previous refill reading.", true);
  }

  const previousBalanceValue = $("previousBalance").value;
  const currentBalanceValue = $("currentBalance").value;

  const previousBalance =
    previousBalanceValue === "" ? null : number(previousBalanceValue);

  const currentBalance =
    currentBalanceValue === "" ? null : number(currentBalanceValue);

  if (
    previousBalance !== null &&
    currentBalance !== null &&
    (previousBalance < 0 || currentBalance < 0)
  ) {
    return notify("Fuel balance cannot be negative.", true);
  }

  const record = {
    date,
    time: $("fuelTime").value,
    generator,
    hourMeter,
    quantity,
    previousBalance,
    currentBalance,
    refillType: $("refillType").value,
    fullStart: $("fullStart").value,
    fullEnd: $("fullEnd").value,
    remarks: $("fuelRemarks").value
  };

  const consumption = calculateFuelConsumption(record);

  if (consumption !== null && consumption < 0) {
    return notify("Calculated fuel consumption is negative. Check balances.", true);
  }

  try {
    await persistRecord("fuel", record);
    data.fuel.push(record);

    saveLocalData();

    $("fuelForm").reset();

    $("fuelCalculation").textContent =
      consumption === null
        ? "Fuel consumption pending: enter valid balance information or verify full-to-full conditions."
        : "Calculated Fuel Consumption: " + liters(consumption);

    refreshApplication();
    notify("Fuel refill record saved.");
  } catch (error) {
    notify(error.message, true);
  }
});


/* ==========================================
   11. FUEL ANALYTICS
========================================== */

function getFuelStats(generator, month = null) {
  const refills = data.fuel
    .filter(r =>
      r.generator === generator &&
      (!month || monthOf(r.date) <= month)
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  let totalFuel = 0;
  let totalHours = 0;
  let validIntervals = 0;

  refills.forEach((record, index) => {
    const consumption = calculateFuelConsumption(record);

    if (consumption === null) return;

    const previous = [...data.fuel]
      .filter(r =>
        r.generator === generator &&
        r.date < record.date
      )
      .sort((a, b) => b.date.localeCompare(a.date))[0];

    if (!previous) return;

    const intervalHours =
      number(record.hourMeter) - number(previous.hourMeter);

    if (intervalHours < 0 || consumption < 0) return;

    totalFuel += consumption;
    totalHours += intervalHours;
    validIntervals++;
  });

  return {
    totalFuel,
    totalHours,
    lph: totalHours > 0 ? totalFuel / totalHours : 0,
    hpl: totalFuel > 0 ? totalHours / totalFuel : 0,
    intervals: validIntervals
  };
}


/* ==========================================
   12. PDB ELECTRICITY METER
========================================== */

function getPreviousMeter(date) {
  return data.meter
    .filter(r => r.date < date)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
}

$("meterForm").addEventListener("submit", async event => {
  event.preventDefault();

  const date = $("meterDate").value;

  const total = number($("meterTotal").value);
  const peak = number($("meterPeak").value);
  const offPeak = number($("meterOffPeak").value);
  const adjustment = number($("meterAdjustment").value);

  if (!validateDate(date)) {
    return notify("Invalid meter reading date.", true);
  }

  if (peak + offPeak < 0 || total < 0) {
    return notify("Meter readings cannot be negative.", true);
  }

  const previous = getPreviousMeter(date);

  if (previous) {
    if (
      total < previous.total ||
      peak < previous.peak ||
      offPeak < previous.offPeak
    ) {
      return notify(
        "Meter reading decreased. Configure meter replacement or reset before entry.",
        true
      );
    }
  }

  const record = {
    date,
    total,
    peak,
    offPeak,
    adjustment,
    remarks: $("meterRemarks").value
  };

  const previousTotal = previous ? number(previous.total) : 0;
  const previousPeak = previous ? number(previous.peak) : 0;
  const previousOff = previous ? number(previous.offPeak) : 0;

  record.dailyTotal = total - previousTotal;
  record.dailyPeak = peak - previousPeak;
  record.dailyOffPeak = offPeak - previousOff;

  record.mismatch =
    record.dailyPeak + record.dailyOffPeak -
    record.dailyTotal - adjustment;

  try {
    await persistRecord("meter", record);
    data.meter.push(record);

    saveLocalData();

    $("meterForm").reset();

    const tolerance = 0.05;

    $("meterCalculation").textContent =
      `Total: ${record.dailyTotal.toFixed(2)} kWh | ` +
      `Peak: ${record.dailyPeak.toFixed(2)} kWh | ` +
      `Off-Peak: ${record.dailyOffPeak.toFixed(2)} kWh | ` +
      (Math.abs(record.mismatch) > tolerance
        ? "WARNING: Meter readings do not reconcile."
        : "Meter readings reconciled.");

    refreshApplication();
    notify("Meter reading saved.");
  } catch (error) {
    notify(error.message, true);
  }
});


/* ==========================================
   13. TARIFF MANAGEMENT
========================================== */

$("tariffForm").addEventListener("submit", async event => {
  event.preventDefault();

  const record = {
    date: $("tariffDate").value,
    peakRate: number($("peakRate").value),
    offPeakRate: number($("offPeakRate").value),
    additionalCharges: number($("additionalCharges").value),
    demandCharges: number($("demandCharges").value),
    vatRate: number($("vatRate").value)
  };

  if (!validateDate(record.date)) {
    return notify("Invalid tariff effective date.", true);
  }

  if (
    record.peakRate < 0 ||
    record.offPeakRate < 0 ||
    record.additionalCharges < 0 ||
    record.demandCharges < 0 ||
    record.vatRate < 0
  ) {
    return notify("Tariff values cannot be negative.", true);
  }

  try {
    await persistRecord("tariffs", record);
    data.tariffs.push(record);

    saveLocalData();
    renderTariffs();

    $("tariffForm").reset();
    notify("Tariff configuration saved.");
    refreshApplication();
  } catch (error) {
    notify(error.message, true);
  }
});

function getTariff(date) {
  return data.tariffs
    .filter(t => t.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date))[0] || {
      peakRate: 0,
      offPeakRate: 0,
      additionalCharges: 0,
      demandCharges: 0,
      vatRate: 0
    };
}

function renderTariffs() {
  const records = [...data.tariffs].sort(
    (a, b) => b.date.localeCompare(a.date)
  );

  $("tariffHistory").innerHTML = records.length
    ? `<div class="table-wrap"><table>
        <thead>
          <tr>
            <th>Effective Date</th>
            <th>Peak Rate</th>
            <th>Off-Peak Rate</th>
            <th>Additional</th>
            <th>VAT</th>
          </tr>
        </thead>
        <tbody>
          ${records.map(t => `
            <tr>
              <td>${escapeHTML(t.date)}</td>
              <td>${money(t.peakRate)}</td>
              <td>${money(t.offPeakRate)}</td>
              <td>${money(t.additionalCharges)}</td>
              <td>${number(t.vatRate)}%</td>
            </tr>
          `).join("")}
        </tbody>
      </table></div>`
    : '<div class="empty-state">No tariff records found.</div>';
}


/* ==========================================
   14. ELECTRICITY BILL CALCULATION
========================================== */

function calculateElectricityBill(month) {
  const readings = data.meter
    .filter(r => monthOf(r.date) === month)
    .sort((a, b) => a.date.localeCompare(b.date));

  let peakKwh = 0;
  let offPeakKwh = 0;
  let totalKwh = 0;
  let energyCost = 0;
  let extraCharges = 0;
  let demandCharges = 0;
  let vatCost = 0;

  readings.forEach(r => {
    peakKwh += number(r.dailyPeak);
    offPeakKwh += number(r.dailyOffPeak);
    totalKwh += number(r.dailyTotal);

    const tariff = getTariff(r.date);

    const peakCost = r.dailyPeak * tariff.peakRate;
    const offCost = r.dailyOffPeak * tariff.offPeakRate;

    const energy = peakCost + offCost;

    energyCost += energy;
    extraCharges += tariff.additionalCharges;
    demandCharges += tariff.demandCharges;
    vatCost += (energy + tariff.additionalCharges +
      tariff.demandCharges) * tariff.vatRate / 100;
  });

  return {
    totalKwh,
    peakKwh,
    offPeakKwh,
    energyCost,
    extraCharges,
    demandCharges,
    vatCost,
    finalBill: energyCost + extraCharges + demandCharges + vatCost,
    averageRate: totalKwh > 0 ? energyCost / totalKwh : 0
  };
}


/* ==========================================
   15. DASHBOARD
========================================== */

function renderDashboard() {
  const month = currentMonth();

  const running = monthRecords(data.running, month);
  const fuel = data.fuel.filter(r => monthOf(r.date) === month);

  const totalHours = running.reduce(
    (s, r) => s + number(r.duration), 0
  );

  let totalFuel = 0;

  GENERATORS.forEach(g => {
    totalFuel += getFuelStats(g.id, month).totalFuel -
      getFuelStats(g.id, previousMonth(month)).totalFuel;
  });

  // Display only actual valid consumption.
  totalFuel = Math.max(0, totalFuel);

  const averageFuel =
    totalHours > 0 ? totalFuel / totalHours : 0;

  const bill = calculateElectricityBill(month);

  $("totalHours").textContent = hours(totalHours);
  $("totalFuel").textContent = liters(totalFuel);
  $("averageFuel").textContent = number(averageFuel).toFixed(2) + " L/h";

  $("totalKwh").textContent = bill.totalKwh.toFixed(2) + " kWh";
  $("peakKwh").textContent = bill.peakKwh.toFixed(2) + " kWh";
  $("offPeakKwh").textContent = bill.offPeakKwh.toFixed(2) + " kWh";
  $("electricityBill").textContent = money(bill.finalBill);

  $("dashboardPeriod").textContent = month;

  renderGeneratorCards();
  renderCharts();
}

function previousMonth(month) {
  const [year, m] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, m - 2, 1));

  return date.toISOString().slice(0, 7);
}


/* ==========================================
   16. CHARTS
========================================== */

function renderCharts() {
  if (typeof Chart === "undefined") return;

  const months = [];

  for (let i = 5; i >= 0; i--) {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - i);
    months.push(date.toISOString().slice(0, 7));
  }

  const electricity = months.map(m =>
    calculateElectricityBill(m).totalKwh
  );

  const fuelValues = GENERATORS.map(g => {
    const current = getFuelStats(g.id, currentMonth()).totalFuel;
    const previous = getFuelStats(g.id, previousMonth(currentMonth())).totalFuel;
    return Math.max(0, current - previous);
  });

  if (electricityChart) electricityChart.destroy();
  if (fuelChart) fuelChart.destroy();

  electricityChart = new Chart($("electricityChart"), {
    type: "line",
    data: {
      labels: months,
      datasets: [{
        label: "Electricity Consumption (kWh)",
        data: electricity,
        borderColor: "#1769aa",
        backgroundColor: "rgba(23,105,170,.10)",
        fill: true,
        tension: .3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false
    }
  });

  fuelChart = new Chart($("fuelChart"), {
    type: "bar",
    data: {
      labels: GENERATORS.map(g => g.capacity + " kVA"),
      datasets: [{
        label: "Fuel Consumption (L)",
        data: fuelValues,
        backgroundColor: ["#1769aa", "#15966a", "#d99024"]
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false
    }
  });
}


/* ==========================================
   17. ANALYTICS & REPORTS
========================================== */

function generateReport() {
  const month = $("reportMonth").value || currentMonth();

  const bill = calculateElectricityBill(month);
  const runs = monthRecords(data.running, month);

  const totalHours = runs.reduce(
    (s, r) => s + number(r.duration), 0
  );

  $("reportResults").innerHTML = `
    <div class="stat-card">
      <span>Running Hours</span>
      <h2>${hours(totalHours)}</h2>
    </div>
    <div class="stat-card">
      <span>Electricity</span>
      <h2>${bill.totalKwh.toFixed(2)} kWh</h2>
    </div>
    <div class="stat-card">
      <span>Energy Cost</span>
      <h2>${money(bill.energyCost)}</h2>
    </div>
    <div class="stat-card">
      <span>Estimated Bill</span>
      <h2>${money(bill.finalBill)}</h2>
    </div>
  `;

  $("generatorReport").innerHTML = `
    <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Generator</th>
          <th>Running Hours</th>
          <th>Fuel Consumed</th>
          <th>L/hr</th>
          <th>hr/L</th>
        </tr>
      </thead>
      <tbody>
        ${GENERATORS.map(g => {
          const gRuns = runs.filter(r => r.generator === g.id);
          const runHours = gRuns.reduce(
            (s, r) => s + number(r.duration), 0
          );

          const stats = getFuelStats(g.id, month);

          const previousStats = getFuelStats(g.id, previousMonth(month));

          const fuelConsumed = Math.max(
            0, stats.totalFuel - previousStats.totalFuel
          );

          const lph = runHours > 0 ? fuelConsumed / runHours : 0;
          const hpl = fuelConsumed > 0 ? runHours / fuelConsumed : 0;

          return `
            <tr>
              <td>${g.name} (${g.capacity} kVA)</td>
              <td>${hours(runHours)}</td>
              <td>${liters(fuelConsumed)}</td>
              <td>${lph.toFixed(2)}</td>
              <td>${hpl.toFixed(3)}</td>
            </tr>
          `;
        }).join("")}
      </tbody>
    </table>
    </div>
  `;

  if (reportChart) reportChart.destroy();

  reportChart = new Chart($("reportChart"), {
    type: "bar",
    data: {
      labels: ["Peak", "Off-Peak"],
      datasets: [{
        label: "Electricity Consumption kWh",
        data: [bill.peakKwh, bill.offPeakKwh],
        backgroundColor: ["#1769aa", "#15966a"]
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false
    }
  });

  return { month, bill, runs };
}

$("generateReport").addEventListener("click", generateReport);

$("printReport").addEventListener("click", () => {
  generateReport();
  window.print();
});


/* ==========================================
   18. CSV EXPORT
========================================== */

$("exportCSV").addEventListener("click", () => {
  const report = generateReport();

  const rows = [
    ["Generator", "Capacity kVA", "Running Hours"],
    ...GENERATORS.map(g => {
      const runHours = report.runs
        .filter(r => r.generator === g.id)
        .reduce((s, r) => s + number(r.duration), 0);

      return [g.name, g.capacity, runHours.toFixed(2)];
    }),
    [],
    ["Electricity Consumption"],
    ["Total kWh", report.bill.totalKwh],
    ["Peak kWh", report.bill.peakKwh],
    ["Off-Peak kWh", report.bill.offPeakKwh],
    ["Energy Cost BDT", report.bill.energyCost],
    ["Estimated Bill BDT", report.bill.finalBill]
  ];

  const csv = rows.map(row =>
    row.map(cell =>
      `"${String(cell ?? "").replace(/"/g, '""')}"`
    ).join(",")
  ).join("\n");

  downloadFile(
    "\uFEFF" + csv,
    `utility-report-${report.month}.csv`,
    "text/csv;charset=utf-8;"
  );
});

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();

  URL.revokeObjectURL(url);
}


/* ==========================================
   19. HISTORICAL LOGBOOK
========================================== */

function getAllRecords() {
  return [
    ...data.running.map(r => ({
      ...r,
      type: "running",
      label: "Running Log",
      subject: generatorName(r.generator),
      details: hours(r.duration)
    })),

    ...data.fuel.map(r => ({
      ...r,
      type: "fuel",
      label: "Fuel Refill",
      subject: generatorName(r.generator),
      details: liters(r.quantity)
    })),

    ...data.meter.map(r => ({
      ...r,
      type: "meter",
      label: "PDB Meter",
      subject: "Electricity Meter",
      details: number(r.dailyTotal).toFixed(2) + " kWh"
    }))
  ].sort((a, b) =>
    b.date.localeCompare(a.date)
  );
}

function renderLogbook() {
  const search = $("searchRecords").value.toLowerCase();
  const filter = $("recordFilter").value;

  const records = getAllRecords().filter(r => {
    const matchesFilter =
      filter === "all" || r.type === filter;

    const text = [
      r.date, r.label, r.subject, r.details, r.remarks
    ].join(" ").toLowerCase();

    return matchesFilter && text.includes(search);
  });

  $("logbookBody").innerHTML = records.length
    ? records.map(r => `
      <tr>
        <td>${escapeHTML(r.date)}</td>
        <td>${escapeHTML(r.label)}</td>
        <td>${escapeHTML(r.subject)}</td>
        <td>${escapeHTML(r.details)}</td>
        <td>
          <button class="action-btn delete"
            data-delete="${escapeHTML(r.type)}"
            data-id="${escapeHTML(r.id)}">
            Delete
          </button>
        </td>
      </tr>
    `).join("")
    : `<tr><td colspan="5" class="empty-state">No records found.</td></tr>`;
}

$("searchRecords").addEventListener("input", renderLogbook);
$("recordFilter").addEventListener("change", renderLogbook);

$("logbookBody").addEventListener("click", async event => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;

  const type = button.dataset.delete;
  const id = button.dataset.id;

  if (!confirm("Are you sure you want to delete this record?")) {
    return;
  }

  try {
    await deleteRecord(type, id);
    renderLogbook();
    refreshApplication();
    notify("Record deleted.");
  } catch (error) {
    notify(error.message, true);
  }
});


/* ==========================================
   20. SYSTEM SETTINGS
========================================== */

function loadSettings() {
  const settings = data.settings;

  $("systemName").value = settings.systemName || "";
  $("dieselPrice").value = settings.dieselPrice || 0;
  $("tank50").value = settings.tank50 || 0;
  $("tank300").value = settings.tank300 || 0;
  $("tank400").value = settings.tank400 || 0;
}

$("settingsForm").addEventListener("submit", event => {
  event.preventDefault();

  data.settings = {
    systemName: $("systemName").value,
    dieselPrice: number($("dieselPrice").value),
    tank50: number($("tank50").value),
    tank300: number($("tank300").value),
    tank400: number($("tank400").value)
  };

  saveLocalData();

  if (CLOUD_ENABLED) {
    notify("Settings require a settings record in the cloud database.", true);
  } else {
    notify("Local settings saved.");
  }
});


/* ==========================================
   21. BACKUP AND RESTORE
========================================== */

$("backupBtn").addEventListener("click", () => {
  const backup = {
    application: "Office Utility Management System",
    version: "1.0.0",
    exportedAt: new Date().toISOString(),
    data
  };

  downloadFile(
    JSON.stringify(backup, null, 2),
    "utility-backup.json",
    "application/json"
  );
});

$("restoreFile").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;

  try {
    const backup = JSON.parse(await file.text());

    if (
      !backup.data ||
      !Array.isArray(backup.data.running) ||
      !Array.isArray(backup.data.fuel) ||
      !Array.isArray(backup.data.meter)
    ) {
      throw new Error("Invalid backup file.");
    }

    if (CLOUD_ENABLED) {
      throw new Error(
        "Cloud restore must use an administrator-controlled backend import."
      );
    }

    if (!confirm("Replace current local demo data with this backup?")) {
      return;
    }

    data = {
      ...structuredClone(DEFAULT_DATA),
      ...backup.data,
      settings: {
        ...DEFAULT_DATA.settings,
        ...(backup.data.settings || {})
      }
    };

    saveLocalData();
    refreshApplication();
    notify("Backup restored.");
  } catch (error) {
    notify(error.message, true);
  }

  event.target.value = "";
});

$("resetDemo").addEventListener("click", () => {
  if (CLOUD_ENABLED) {
    return notify("Cloud data cannot be reset from this demo control.", true);
  }

  if (!confirm("Permanently clear all local demo records?")) return;

  data = structuredClone(DEFAULT_DATA);
  saveLocalData();

  refreshApplication();
  notify("Local demo data cleared.");
});


/* ==========================================
   22. APPLICATION REFRESH
========================================== */

function refreshApplication() {
  renderDashboard();
  renderGeneratorCards();
  renderLogbook();
  renderTariffs();
}

function initializeApplication() {
  populateGeneratorSelects();

  $("currentDate").textContent =
    new Intl.DateTimeFormat("en-BD", {
      dateStyle: "full",
      timeZone: "Asia/Dhaka"
    }).format(new Date());

  $("runDate").value = today();
  $("fuelDate").value = today();
  $("meterDate").value = today();
  $("tariffDate").value = today();

  $("reportMonth").value = currentMonth();

  loadSettings();

  if (localStorage.getItem("utility_theme") === "dark") {
    document.body.classList.add("dark");
  }

  refreshApplication();
}


/* ==========================================
   23. APPLICATION START
========================================== */

document.addEventListener("DOMContentLoaded", async () => {
  try {
    await initializeAuth();
  } catch (error) {
    console.error(error);
    notify("Application initialization failed.", true);
  }
});
