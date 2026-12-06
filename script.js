
"use strict";

/* =====================================
   OFFICE UTILITY MANAGEMENT SYSTEM
   Version 2.0
===================================== */

const STORE_KEY = "officeUtilityManagement_v2";

const GENERATORS = [
  "400 kVA Generator",
  "300 kVA Generator",
  "50 kVA Generator"
];

let db = loadDB();
let generatorChart = null;
let electricityChart = null;
let reportCache = null;

function loadDB() {
  try {
    const raw = localStorage.getItem(STORE_KEY);

    if (!raw) {
      return {
        generatorLogs: [],
        fuelRefills: [],
        electricity: []
      };
    }

    const data = JSON.parse(raw);

    return {
      generatorLogs: data.generatorLogs || [],
      fuelRefills: data.fuelRefills || [],
      electricity: data.electricity || []
    };

  } catch (error) {
    return {
      generatorLogs: [],
      fuelRefills: [],
      electricity: []
    };
  }
}

function saveDB() {
  localStorage.setItem(STORE_KEY, JSON.stringify(db));
}

function $(id) {
  return document.getElementById(id);
}

function num(id) {
  return Number($(id).value || 0);
}

function today() {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function fmt(value, digits = 2) {
  return Number(value || 0).toLocaleString("en-BD", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

function money(value) {
  return "৳" + fmt(value);
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function toast(message) {
  const box = $("toast");
  box.textContent = message;
  box.classList.add("show");

  setTimeout(() => {
    box.classList.remove("show");
  }, 2500);
}

function sortByDate(a, b) {
  return a.date.localeCompare(b.date);
}

function dateBetween(date, from, to) {
  return (!from || date >= from) &&
         (!to || date <= to);
}

/* =====================================
   NAVIGATION
===================================== */

function showView(name) {

  document.querySelectorAll(".view").forEach(view => {
    view.classList.toggle(
      "active",
      view.id === "view-" + name
    );
  });

  document.querySelectorAll(".nav-link").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.view === name
    );
  });

  const titles = {
    dashboard: "Dashboard",
    generators: "Generator Logs",
    fuel: "Fuel Management",
    electricity: "PDB Electricity",
    reports: "Reports",
    settings: "Settings & Backup"
  };

  $("pageTitle").textContent = titles[name] || "Dashboard";

  $("sidebar").classList.remove("open");

  if (name === "dashboard") renderDashboard();
  if (name === "generators") renderGeneratorTable();
  if (name === "fuel") renderFuel();
  if (name === "electricity") renderElectricity();
  if (name === "reports") runReport();
}

document.querySelectorAll(".nav-link").forEach(button => {
  button.addEventListener("click", () => {
    showView(button.dataset.view);
  });
});

document.querySelectorAll("[data-goto]").forEach(button => {
  button.addEventListener("click", () => {
    showView(button.dataset.goto);
  });
});

$("mobileMenu").addEventListener("click", () => {
  $("sidebar").classList.toggle("open");
});

$("todayLabel").textContent =
  new Date().toLocaleDateString("en-GB");

/* =====================================
   DEFAULT DATES
===================================== */

$("gDate").value = today();
$("fDate").value = today();
$("eDate").value = today();

/* =====================================
   GENERATOR MANAGEMENT
===================================== */

function calcGeneratorHours() {

  const opening = num("gOpening");
  const closing = num("gClosing");

  const hours = closing - opening;

  $("gHoursPreview").textContent =
    fmt(Math.max(0, hours)) + " h";
}

["gOpening", "gClosing"].forEach(id => {
  $(id).addEventListener("input", calcGeneratorHours);
});

$("generatorForm").addEventListener("submit", event => {

  event.preventDefault();

  const date = $("gDate").value;
  const name = $("gName").value;
  const opening = num("gOpening");
  const closing = num("gClosing");

  if (!date) {
    toast("Please select a date.");
    return;
  }

  if (closing < opening) {
    toast("Closing meter cannot be lower than opening meter.");
    return;
  }

  const item = {
    id: Date.now().toString() + Math.random(),
    date,
    name,
    opening,
    closing,
    hours: closing - opening,
    start: $("gStart").value,
    stop: $("gStop").value,
    remarks: $("gRemarks").value.trim()
  };

  const oldIndex = db.generatorLogs.findIndex(x =>
    x.date === date && x.name === name
  );

  if (oldIndex >= 0) {
    item.id = db.generatorLogs[oldIndex].id;
    db.generatorLogs[oldIndex] = item;
  } else {
    db.generatorLogs.push(item);
  }

  saveDB();

  event.target.reset();
  $("gDate").value = today();

  calcGeneratorHours();
  renderGeneratorTable();
  renderDashboard();

  toast(oldIndex >= 0 ? "Generator log updated." : "Generator log saved.");
});

function renderGeneratorTable() {

  const rows = [...db.generatorLogs]
    .sort((a, b) => b.date.localeCompare(a.date));

  $("generatorTable").innerHTML = rows.length
    ? rows.map(x => `
      <tr>
        <td>${escapeHTML(x.date)}</td>
        <td>${escapeHTML(x.name)}</td>
        <td>${fmt(x.opening)}</td>
        <td>${fmt(x.closing)}</td>
        <td><strong>${fmt(x.hours)} h</strong></td>
        <td>${escapeHTML(x.remarks || "—")}</td>
        <td>
          <button class="table-action"
            data-del="generatorLogs"
            data-id="${escapeHTML(x.id)}">
            Delete
          </button>
        </td>
      </tr>
    `).join("")
    : `<tr><td colspan="7" class="empty">
        No generator logs recorded yet.
      </td></tr>`;
}

/* =====================================
   FUEL MANAGEMENT
===================================== */

function updateFuelPreview() {

  const cost = num("fQty") * num("fRate");

  $("fuelCostPreview").textContent = money(cost);
}

["fQty", "fRate"].forEach(id => {
  $(id).addEventListener("input", updateFuelPreview);
});

$("fuelForm").addEventListener("submit", event => {

  event.preventDefault();

  const item = {
    id: Date.now().toString() + Math.random(),
    date: $("fDate").value,
    name: $("fName").value,
    qty: num("fQty"),
    level: num("fLevel"),
    rate: num("fRate"),
    ref: $("fRef").value.trim()
  };

  if (!item.date || item.qty <= 0 ||
      item.level < 0 || item.rate < 0) {
    toast("Please enter valid fuel information.");
    return;
  }

  db.fuelRefills.push(item);

  saveDB();

  event.target.reset();
  $("fDate").value = today();

  updateFuelPreview();
  renderFuel();
  renderDashboard();

  toast("Fuel refill saved.");
});

/*
Fuel calculation:

Fuel Used =
Previous Refill Tank Level
+ Current Refill Quantity
- Current Refill Tank Level

Fuel Ratio =
Fuel Used / Running Hours
*/

function getFuelIntervals() {

  const results = [];

  GENERATORS.forEach(name => {

    const list = db.fuelRefills
      .filter(x => x.name === name)
      .sort(sortByDate);

    for (let i = 1; i < list.length; i++) {

      const previous = list[i - 1];
      const current = list[i];

      const used =
        previous.level +
        current.qty -
        current.level;

      const hours = db.generatorLogs
        .filter(x =>
          x.name === name &&
          x.date > previous.date &&
          x.date <= current.date
        )
        .reduce((sum, x) => sum + x.hours, 0);

      results.push({
        id: current.id,
        name,
        from: previous.date,
        to: current.date,
        used,
        hours,
        rate: hours > 0 ? used / hours : null,
        valid: used >= 0
      });
    }
  });

  return results.sort((a, b) =>
    b.to.localeCompare(a.to)
  );
}

function renderFuel() {

  const refs = [...db.fuelRefills]
    .sort((a, b) => b.date.localeCompare(a.date));

  $("fuelTable").innerHTML = refs.length
    ? refs.map(x => `
      <tr>
        <td>${escapeHTML(x.date)}</td>
        <td>${escapeHTML(x.name)}</td>
        <td>${fmt(x.qty)}</td>
        <td>${fmt(x.level)}</td>
        <td>${money(x.rate)}</td>
        <td>${money(x.qty * x.rate)}</td>
        <td>
          <button class="table-action"
            data-del="fuelRefills"
            data-id="${escapeHTML(x.id)}">
            Delete
          </button>
        </td>
      </tr>
    `).join("")
    : `<tr><td colspan="7" class="empty">
        No refill records yet.
      </td></tr>`;

  const intervals = getFuelIntervals();

  $("fuelIntervalsTable").innerHTML = intervals.length
    ? intervals.map(x => `
      <tr>
        <td>${escapeHTML(x.name)}</td>
        <td>${escapeHTML(x.from)}</td>
        <td>${escapeHTML(x.to)}</td>
        <td>${x.valid ? fmt(x.used) + " L" : "Check tank data"}</td>
        <td>${fmt(x.hours)} h</td>
        <td>
          ${
            x.valid && x.rate !== null
              ? fmt(x.rate) + " L/h"
              : x.valid
                ? "No running hours"
                : "Invalid balance"
          }
        </td>
        <td>
          <button class="table-action"
            data-del="fuelRefills"
            data-id="${escapeHTML(x.id)}">
            Delete
          </button>
        </td>
      </tr>
    `).join("")
    : `<tr><td colspan="7" class="empty">
        Add two refill records for a generator to calculate fuel ratio.
      </td></tr>`;

  const total = refs.reduce((s, x) => s + x.qty, 0);
  const cost = refs.reduce((s, x) => s + x.qty * x.rate, 0);

  const valid = intervals.filter(x =>
    x.valid && x.rate !== null
  );

  const totalHours = valid.reduce((s, x) => s + x.hours, 0);
  const totalUsed = valid.reduce((s, x) => s + x.used, 0);

  $("fuelRateStat").textContent =
    totalHours > 0
      ? fmt(totalUsed / totalHours) + " L/h"
      : "—";

  $("fuelTotalStat").textContent = fmt(total, 1) + " L";
  $("fuelCostStat").textContent = money(cost);
}

/* =====================================
   PDB ELECTRICITY MANAGEMENT
===================================== */

function calcElectricPreview() {

  const multiplier = num("eMultiplier");

  const peak =
    (num("ePeakClose") - num("ePeakOpen")) * multiplier;

  const off =
    (num("eOffClose") - num("eOffOpen")) * multiplier;

  $("peakUnitsPreview").textContent =
    fmt(Math.max(0, peak));

  $("offUnitsPreview").textContent =
    fmt(Math.max(0, off));

  $("totalUnitsPreview").textContent =
    fmt(Math.max(0, peak) + Math.max(0, off)) + " kWh";

  const bill =
    Math.max(0, peak) * num("ePeakRate") +
    Math.max(0, off) * num("eOffRate");

  $("billPreview").textContent = money(bill);

  return {
    peak,
    off,
    valid: peak >= 0 && off >= 0
  };
}

[
  "eMultiplier",
  "ePeakOpen",
  "ePeakClose",
  "ePeakRate",
  "eOffOpen",
  "eOffClose",
  "eOffRate"
].forEach(id => {
  $(id).addEventListener("input", calcElectricPreview);
});

function bill(item) {
  return item.peak * item.peakRate +
         item.off * item.offRate;
}

$("electricityForm").addEventListener("submit", event => {

  event.preventDefault();

  const calculation = calcElectricPreview();

  if (!calculation.valid) {
    toast("Closing reading cannot be lower than opening reading.");
    return;
  }

  const item = {
    id: Date.now().toString() + Math.random(),
    date: $("eDate").value,
    multiplier: num("eMultiplier"),

    peakOpen: num("ePeakOpen"),
    peakClose: num("ePeakClose"),
    peakRate: num("ePeakRate"),

    offOpen: num("eOffOpen"),
    offClose: num("eOffClose"),
    offRate: num("eOffRate"),

    peak: calculation.peak,
    off: calculation.off,

    demand: num("eDemand"),
    pf: num("ePF"),

    remarks: $("eRemarks").value.trim()
  };

  const oldIndex = db.electricity.findIndex(x =>
    x.date === item.date
  );

  if (oldIndex >= 0) {
    item.id = db.electricity[oldIndex].id;
    db.electricity[oldIndex] = item;
  } else {
    db.electricity.push(item);
  }

  saveDB();

  event.target.reset();

  $("eDate").value = today();
  $("eMultiplier").value = "1";

  calcElectricPreview();
  renderElectricity();
  renderDashboard();

  toast(oldIndex >= 0 ? "PDB reading updated." : "PDB reading saved.");
});

function renderElectricity() {

  const rows = [...db.electricity]
    .sort((a, b) => b.date.localeCompare(a.date));

  $("electricityTable").innerHTML = rows.length
    ? rows.map(x => `
      <tr>
        <td>${escapeHTML(x.date)}</td>
        <td>${fmt(x.peak)}</td>
        <td>${fmt(x.off)}</td>
        <td><strong>${fmt(x.peak + x.off)}</strong></td>
        <td>${money(x.peakRate)}</td>
        <td>${money(x.offRate)}</td>
        <td>${money(bill(x))}</td>
        <td>
          <button class="table-action"
            data-del="electricity"
            data-id="${escapeHTML(x.id)}">
            Delete
          </button>
        </td>
      </tr>
    `).join("")
    : `<tr><td colspan="8" class="empty">
        No electricity records yet.
      </td></tr>`;

  const month = today().slice(0, 7);

  const monthly = rows.filter(x =>
    x.date.startsWith(month)
  );

  const units = monthly.reduce(
    (s, x) => s + x.peak + x.off, 0
  );

  const amount = monthly.reduce(
    (s, x) => s + bill(x), 0
  );

  $("monthUnitsStat").textContent =
    fmt(units) + " kWh";

  $("monthBillStat").textContent =
    money(amount);

  $("latestUnitsStat").textContent =
    rows.length
      ? fmt(rows[0].peak + rows[0].off) + " kWh"
      : "0.00 kWh";
}

/* =====================================
   DELETE RECORDS
===================================== */

document.addEventListener("click", event => {

  const button = event.target.closest("[data-del]");

  if (!button) return;

  const key = button.dataset.del;
  const id = button.dataset.id;

  if (!["generatorLogs", "fuelRefills", "electricity"].includes(key)) {
    return;
  }

  if (!confirm("Are you sure you want to delete this record?")) {
    return;
  }

  db[key] = db[key].filter(x => x.id !== id);

  saveDB();
  renderAll();

  toast("Record deleted.");
});

/* =====================================
   DASHBOARD
===================================== */

function renderDashboard() {

  const date = today();

  const logs = db.generatorLogs.filter(x =>
    x.date === date
  );

  const fuel = db.fuelRefills.filter(x =>
    x.date === date
  );

  const electricity = db.electricity.find(x =>
    x.date === date
  );

  const hours = logs.reduce(
    (s, x) => s + x.hours, 0
  );

  const liters = fuel.reduce(
    (s, x) => s + x.qty, 0
  );

  $("statHours").textContent =
    fmt(hours) + " h";

  $("statFuel").textContent =
    fmt(liters, 1) + " L";

  $("statUnits").textContent =
    electricity
      ? fmt(electricity.peak + electricity.off) + " kWh"
      : "0 kWh";

  $("statBill").textContent =
    electricity ? money(bill(electricity)) : money(0);

  const recent = [];

  db.generatorLogs.forEach(x => {
    recent.push({
      date:x.date,
      module:"Generator",
      desc:x.name,
      detail:fmt(x.hours) + " running hours"
    });
  });

  db.fuelRefills.forEach(x => {
    recent.push({
      date:x.date,
      module:"Fuel",
      desc:x.name,
      detail:fmt(x.qty) + " L refill"
    });
  });

  db.electricity.forEach(x => {
    recent.push({
      date:x.date,
      module:"PDB",
      desc:"Electricity Meter",
      detail:fmt(x.peak + x.off) + " kWh"
    });
  });

  recent.sort((a,b) => b.date.localeCompare(a.date));

  $("recentTable").innerHTML = recent.length
    ? recent.slice(0,8).map(x => `
      <tr>
        <td>${escapeHTML(x.date)}</td>
        <td>${escapeHTML(x.module)}</td>
        <td>${escapeHTML(x.desc)}</td>
        <td>${escapeHTML(x.detail)}</td>
      </tr>
    `).join("")
    : `<tr><td colspan="4" class="empty">
        No activity yet.
      </td></tr>`;

  drawCharts();
}

function drawCharts() {

  if (typeof Chart === "undefined") return;

  const labels = GENERATORS.map(x =>
    x.replace(" Generator", "")
  );

  const hours = GENERATORS.map(name =>
    db.generatorLogs
      .filter(x => x.name === name && x.date === today())
      .reduce((s, x) => s + x.hours, 0)
  );

  if (generatorChart) generatorChart.destroy();

  generatorChart = new Chart($("generatorChart"), {
    type:"bar",

    data:{
      labels,

      datasets:[{
        label:"Running Hours",
        data:hours,
        backgroundColor:["#6c9cff","#56d5d0","#4bd1a0"],
        borderRadius:7
      }]
    },

    options:{
      responsive:true,
      maintainAspectRatio:false,

      plugins:{
        legend:{display:false}
      },

      scales:{
        x:{
          ticks:{color:"#91a2b8"},
          grid:{display:false}
        },

        y:{
          beginAtZero:true,
          ticks:{color:"#91a2b8"},
          grid:{color:"#26364d"}
        }
      }
    }
  });

  const month = today().slice(0,7);

  const rows = db.electricity.filter(x =>
    x.date.startsWith(month)
  );

  const peak = rows.reduce((s,x) => s+x.peak,0);
  const off = rows.reduce((s,x) => s+x.off,0);

  if (electricityChart) electricityChart.destroy();

  electricityChart = new Chart($("electricityChart"), {
    type:"doughnut",

    data:{
      labels:["Peak","Off-Peak"],

      datasets:[{
        data:[peak,off],
        backgroundColor:["#6c9cff","#56d5d0"],
        borderWidth:0
      }]
    },

    options:{
      responsive:true,
      maintainAspectRatio:false,
      cutout:"68%",

      plugins:{
        legend:{
          position:"bottom",
          labels:{
            color:"#b9c7d8",
            padding:18
          }
        }
      }
    }
  });
}

/* =====================================
   REPORTS
===================================== */

function runReport() {

  const from = $("reportFrom").value;
  const to = $("reportTo").value;
  const generator = $("reportGenerator").value;

  const logs = db.generatorLogs.filter(x =>
    dateBetween(x.date,from,to) &&
    (generator === "all" || x.name === generator)
  );

  const fuel = db.fuelRefills.filter(x =>
    dateBetween(x.date,from,to) &&
    (generator === "all" || x.name === generator)
  );

  const electricity = db.electricity.filter(x =>
    dateBetween(x.date,from,to)
  );

  const hours = logs.reduce((s,x) => s+x.hours,0);
  const liters = fuel.reduce((s,x) => s+x.qty,0);

  const units = electricity.reduce(
    (s,x) => s+x.peak+x.off,0
  );

  const amount = electricity.reduce(
    (s,x) => s+bill(x),0
  );

  const peak = electricity.reduce(
    (s,x) => s+x.peak,0
  );

  const off = electricity.reduce(
    (s,x) => s+x.off,0
  );

  $("reportHours").textContent = fmt(hours)+" h";
  $("reportFuel").textContent = fmt(liters)+" L";
  $("reportUnits").textContent = fmt(units)+" kWh";
  $("reportBill").textContent = money(amount);

  const reportRows = [
    ["Generator Logs",logs.length],
    ["Generator Running Hours",fmt(hours)+" h"],
    ["Diesel Refill Quantity",fmt(liters)+" L"],
    ["Diesel Refill Cost",money(fuel.reduce((s,x)=>s+x.qty*x.rate,0))],
    ["PDB Peak Consumption",fmt(peak)+" kWh"],
    ["PDB Off-Peak Consumption",fmt(off)+" kWh"],
    ["Total PDB Consumption",fmt(units)+" kWh"],
    ["Estimated PDB Bill",money(amount)]
  ];

  $("reportTable").innerHTML = reportRows.map(row => `
    <tr>
      <td>${escapeHTML(row[0])}</td>
      <td><strong>${escapeHTML(row[1])}</strong></td>
    </tr>
  `).join("");

  reportCache = {
    from,to,generator,
    logs,fuel,electricity,
    hours,liters,units,amount,peak,off
  };
}

$("runReport").addEventListener("click",runReport);

/* =====================================
   CSV EXPORT
===================================== */

function csvDownload(filename,rows) {

  const csv = rows.map(row =>
    row.map(value =>
      '"' + String(value ?? "").replace(/"/g,'""') + '"'
    ).join(",")
  )
