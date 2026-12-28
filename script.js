const SUPABASE_URL = "এখানে তোমার Project URL";

const SUPABASE_KEY = "এখানে তোমার Public Key";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);/* ====================================
   SUMS - UTILITY MANAGEMENT SYSTEM
==================================== */

// এখানে আপনার Supabase তথ্য বসান

const SUPABASE_URL =
    "https://YOUR_PROJECT.supabase.co";

const SUPABASE_PUBLIC_KEY =
    "YOUR_PUBLIC_KEY";

let db;
let currentRole;
let currentPage = "dashboard";
let charts = [];

const $ = selector =>
    document.querySelector(selector);

const fields = {

    generators: [
        ["name","text"],
        ["capacity_kva","number"],
        ["rated_pf","number"],
        ["tank_capacity","number"],
        ["meter_available","checkbox"],
        ["service_hours","number"]
    ],

    generator_logs: [
        ["date","date"],
        ["generator_id","generators"],
        ["hour_previous","number"],
        ["hour_present","number"],
        ["kwh_previous","number"],
        ["kwh_present","number"],
        ["multiplier","number"],
        ["fuel_open","number"],
        ["fuel_received","number"],
        ["fuel_close","number"],
        ["operator","text"],
        ["remarks","text"]
    ],

    sessions: [
        ["log_id","generator_logs"],
        ["start","datetime-local"],
        ["stop","datetime-local"],
        ["reason","text"]
    ],

    tanks: [
        ["name","text"],
        ["capacity","number"],
        ["minimum","number"]
    ],

    fuel_transactions: [
        ["date","date"],
        ["tank_id","tanks"],
        ["type","transaction"],
        ["litres","number"],
        ["unit_price","number"],
        ["supplier","text"],
        ["invoice","text"],
        ["remarks","text"]
    ],

    energy_logs: [
        ["date","date"],
        ["peak_previous","number"],
        ["peak_present","number"],
        ["off_previous","number"],
        ["off_present","number"],
        ["total_previous","number"],
        ["total_present","number"],
        ["multiplier","number"],
        ["demand_kw","number"],
        ["demand_kva","number"],
        ["current_a","number"],
        ["current_b","number"],
        ["current_c","number"],
        ["voltage_ab","number"],
        ["voltage_bc","number"],
        ["voltage_ca","number"],
        ["power_factor","number"],
        ["operator","text"]
    ],

    tariffs: [
        ["name","text"],
        ["effective","date"],
        ["peak_rate","number"],
        ["off_rate","number"],
        ["flat_rate","number"],
        ["demand_charge","number"],
        ["fixed_charge","number"],
        ["meter_rent","number"],
        ["tax","number"]
    ],

    equipment: [
        ["name","text"],
        ["category","text"],
        ["interval_days","number"],
        ["interval_hours","number"]
    ],

    inspections: [
        ["date","date"],
        ["equipment_id","equipment"],
        ["temperature","number"],
        ["oil_level","text"],
        ["power_factor","number"],
        ["loading","number"],
        ["technician","text"],
        ["remarks","text"]
    ],

    maintenance: [
        ["equipment_id","equipment"],
        ["due_date","date"],
        ["due_hours","number"],
        ["status","text"],
        ["cost","number"],
        ["technician","text"],
        ["remarks","text"]
    ],

    expenses: [
        ["date","date"],
        ["category","text"],
        ["amount","number"],
        ["remarks","text"]
    ],

    budgets: [
        ["month","date"],
        ["amount","number"]
    ]
};

/* Helpers */

function esc(value) {
    return String(value ?? "N/A")
        .replace(/[&<>"']/g, c => ({
            "&":"&amp;",
            "<":"&lt;",
            ">":"&gt;",
            '"':"&quot;",
            "'":"&#39;"
        }[c]));
}

function today() {
    return new Intl.DateTimeFormat(
        "en-CA",
        {timeZone:"Asia/Dhaka"}
    ).format(new Date());
}

function fmt(value) {
    if (
        value === null ||
        value === undefined ||
        !Number.isFinite(Number(value))
    ) return "N/A";

    return Number(value).toLocaleString(
        "en-BD",
        {maximumFractionDigits:2}
    );
}

function diff(a,b,m=1) {
    if (a == null || b == null) return null;

    return (Number(b)-Number(a))*Number(m);
}

function ratio(a,b) {
    if (a == null || !b) return null;

    return a/b;
}

function total(records,fn) {
    const values = records
        .map(fn)
        .filter(v =>
            v != null &&
            Number.isFinite(Number(v))
        );

    return values.length
        ? values.reduce((a,b)=>a+Number(b),0)
        : null;
}

function notify(message) {
    const box = $("#notification");

    box.textContent =
        message?.message || String(message);

    box.classList.remove("hidden");

    setTimeout(()=>{
        box.classList.add("hidden");
    },5000);
}

/* Authentication */

async function login(event) {
    event.preventDefault();

    const {error} =
        await db.auth.signInWithPassword({
            email: $("#email").value.trim(),
            password: $("#password").value
        });

    if(error) {
        $("#loginMessage").textContent =
            error.message;
    }
}

async function resetPassword() {
    const email = $("#email").value.trim();

    if(!email) {
        $("#loginMessage").textContent =
            "Enter your email first.";
        return;
    }

    const {error} =
        await db.auth.resetPasswordForEmail(
            email,
            {redirectTo:location.href}
        );

    $("#loginMessage").textContent =
        error
            ? error.message
            : "Check your email.";
}

async function sessionChanged(session) {

    if(!session) {
        $("#loginPage")
            .classList.remove("hidden");

        $("#app")
            .classList.add("hidden");

        return;
    }

    const {data,error} = await db
        .from("profiles")
        .select("role")
        .eq("id",session.user.id)
        .single();

    if(error) {
        $("#loginMessage").textContent =
            error.message;
        return;
    }

    currentRole = data.role;

    $("#loginPage").classList.add("hidden");
    $("#app").classList.remove("hidden");

    openPage("dashboard");
}

/* Database */

async function getRows(table) {

    const {data,error} = await db
        .from(table)
        .select("*")
        .is("deleted_at",null)
        .order("created_at",{
            ascending:false
        })
        .limit(1000);

    if(error) throw error;

    return data || [];
}

function canEdit(table) {

    if(currentRole === "admin") {
        return true;
    }

    if(currentRole !== "operator") {
        return false;
    }

    return [
        "generator_logs",
        "sessions",
        "fuel_transactions",
        "energy_logs",
        "inspections",
        "maintenance"
    ].includes(table);
}

/* Engineering calculations */

function generatorMetrics(row) {

    const hours = diff(
        row.hour_previous,
        row.hour_present
    );

    const energy = diff(
        row.kwh_previous,
        row.kwh_present,
        row.multiplier ?? 1
    );

    const fuel =
        row.fuel_open == null ||
        row.fuel_close == null
        ? null
        : Number(row.fuel_open) +
          Number(row.fuel_received || 0) -
          Number(row.fuel_close);

    return {
        hours,
        energy,
        fuel,
        litresPerHour:ratio(fuel,hours),
        litresPerKwh:ratio(fuel,energy),
        kwhPerLitre:ratio(energy,fuel)
    };
}

/* Form generation */

function makeInput(field,options) {

    const [key,type] = field;

    const label =
        key.replaceAll("_"," ");

    if(options) {
        return `
        <label>${esc(label)}
            <select name="${key}" required>
                ${options.map(item=>`
                    <option value="${esc(item.id)}">
                        ${esc(item.name || item.date)}
                    </option>
                `).join("")}
            </select>
        </label>`;
    }

    if(type === "transaction") {
        return `
        <label>${label}
            <select name="${key}">
                <option>purchase</option>
                <option>transfer_in</option>
                <option>transfer_out</option>
                <option>consumption</option>
                <option>adjustment</option>
            </select>
        </label>`;
    }

    return `
    <label>${esc(label)}
        <input
            name="${key}"
            type="${type}"
            ${type==="number"?'step="any"':""}
            ${type==="date"
                ?`value="${today()}"`
                :""}
            ${key==="multiplier"
                ?'value="1"'
                :""}>
    </label>`;
}

/* Record pages */

async function renderTable(table) {

    const rows = await getRows(table);

    const related = {};

    for(const [key,type] of fields[table]) {

        if([
            "generators",
            "generator_logs",
            "tanks",
            "equipment"
        ].includes(type)) {

            related[type] =
                related[type] ||
                await getRows(type);
        }
    }

    const editable = canEdit(table);

    const columns =
        fields[table].map(f=>f[0]);

    $("#pageContent").innerHTML = `

    <div class="panel">

        ${editable ? `
        <h3>New Record</h3>

        <form id="recordForm"
              class="data-form">

            ${fields[table].map(f=>
                makeInput(f,related[f[1]])
            ).join("")}

            <button class="primary-btn">
                Save Record
            </button>

        </form>
        ` : ""}

        <h3>Historical Records</h3>

        <input
            id="searchTable"
            class="search-input"
            placeholder="Search records...">

        <div class="table-container">

            <table>

                <thead>
                    <tr>
                        ${columns.map(c=>`
                            <th>${esc(c)}</th>
                        `).join("")}

                        ${table==="generator_logs"
                            ?"<th>Calculated</th>"
                            :""}
                    </tr>
                </thead>

                <tbody>

                    ${rows.map(row=>`

                    <tr>

                        ${columns.map(c=>`
                            <td>${esc(row[c])}</td>
                        `).join("")}

                        ${table==="generator_logs"
                            ?`<td>${esc(JSON.stringify(
                                generatorMetrics(row)
                            ))}</td>`
                            :""}

                    </tr>

                    `).join("")}

                    ${rows.length===0
                        ?"<tr><td>No records</td></tr>"
                        :""}

                </tbody>

            </table>

        </div>

    </div>`;

    $("#searchTable").oninput = event=>{

        const term =
            event.target.value.toLowerCase();

        document
            .querySelectorAll("tbody tr")
            .forEach(row=>{

                row.hidden =
                    !row.textContent
                    .toLowerCase()
                    .includes(term);
            });
    };

    if(!editable) return;

    $("#recordForm").onsubmit =
        async event=>{

        event.preventDefault();

        const values = {};

        for(const [key,type] of fields[table]) {

            const input =
                event.target.elements[key];

            if(type==="checkbox") {
                values[key] = input.checked;

            } else if(type==="number") {
                values[key] = input.value===""
                    ?null
                    :Number(input.value);

            } else {
                values[key] =
                    input.value || null;
            }
        }

        if(table==="generator_logs") {

            const result =
                generatorMetrics(values);

            if(
                (result.hours != null &&
                 result.hours < 0) ||

                (result.energy != null &&
                 result.energy < 0) ||

                (result.fuel != null &&
                 result.fuel < 0)
            ) {

                notify(
                    "Invalid meter or fuel readings."
                );

                return;
            }
        }

        const {error} = await db
            .from(table)
            .insert(values);

        if(error) {
            notify(error);
            return;
        }

        notify("Record saved successfully.");

        renderTable(table);
    };
}

/* Dashboard */

async function renderDashboard() {

    const [
        generators,
        energy,
        tanks,
        fuel,
        maintenance
    ] = await Promise.all([
        getRows("generator_logs"),
        getRows("energy_logs"),
        getRows("tanks"),
        getRows("fuel_transactions"),
        getRows("maintenance")
    ]);

    const dailyGenerators =
        generators.filter(r=>r.date===today());

    const dailyEnergy =
        energy.filter(r=>r.date===today());

    const latest = energy[0];

    const demand =
        latest?.demand_kva ??
        (
            latest?.demand_kw &&
            latest?.power_factor
            ? latest.demand_kw/latest.power_factor
            : null
        );

    const stock = total(tanks,tank=>{

        const transactions =
            fuel.filter(
                item=>item.tank_id===tank.id
            );

        if(!transactions.length) {
            return null;
        }

        return transactions.reduce(
            (balance,item)=>{

                const outgoing = [
                    "transfer_out",
                    "consumption"
                ].includes(item.type);

                return balance +
                    (outgoing
                        ?-item.litres
                        :item.litres);

            },0);
    });

    const metrics = [

        [
            "Today Grid Energy",
            total(dailyEnergy,r=>
                diff(
                    r.total_previous,
                    r.total_present,
                    r.multiplier
                )
            ),
            "kWh"
        ],

        [
            "Generator Energy",
            total(dailyGenerators,r=>
                generatorMetrics(r).energy
            ),
            "kWh"
        ],

        [
            "Diesel Consumption",
            total(dailyGenerators,r=>
                generatorMetrics(r).fuel
            ),
            "L"
        ],

        [
            "Running Hours",
            total(dailyGenerators,r=>
                generatorMetrics(r).hours
            ),
            "h"
        ],

        [
            "Transformer Load",
            demand==null
                ?null
                :demand/315*100,
            "%"
        ],

        [
            "Current Fuel Stock",
            stock,
            "L"
        ],

        [
            "Pending Maintenance",
            maintenance.filter(
                r=>r.status!=="completed"
            ).length,
            ""
        ]
    ];

    $("#pageContent").innerHTML = `

    <div class="dashboard-grid">

        ${metrics.map(([name,value,unit])=>`

        <div class="metric-card">

            <p>${esc(name)}</p>

            <h2>${fmt(value)} ${unit}</h2>

        </div>

        `).join("")}

    </div>

    <div class="chart-grid">

        <div class="chart-box glass">

            <h3>Monthly Grid Energy</h3>

            <canvas id="energyChart"></canvas>

        </div>

        <div class="chart-box glass">

            <h3>Monthly Diesel Consumption</h3>

            <canvas id="fuelChart"></canvas>

        </div>

    </div>`;

    const monthlyEnergy = {};
    const monthlyFuel = {};

    energy.forEach(row=>{

        const month = row.date.slice(0,7);

        monthlyEnergy[month] =
            (monthlyEnergy[month] || 0) +
            (diff(
                row.total_previous,
                row.total_present,
                row.multiplier
            ) || 0);
    });

    generators.forEach(row=>{

        const month = row.date.slice(0,7);

        monthlyFuel[month] =
            (monthlyFuel[month] || 0) +
            (generatorMetrics(row).fuel || 0);
    });

    drawChart(
        "energyChart",
        monthlyEnergy,
        "kWh"
    );

    drawChart(
        "fuelChart",
        monthlyFuel,
        "Litres"
    );
}

function drawChart(id,values,label) {

    const months =
        Object.keys(values).sort();

    if(!months.length) return;

    const chart = new Chart($("#"+id),{

        type:"bar",

        data:{
            labels:months,

            datasets:[{
                label,
                data:months.map(m=>values[m]),
                backgroundColor:"#00a66b"
            }]
        },

        options:{
            responsive:true
        }
    });

    charts.push(chart);
}

/* Reports */

async function renderReports() {

    const generators =
        await getRows("generator_logs");

    const energy =
        await getRows("energy_logs");

    let report = [];

    $("#pageContent").innerHTML = `

    <div class="panel">

        <h3>Utility Report</h3>

        <form id="reportForm"
              class="data-form">

            <label>
                From
                <input type="date" name="from">
            </label>

            <label>
                To
                <input type="date" name="to">
            </label>

            <button class="primary-btn">
                Generate Report
            </button>

        </form>

        <div id="reportResult"></div>

        <button id="exportCSV"
                class="secondary-btn">
            CSV
        </button>

        <button id="exportExcel"
                class="secondary-btn">
            Excel
        </button>

        <button id="exportPDF"
                class="secondary-btn">
            PDF
        </button>

        <button id="printReport"
                class="secondary-btn">
            Print
        </button>

    </div>`;

    $("#reportForm").onsubmit = event=>{

        event.preventDefault();

        const from =
            event.target.from.value;

        const to =
            event.target.to.value;

        if(from && to && from>to) {
            notify("Invalid date range.");
            return;
        }

        const inRange = row=>
            (!from || row.date>=from) &&
            (!to || row.date<=to);

        const g = generators.filter(inRange);
        const e = energy.filter(inRange);

        const hours = total(
            g,r=>generatorMetrics(r).hours
        );

        const diesel = total(
            g,r=>generatorMetrics(r).fuel
        );

        const generated = total(
            g,r=>generatorMetrics(r).energy
        );

        report = [

            ["Running Hours",hours],

            ["Diesel Litres",diesel],

            ["Generated kWh",generated],

            ["Fuel Consumption L/h",
             ratio(diesel,hours)],

            ["Specific Fuel L/kWh",
             ratio(diesel,generated)],

            ["Fuel Efficiency kWh/L",
             ratio(generated,diesel)],

            ["Peak kWh",
             total(e,r=>diff(
                r.peak_previous,
                r.peak_present,
                r.multiplier
             ))],

            ["Off-peak kWh",
             total(e,r=>diff(
                r.off_previous,
                r.off_present,
                r.multiplier
             ))]
        ];

        $("#reportResult").innerHTML =
            report.map(([name,value])=>`
                <p>
                    ${esc(name)}:
                    <strong>${fmt(value)}</strong>
                </p>
            `).join("");
    };

    $("#exportCSV").onclick = ()=>{

        const csv = report
            .map(row=>row.join(","))
            .join("\n");

        download(
            new Blob(
                [csv],
                {type:"text/csv"}
            ),
            "SUMS-report.csv"
        );
    };

    $("#exportExcel").onclick = ()=>{

        const workbook =
            XLSX.utils.book_new();

        XLSX.utils.book_append_sheet(
            workbook,
            XLSX.utils.aoa_to_sheet(report),
            "Report"
        );

        XLSX.writeFile(
            workbook,
            "SUMS-report.xlsx"
        );
    };

    $("#exportPDF").onclick = ()=>{

        const pdf =
            new jspdf.jsPDF();

        pdf.setFontSize(18);
        pdf.text("SUMS Utility Report",15,20);

        pdf.setFontSize(11);

        report.forEach((row,index)=>{

            pdf.text(
                `${row[0]}: ${fmt(row[1])}`,
                15,
                35+index*8
            );
        });

        pdf.save("SUMS-report.pdf");
    };

    $("#printReport").onclick =
        ()=>window.print();
}

function download(blob,name) {

    const url =
        URL.createObjectURL(blob);

    const link =
        document.createElement("a");

    link.href = url;
    link.download = name;
    link.click();

    URL.revokeObjectURL(url);
}

/* Page navigation */

async function openPage(page) {

    currentPage = page;

    $("#pageHeading").textContent =
        page.replaceAll("_"," ");

    $("#pageContent").innerHTML =
        '<div class="panel">Loading...</div>';

    charts.forEach(chart=>chart.destroy());
    charts = [];

    document
        .querySelectorAll(".sidebar nav button")
        .forEach(button=>{

            button.classList.toggle(
                "active",
                button.dataset.page===page
            );
        });

    try {

        if(page==="dashboard") {

            await renderDashboard();

        } else if(page==="reports") {

            await renderReports();

        } else if(page==="settings") {

            $("#pageContent").innerHTML = `
                <div class="panel">

                    <h3>System Settings</h3>

                    <p>Company:
                    Chittagong Stock Exchange PLC</p>

                    <p>Transformer Capacity:
                    315 kVA</p>

                    <p>Current Role:
                    ${esc(currentRole)}</p>

                    <p>Theme: Light / Dark</p>

                    <p>Database: Supabase</p>

                </div>`;

        } else if(fields[page]) {

            await renderTable(page);
        }

    } catch(error) {

        $("#pageContent").innerHTML =
            '<div class="panel">Unable to load data.</div>';

        notify(error);
    }
}

/* UI controls */

$("#menuToggle").onclick = ()=>{

    $("#sidebar").classList.toggle("open");
};

$("#themeToggle").onclick = ()=>{

    document.body.classList.toggle("dark");

    $("#themeToggle").textContent =
        document.body.classList.contains("dark")
        ?"☀"
        :"🌙";
};

$("#refreshData").onclick =
    ()=>openPage(currentPage);

document
    .querySelectorAll(".sidebar nav button")
    .forEach(button=>{

        button.onclick = ()=>{

            openPage(button.dataset.page);

            $("#sidebar").classList.remove("open");
        };
    });

$("#currentDate").textContent =
    new Date().toLocaleDateString(
        "en-GB",
        {
            timeZone:"Asia/Dhaka",
            dateStyle:"full"
        }
    );

/* Start application */

async function startApp() {

    if(
        SUPABASE_PUBLIC_KEY==="YOUR_PUBLIC_KEY"
    ) {

        $("#loginMessage").textContent =
            "Configure Supabase URL and Public Key in script.js";

        return;
    }

    db = supabase.createClient(
        SUPABASE_URL,
        SUPABASE_PUBLIC_KEY
    );

    $("#loginForm").onsubmit = login;

    $("#resetPassword").onclick =
        resetPassword;

    $("#logoutBtn").onclick =
        ()=>db.auth.signOut();

    db.auth.onAuthStateChange(
        (event,session)=>{

            setTimeout(
                ()=>sessionChanged(session),
                0
            );
        }
    );

    const {data} =
        await db.auth.getSession();

    await sessionChanged(data.session);
}

startApp();
