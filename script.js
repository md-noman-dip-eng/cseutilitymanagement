
/* ==========================================
   OFFICE UTILITY MANAGEMENT SYSTEM
   JavaScript Application
========================================== */

// 1. SUPABASE CONFIGURATION
const SUPABASE_URL = "YOUR_SUPABASE_PROJECT_URL";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);

// 2. GLOBAL DATA
let electricityData = [];
let generatorData = [];
let refillData = [];
let benchmarkData = [];
let energyChart = null;

const generators = {
  GEN400: { name: "400 kVA", capacity: 400 },
  GEN300: { name: "300 kVA", capacity: 300 },
  GEN050: { name: "50 kVA", capacity: 50 }
};

const $ = id => document.getElementById(id);

const number = id => Number($(id).value || 0);

const money = value =>
  "৳" + Number(value || 0).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

const fmt = value =>
  Number(value || 0).toLocaleString("en-BD", {
    maximumFractionDigits: 2
  });

const today = () => {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000)
    .toISOString().slice(0, 10);
};

// 3. USER INTERFACE
function toast(message, error = false) {
  const el = $("toast");
  el.textContent = message;
  el.className = error ? "toast error" : "toast";
  el.style.display = "block";

  setTimeout(() => {
    el.style.display = "none";
  }, 3500);
}

function setButtonLoading(form, loading) {
  const btn = form.querySelector('button[type="submit"]');
  if (btn) {
    btn.disabled = loading;
    btn.dataset.oldText ??= btn.textContent;
    btn.textContent = loading ? "Saving..." : btn.dataset.oldText;
  }
}

function handleError(error) {
  console.error(error);
  toast(error.message || "Something went wrong.", true);
}

function showApp() {
  $("loginScreen").classList.add("hidden");
  $("app").classList.remove("hidden");
  $("todayDate").textContent = today();
}

function showLogin() {
  $("app").classList.add("hidden");
  $("loginScreen").classList.remove("hidden");
}

// 4. AUTHENTICATION
$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();

  const email = $("email").value.trim();
  const password = $("password").value;

  $("loginMessage").textContent = "Signing in...";

  const { error } = await db.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    $("loginMessage").textContent = error.message;
    return;
  }

  $("loginMessage").textContent = "";
  await initializeApp();
});

$("logoutBtn").addEventListener("click", async () => {
  const { error } = await db.auth.signOut();
  if (error) return handleError(error);
  showLogin();
});

async function checkSession() {
  const { data, error } = await db.auth.getSession();
  if (error) return handleError(error);

  if (data.session) {
    await initializeApp();
  } else {
    showLogin();
  }
}

db.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") showLogin();
});

// 5. PAGE NAVIGATION
document.querySelectorAll(".nav").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".nav").forEach(b =>
      b.classList.remove("active")
    );

    button.classList.add("active");

    document.querySelectorAll(".page").forEach(p =>
      p.classList.add("hidden")
    );

    const page = button.dataset.page;
    $(page).classList.remove("hidden");

    $("pageTitle").textContent =
      button.textContent.replace(/^[^\w]*/, "").trim();

    if (page === "reports") loadData();
  });
});

// 6. LOAD ALL DATABASE DATA
async function loadData() {
  try {
    const results = await Promise.all([
      db.from("electricity_logs").select("*").order("log_date", { ascending: false }),
      db.from("generator_logs").select("*").order("log_date", { ascending: false }),
      db.from("fuel_refills").select("*").order("refill_date", { ascending: false }),
      db.from("fuel_benchmarks").select("*")
    ]);

    results.forEach(result => {
      if (result.error) throw result.error;
    });

    electricityData = results[0].data || [];
    generatorData = results[1].data || [];
    refillData = results[2].data || [];
    benchmarkData = results[3].data || [];

    renderAll();
  } catch (error) {
    handleError(error);
  }
}

async function initializeApp() {
  showApp();

  $("elecDate").value = today();
  $("genDate").value = today();
  $("refillDate").value = today();

  await loadSettings();
  await loadData();
}

// 7. ELECTRICITY CALCULATOR
function calculateElectricity() {
  const peak = number("peakClose") - number("peakOpen");
  const off = number("offClose") - number("offOpen");

  const peakCost = peak * number("peakRate");
  const offCost = off * number("offRate");

  $("peakUnits").textContent = fmt(peak);
  $("offUnits").textContent = fmt(off);
  $("totalUnits").textContent = fmt(peak + off);
  $("totalCost").textContent = money(peakCost + offCost);

  return { peak, off, peakCost, offCost };
}

[
  "peakOpen", "peakClose", "offOpen",
  "offClose", "peakRate", "offRate"
].forEach(id => {
  $(id).addEventListener("input", calculateElectricity);
});

// Load latest saved tariffs
async function loadSettings() {
  const { data, error } = await db
    .from("system_settings")
    .select("*")
    .eq("setting_key", "tariffs")
    .maybeSingle();

  if (error) throw error;

  if (data) {
    $("peakRate").value = data.setting_value.peak_rate || 0;
    $("offRate").value = data.setting_value.offpeak_rate || 0;
    $("settingPeak").value = data.setting_value.peak_rate || 0;
    $("settingOff").value = data.setting_value.offpeak_rate || 0;
  }
}

$("electricityForm").addEventListener("submit", async e => {
  e.preventDefault();

  const form = e.currentTarget;
  setButtonLoading(form, true);

  try {
    const values = calculateElectricity();

    const peakOpen = number("peakOpen");
    const peakClose = number("peakClose");
    const offOpen = number("offOpen");
    const offClose = number("offClose");

    if (values.peak < 0 || values.off < 0) {
      throw new Error("Closing reading cannot be less than opening reading.");
    }

    const payload = {
      log_date: $("elecDate").value,
      peak_open: peakOpen,
      peak_close: peakClose,
      offpeak_open: offOpen,
      offpeak_close: offClose,
      peak_rate: number("peakRate"),
      offpeak_rate: number("offRate"),
      remarks: $("elecRemarks").value
    };

    const { error } = await db
      .from("electricity_logs")
      .upsert(payload, { onConflict: "log_date" });

    if (error) throw error;

    toast("Electricity reading saved.");
    form.reset();
    $("elecDate").value = today();
    calculateElectricity();
    await loadData();
  } catch (error) {
    handleError(error);
  } finally {
    setButtonLoading(form, false);
  }
});

// 8. GENERATOR CALCULATOR
function calculateGenerator() {
  const hours = number("closingHour") - number("openingHour");

  const fuel =
    number("openingFuel") +
    number("refillFuel") -
    number("closingFuel");

  const kwh =
    number("closingKwh") - number("openingKwh");

  const lph = hours > 0 ? fuel / hours : 0;
  const lpkwh = kwh > 0 ? fuel / kwh : null;

  $("runningHours").textContent = fmt(hours) + " H";
  $("fuelConsumed").textContent = fmt(fuel) + " L";
  $("fuelPerHour").textContent = fmt(lph) + " L/H";
  $("fuelPerKwh").textContent =
    lpkwh === null ? "N/A" : fmt(lpkwh) + " L/kWh";

  return { hours, fuel, kwh, lph, lpkwh };
}

[
  "openingHour", "closingHour",
  "openingFuel", "refillFuel", "closingFuel",
  "openingKwh", "closingKwh"
].forEach(id => {
  $(id).addEventListener("input", calculateGenerator);
});

$("generatorForm").addEventListener("submit", async e => {
  e.preventDefault();

  const form = e.currentTarget;
  setButtonLoading(form, true);

  try {
    const c = calculateGenerator();

    if (c.hours < 0 || c.fuel < 0) {
      throw new Error("Invalid hour meter or fuel readings.");
    }

    const openKwh = $("openingKwh").value;
    const closeKwh = $("closingKwh").value;

    if ((openKwh === "") !== (closeKwh === "")) {
      throw new Error("Enter both kWh readings or leave both blank.");
    }

    if (openKwh !== "" && c.kwh < 0) {
      throw new Error("Closing kWh cannot be less than opening kWh.");
    }

    if (c.hours === 0 && c.fuel > 0) {
      throw new Error("Running hours are zero but fuel consumption is positive.");
    }

    const payload = {
      generator_id: $("generatorId").value,
      log_date: $("genDate").value,
      opening_hour: number("openingHour"),
      closing_hour: number("closingHour"),
      start_time: $("startTime").value || null,
      stop_time: $("stopTime").value || null,
      opening_fuel: number("openingFuel"),
      refill_liters: number("refillFuel"),
      closing_fuel: number("closingFuel"),
      opening_kwh: openKwh === "" ? null : Number(openKwh),
      closing_kwh: closeKwh === "" ? null : Number(closeKwh),
      load_percent: $("loadPercent").value === ""
        ? null : number("loadPercent"),
      remarks: $("genRemarks").value
    };

    const { error } = await db
      .from("generator_logs")
      .upsert(payload, {
        onConflict: "generator_id,log_date"
      });

    if (error) throw error;

    toast("Generator log saved.");
    form.reset();
    $("genDate").value = today();
    calculateGenerator();
    await loadData();
  } catch (error) {
    handleError(error);
  } finally {
    setButtonLoading(form, false);
  }
});

// 9. FUEL REFILL REGISTER
$("fuelForm").addEventListener("submit", async e => {
  e.preventDefault();

  const form = e.currentTarget;
  setButtonLoading(form, true);

  try {
    const payload = {
      generator_id: $("fuelGenerator").value,
      refill_date: $("refillDate").value,
      quantity_liters: number("refillQuantity"),
      price_per_liter: number("fuelPrice"),
      supplier: $("supplier").value,
      invoice_number: $("invoice").value
    };

    if (payload.quantity_liters <= 0) {
      throw new Error("Enter a valid refill quantity.");
    }

    const { error } = await db
      .from("fuel_refills")
      .insert(payload);

    if (error) throw error;

    toast("Fuel refill recorded.");
    form.reset();
    $("refillDate").value = today();
    await loadData();
  } catch (error) {
    handleError(error);
  } finally {
    setButtonLoading(form, false);
  }
});

// 10. SETTINGS
$("settingsForm").addEventListener("submit", async e => {
  e.preventDefault();

  try {
    const { error } = await db
      .from("system_settings")
      .upsert({
        setting_key: "tariffs",
        setting_value: {
          peak_rate: number("settingPeak"),
          offpeak_rate: number("settingOff")
        },
        updated_at: new Date().toISOString()
      });

    if (error) throw error;

    $("peakRate").value = number("settingPeak");
    $("offRate").value = number("settingOff");

    calculateElectricity();
    toast("Tariff settings saved.");
  } catch (error) {
    handleError(error);
  }
});

// 11. BENCHMARK SETTINGS
$("benchmarkForm").addEventListener("submit", async e => {
  e.preventDefault();

  try {
    const payload = {
      generator_id: $("benchmarkGenerator").value,
      load_percent: number("benchmarkLoad"),
      benchmark_lph: number("benchmarkLph"),
      source_reference: $("benchmarkSource").value,
      updated_at: new Date().toISOString()
    };

    const { error } = await db
      .from("fuel_benchmarks")
      .upsert(payload, {
        onConflict: "generator_id,load_percent"
      });

    if (error) throw error;

    toast("Fuel benchmark saved.");
    e.currentTarget.reset();
    await loadData();
  } catch (error) {
    handleError(error);
  }
});

// 12. DASHBOARD RENDERING
function renderAll() {
  renderElectricity();
  renderGenerators();
  renderFuel();
  renderDashboard();
  renderChart();
}

function renderDashboard() {
  const todayElec = electricityData.find(
    x => x.log_date === today()
  );

  $("dashUnits").textContent =
    fmt(todayElec?.total_units || 0) + " kWh";

  $("dashBill").textContent =
    money(todayElec?.total_cost || 0);

  const dailyFuel = generatorData
    .filter(x => x.log_date === today())
    .reduce((sum, x) => sum + Number(x.fuel_consumed || 0), 0);

  $("dashFuel").textContent = fmt(dailyFuel) + " L";

  const names = {
    GEN400: "400 kVA",
    GEN300: "300 kVA",
    GEN050: "50 kVA"
  };

  $("generatorCards").innerHTML =
    Object.entries(names).map(([id, name]) => {
      const last = generatorData.find(
        x => x.generator_id === id
      );

      const status = id === "GEN050" ? "Offline" : "Active";

      return `
        <div class="generator-card">
          <h3>${name} Generator</h3>
          <p>Last Running Hours: ${fmt(last?.running_hours)} H</p>
          <p>Last Fuel Consumption: ${fmt(last?.fuel_consumed)} L</p>
          <p>Last Fuel Ratio: ${
            last && Number(last.running_hours) > 0
              ? fmt(last.fuel_consumed / last.running_hours) + " L/H"
              : "N/A"
          }</p>
          <span class="status ${status === "Offline" ? "offline" : ""}">
            ${status}
          </span>
        </div>
      `;
    }).join("");
}

// 13. ELECTRICITY TABLE
function renderElectricity() {
  $("electricityTable").innerHTML =
    electricityData.map(x => `
      <tr>
        <td>${x.log_date}</td>
        <td>${fmt(x.peak_units)}</td>
        <td>${fmt(x.offpeak_units)}</td>
        <td>${fmt(x.total_units)}</td>
        <td>${money(x.total_cost)}</td>
      </tr>
    `).join("");
}

// 14. GENERATOR TABLE
function renderGenerators() {
  $("generatorTable").innerHTML =
    generatorData.map(x => {
      const kwh = x.generated_kwh;
      const ratio = kwh > 0
        ? Number(x.fuel_consumed) / Number(kwh)
        : null;

      return `
        <tr>
          <td>${x.log_date}</td>
          <td>${generators[x.generator_id]?.name || x.generator_id}</td>
          <td>${fmt(x.running_hours)}</td>
          <td>${fmt(x.fuel_consumed)}</td>
          <td>${Number(x.running_hours) > 0
            ? fmt(x.fuel_consumed / x.running_hours)
            : "N/A"}</td>
          <td>${kwh === null ? "N/A" : fmt(kwh)}</td>
          <td>${ratio === null ? "N/A" : fmt(ratio)}</td>
        </tr>
      `;
    }).join("");
}

// 15. FUEL INVENTORY
function renderFuel() {
  $("fuelInventory").innerHTML =
    Object.entries(generators).map(([id, g]) => {
      const logs = generatorData
        .filter(x => x.generator_id === id)
        .sort((a,b) => b.log_date.localeCompare(a.log_date));

      const stock = logs.length
        ? Number(logs[0].closing_fuel)
        : 0;

      const refill = refillData
        .filter(x => x.generator_id === id)
        .reduce((sum,x) => sum + Number(x.quantity_liters),0);

      return `
        <div class="stat-card">
          <span>${g.name} Fuel Tank</span>
          <h2>${fmt(stock)} L</h2>
          <small>Total recorded refill: ${fmt(refill)} L</small>
        </div>
      `;
    }).join("");

  $("fuelTable").innerHTML =
    refillData.map(x => `
      <tr>
        <td>${x.refill_date}</td>
        <td>${generators[x.generator_id]?.name || x.generator_id}</td>
        <td>${fmt(x.quantity_liters)} L</td>
        <td>${money(x.price_per_liter)}</td>
        <td>${money(x.total_cost)}</td>
      </tr>
    `).join("");
}

// 16. ENERGY CHART
function renderChart() {
  const canvas = $("energyChart");
  if (!canvas || typeof Chart === "undefined") return;

  const rows = [...electricityData]
    .sort((a,b) => a.log_date.localeCompare(b.log_date))
    .slice(-30);

  if (energyChart) energyChart.destroy();

  energyChart = new Chart(canvas, {
    type: "line",
    data: {
      labels: rows.map(x => x.log_date),
      datasets: [
        {
          label: "Peak kWh",
          data: rows.map(x => x.peak_units),
          borderColor: "#36c99a",
          tension: 0.3
        },
        {
          label: "Off-Peak kWh",
          data: rows.map(x => x.offpeak_units),
          borderColor: "#4d9df5",
          tension: 0.3
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        legend: { labels: { color: "#edf3fa" } }
      },
      scales: {
        x: { ticks: { color: "#9aabc0" } },
        y: { ticks: { color: "#9aabc0" } }
      }
    }
  });
}

// 17. DATE FILTERED REPORTS
function getReportRows() {
  const from = $("reportFrom").value || "0001-01-01";
  const to = $("reportTo").value || "9999-12-31";

  return {
    electricity: electricityData.filter(
      x => x.log_date >= from && x.log_date <= to
    ),
    generators: generatorData.filter(
      x => x.log_date >= from && x.log_date <= to
    ),
    refills: refillData.filter(
      x => x.refill_date >= from && x.refill_date <= to
    )
  };
}

$("generateReport").addEventListener("click", () => {
  const data = getReportRows();

  const units = data.electricity.reduce(
    (s,x) => s + Number(x.total_units), 0
  );

  const bill = data.electricity.reduce(
    (s,x) => s + Number(x.total_cost), 0
  );

  const fuel = data.generators.reduce(
    (s,x) => s + Number(x.fuel_consumed), 0
  );

  const hours = data.generators.reduce(
    (s,x) => s + Number(x.running_hours), 0
  );

  const refillCost = data.refills.reduce(
    (s,x) => s + Number(x.total_cost), 0
  );

  $("reportSummary").innerHTML = `
    <div><span>Total Electricity</span><strong>${fmt(units)} kWh</strong></div>
    <div><span>Electricity Bill</span><strong>${money(bill)}</strong></div>
    <div><span>Total Diesel Used</span><strong>${fmt(fuel)} L</strong></div>
    <div><span>Generator Hours</span><strong>${fmt(hours)} H</strong></div>
    <div><span>Diesel Purchase Cost</span><strong>${money(refillCost)}</strong></div>
  `;
});

// 18. CSV EXPORT
$("exportCSV").addEventListener("click", () => {
  const data = getReportRows();

  const rows = [
    ["Type","Date","Generator","Peak Units","Offpeak Units",
     "Total Units","Running Hours","Fuel Consumed","Cost"]
  ];

  data.electricity.forEach(x => {
    rows.push([
      "Electricity",x.log_date,"",
      x.peak_units,x.offpeak_units,x.total_units,
      "","",x.total_cost
    ]);
  });

  data.generators.forEach(x => {
    rows.push([
      "Generator",x.log_date,
      generators[x.generator_id]?.name || x.generator_id,
      "","","",x.running_hours,x.fuel_consumed,""
    ]);
  });

  data.refills.forEach(x => {
    rows.push([
      "Fuel Refill",x.refill_date,
      generators[x.generator_id]?.name || x.generator_id,
      "","","","","",x.total_cost
    ]);
  });

  const csv = "\uFEFF" + rows.map(row =>
    row.map(value =>
      `"${String(value ?? "").replace(/"/g,'""')}"`
    ).join(",")
  ).join("\r\n");

  const blob = new Blob([csv], {
    type: "text/csv;charset=utf-8;"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "Office-Utility-Report-" + today() + ".csv";
  link.click();

  URL.revokeObjectURL(url);
});

// 19. START APPLICATION
checkSession();
