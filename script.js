import { initializeApp } from
'https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js';

import {
    getAuth,
    signInWithEmailAndPassword,
    sendPasswordResetEmail,
    signOut,
    onAuthStateChanged
} from
'https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js';

import {
    getFirestore,
    collection,
    getDocs,
    addDoc,
    doc,
    getDoc
} from
'https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js';

// Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyCFZBzH0hLGWXN8dn2-M7dEbPpwHcNpi9o",
    authDomain: "cseutilitylog.firebaseapp.com",
    projectId: "cseutilitylog",
    storageBucket:
        "cseutilitylog.firebasestorage.app",
    messagingSenderId: "761740645887",
    appId:
        "1:761740645887:web:56152f168bc9c24a7443ca"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let profile;
let view = 'dashboard';
let bn = false;
let authVersion = 0;

const $ = s => document.querySelector(s);

const esc = v =>
    String(v ?? 'N/A').replace(
        /[&<>"']/g,
        c => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[c])
    );

const n = v =>
    v == null || v === '' ? null : Number(v);

const diff = (a,b,m=1) =>
    a == null || b == null
    ? null
    : (Number(b)-Number(a))*Number(m);

const ratio = (a,b) =>
    a == null || !b ? null : a/b;

const fmt = (v,d=2) =>
    v == null || !Number.isFinite(Number(v))
    ? 'N/A'
    : Number(v).toLocaleString(
        'en',
        {maximumFractionDigits:d}
    );

const money = v =>
    v == null ? 'N/A' : '৳ '+fmt(v);

const today = () =>
    new Intl.DateTimeFormat(
        'en-CA',
        {timeZone:'Asia/Dhaka'}
    ).format(new Date());

// Database fields
const fields = {

generators:[
'name:text',
'capacity_kva:number',
'rated_pf:number',
'tank_capacity:number',
'meter_available:check',
'service_hours:number'
],

generator_logs:[
'date:date',
'generator_id:generators',
'hour_previous:number',
'hour_present:number',
'kwh_previous:number',
'kwh_present:number',
'multiplier:number',
'fuel_open:number',
'fuel_received:number',
'fuel_close:number',
'operator:text',
'remarks:text'
],

sessions:[
'log_id:generator_logs',
'start:datetime-local',
'stop:datetime-local',
'reason:text'
],

tanks:[
'name:text',
'capacity:number',
'minimum:number'
],

fuel_transactions:[
'date:date',
'tank_id:tanks',
'type:transaction',
'litres:number',
'unit_price:number',
'supplier:text',
'invoice:text',
'remarks:text'
],

energy_logs:[
'date:date',
'peak_previous:number',
'peak_present:number',
'off_previous:number',
'off_present:number',
'total_previous:number',
'total_present:number',
'multiplier:number',
'demand_kw:number',
'demand_kva:number',
'current_a:number',
'current_b:number',
'current_c:number',
'voltage_ab:number',
'voltage_bc:number',
'voltage_ca:number',
'power_factor:number',
'operator:text'
],

tariffs:[
'name:text',
'effective:date',
'peak_rate:number',
'off_rate:number',
'flat_rate:number',
'demand_charge:number',
'fixed_charge:number',
'meter_rent:number',
'tax:number'
],

equipment:[
'name:text',
'category:text',
'interval_days:number',
'interval_hours:number'
],

inspections:[
'date:date',
'equipment_id:equipment',
'temperature:number',
'oil_level:text',
'power_factor:number',
'loading:number',
'technician:text',
'remarks:text'
],

maintenance:[
'equipment_id:equipment',
'due_date:date',
'due_hours:number',
'status:text',
'cost:number',
'technician:text',
'remarks:text'
],

expenses:[
'date:date',
'category:text',
'amount:number',
'remarks:text'
],

budgets:[
'month:date',
'amount:number'
]

};

const labels = {
dashboard:'Dashboard',
generators:'Generators',
generator_logs:'Generator logs',
sessions:'Running sessions',
tanks:'Fuel tanks',
fuel_transactions:'Fuel transactions',
energy_logs:'Energy logs',
tariffs:'Tariffs',
equipment:'Equipment',
inspections:'Inspections',
maintenance:'Maintenance',
expenses:'Expenses',
budgets:'Budgets',
reports:'Reports',
settings:'Settings'
};

// Read Firestore records
async function rows(t) {
    const q = await getDocs(collection(db,t));

    return q.docs
        .map(d => ({
            id:d.id,
            ...d.data()
        }))
        .filter(r => !r.deleted_at)
        .slice(0,1000);
}

function notice(e) {
    $('#message').textContent =
        e?.message || e || '';
}

function input(f,opts=[]) {

    let [key,type] = f.split(':');
    let title = key.replaceAll('_',' ');

    if([
        'generators',
        'generator_logs',
        'tanks',
        'equipment'
    ].includes(type)) {

        return `
        <label>${title}
        <select name="${key}" required>
        ${opts.map(o=>`
        <option value="${esc(o.id)}">
        ${esc(o.name||o.date)}
        </option>`).join('')}
        </select>
        </label>`;
    }

    if(type==='transaction') {

        return `
        <label>${title}
        <select name="${key}">
        ${[
            'purchase',
            'transfer_in',
            'transfer_out',
            'consumption',
            'adjustment'
        ].map(x=>`
        <option>${x}</option>`).join('')}
        </select>
        </label>`;
    }

    return `
    <label>${title}
    <input
    name="${key}"
    type="${type==='check'?'checkbox':type}"
    ${type==='number'?'step="any"':''}
    ${type==='date'
        ?`value="${today()}"`
        :''}>
    </label>`;
}

// Generator calculations
function metrics(g) {

    let h = diff(
        g.hour_previous,
        g.hour_present
    );

    let e = diff(
        g.kwh_previous,
        g.kwh_present,
        g.multiplier
    );

    let f =
        g.fuel_open==null ||
        g.fuel_close==null
        ? null
        : Number(g.fuel_open)
        + Number(g.fuel_received||0)
        - Number(g.fuel_close);

    return {
        hours:h,
        energy:e,
        fuel:f,
        litres_per_hour:ratio(f,h),
        litres_per_kwh:ratio(f,e),
        kwh_per_litre:ratio(e,f)
    };
}

// Main pages
async function render() {

try {

    notice('');

    $('#heading').textContent = labels[view];

    document.querySelectorAll(
        'aside button'
    ).forEach(b =>
        b.classList.toggle(
            'active',
            b.dataset.view===view
        )
    );

    if(view==='dashboard')
        return await dashboard();

    if(view==='reports')
        return await reports();

    if(view==='settings') {

        $('#view').innerHTML=`
        <section>
        <h2>Settings</h2>
        <p>
        Firebase user roles are configured
        in Firestore profiles.
        Tariffs are editable from
        the Tariffs page.
        </p>
        </section>`;

        return;
    }

    let data = await rows(view);
    let related = {};

    for(let f of fields[view]) {

        let t = f.split(':')[1];

        if([
            'generators',
            'generator_logs',
            'tanks',
            'equipment'
        ].includes(t) && !related[t]) {

            related[t] = await rows(t);
        }
    }

    let editable =
        profile.role!=='viewer' &&
        (
            profile.role==='admin' ||
            ![
                'tariffs',
                'equipment',
                'generators',
                'tanks',
                'budgets'
            ].includes(view)
        );

    let cols = fields[view]
        .map(f=>f.split(':')[0]);

    $('#view').innerHTML=`

    <section>

    ${editable?`
    <form id="entry">
    ${fields[view].map(f=>
        input(
            f,
            related[f.split(':')[1]]||[]
        )
    ).join('')}
    <button>Save record</button>
    </form>`:''}

    <input id="search" placeholder="Search">

    <div class="tablewrap">
    <table>

    <thead>
    <tr>
    ${cols.map(c=>`
    <th>${esc(c)}</th>`).join('')}
    <th>Calculated</th>
    </tr>
    </thead>

    <tbody>

    ${data.map(r=>`
    <tr>

    ${cols.map(c=>`
    <td>${esc(r[c])}</td>`
    ).join('')}

    <td>
    ${view==='generator_logs'
    ?esc(JSON.stringify(metrics(r)))
    :''}
    </td>

    </tr>
    `).join('') ||
    '<tr><td>No records</td></tr>'}

    </tbody>
    </table>
    </div>
    </section>`;

    $('#search').oninput=e=>
        document.querySelectorAll(
            'tbody tr'
        ).forEach(r=>
            r.hidden=
            !r.textContent
            .toLowerCase()
            .includes(
                e.target.value.toLowerCase()
            )
        );

    if(editable)
    $('#entry').onsubmit=async e=>{

        e.preventDefault();

        let o={};

        for(let f of fields[view]) {

            let [k,t]=f.split(':');
            let v=e.target.elements[k];

            o[k]=t==='check'
                ?v.checked
                :t==='number'
                ?n(v.value)
                :v.value||null;
        }

        try {

            await addDoc(
                collection(db,view),
                o
            );

            render();

        } catch(err) {

            notice(err);
        }
    };

} catch(e) {

    notice(e);
}
}

// Dashboard
async function dashboard() {

let [g,e,t,f,m,tar] =
await Promise.all([
    'generator_logs',
    'energy_logs',
    'tanks',
    'fuel_transactions',
    'maintenance',
    'tariffs'
].map(rows));

let d=today();

let gd=g.filter(x=>x.date===d);
let ed=e.filter(x=>x.date===d);

let sum=(a,fn)=>
    a.length
    ?a.reduce(
        (s,x)=>s+(fn(x)||0),
        0
    )
    :null;

let latest=ed.at(-1);

let kva=latest?.demand_kva ??
(
    latest?.demand_kw &&
    latest?.power_factor
    ?latest.demand_kw/latest.power_factor
    :null
);

let vals=[

['Grid kWh',
sum(ed,x=>diff(
    x.total_previous,
    x.total_present,
    x.multiplier
))],

['Generator kWh',
sum(gd,x=>metrics(x).energy)],

['Diesel litres',
sum(gd,x=>metrics(x).fuel)],

['Running hours',
sum(gd,x=>metrics(x).hours)],

['Transformer load %',
kva==null?null:kva/315*100],

['Fuel stock L',
sum(t,x=>{

    let tx=f.filter(
        y=>y.tank_id===x.id
    );

    return tx.length
    ?tx.reduce(
        (s,y)=>s+(
            [
                'transfer_out',
                'consumption'
            ].includes(y.type)
            ?-y.litres
            :y.litres
        ),0
    )
    :null;
})],

['Pending maintenance',
m.filter(
    x=>x.status!=='completed'
).length]

];

$('#view').innerHTML=`

<div class="cards">

${vals.map(([k,v])=>`
<div class="card">
${k}
<strong>${fmt(v)}</strong>
</div>
`).join('')}

</div>

<section>
<h3>Monthly energy</h3>
<canvas id="chart"></canvas>
</section>`;

let months={};

for(let x of e) {

    let k=x.date.slice(0,7);

    months[k]=(months[k]||0)+
    (
        diff(
            x.total_previous,
            x.total_present,
            x.multiplier
        )||0
    );
}

if(Object.keys(months).length)
new Chart($('#chart'),{

type:'bar',

data:{

labels:Object.keys(months).sort(),

datasets:[{

label:'Grid kWh',

data:Object.keys(months)
.sort()
.map(k=>months[k]),

backgroundColor:'#00a66d'

}]

}

});
}// Reports
async function reports() {

let [g,e] = await Promise.all([
    rows('generator_logs'),
    rows('energy_logs')
]);

$('#view').innerHTML=`

<section>

<form id="filter">

<label>From
<input type="date" name="from">
</label>

<label>To
<input type="date" name="to">
</label>

<button>Generate</button>

</form>

<div id="report"></div>

<button id="csv">CSV</button>
<button id="excel">Excel</button>
<button id="pdf">PDF</button>
<button onclick="print()">Print</button>

</section>`;

let out=[];

$('#filter').onsubmit=ev=>{

    ev.preventDefault();

    let a=ev.target.from.value;
    let b=ev.target.to.value;

    let gg=g.filter(x=>
        (!a||x.date>=a) &&
        (!b||x.date<=b)
    );

    let ee=e.filter(x=>
        (!a||x.date>=a) &&
        (!b||x.date<=b)
    );

    let sum=(arr,fn)=>
        arr.length
        ?arr.reduce(
            (s,x)=>s+(fn(x)||0),0
        )
        :null;

    let h=sum(
        gg,x=>metrics(x).hours
    );

    let f=sum(
        gg,x=>metrics(x).fuel
    );

    let k=sum(
        gg,x=>metrics(x).energy
    );

    out=[

    ['Running hours',h],

    ['Diesel L',f],

    ['Generator kWh',k],

    ['L/h',ratio(f,h)],

    ['L/kWh',ratio(f,k)],

    ['kWh/L',ratio(k,f)],

    ['Peak kWh',
    sum(ee,x=>diff(
        x.peak_previous,
        x.peak_present,
        x.multiplier
    ))],

    ['Off-peak kWh',
    sum(ee,x=>diff(
        x.off_previous,
        x.off_present,
        x.multiplier
    ))]

    ];

    $('#report').innerHTML=
    out.map(x=>`
    <p>${x[0]}: ${fmt(x[1])}</p>
    `).join('');
};

function download(blob,name) {

    let a=document.createElement('a');

    a.href=URL.createObjectURL(blob);

    a.download=name;

    a.click();

    URL.revokeObjectURL(a.href);
}

// CSV export
$('#csv').onclick=()=>{

    download(

        new Blob([
            out.map(r=>r.join(','))
            .join('\n')
        ]),

        'SUMS.csv'
    );
};

// Excel export
$('#excel').onclick=()=>{

    let w=XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(

        w,

        XLSX.utils.aoa_to_sheet(out),

        'Report'
    );

    XLSX.writeFile(w,'SUMS.xlsx');
};

// PDF export
$('#pdf').onclick=()=>{

    let d=new jspdf.jsPDF();

    out.forEach((r,i)=>

        d.text(
            r.join(': '),
            15,
            20+i*8
        )
    );

    d.save('SUMS.pdf');
};

}

// =================================
// Firebase Authentication
// =================================

async function boot(){

$('#auth').onsubmit=async e=>{

    e.preventDefault();

    const f=new FormData(e.target);

    $('#authmsg').textContent=
        'Signing in…';

    try {

        await signInWithEmailAndPassword(

            auth,

            f.get('email').trim(),

            f.get('password')
        );

        $('#authmsg').textContent='';

    } catch(err) {

        $('#authmsg').textContent=

        'Login failed. Check your email and password.';
    }
};

// Password reset
$('#reset').onclick=async()=>{

    const email=
        $('#auth').elements.email
        .value.trim();

    if(!email){

        $('#authmsg').textContent=

        'Enter your email first.';

        return;
    }

    try {

        await sendPasswordResetEmail(

            auth,email
        );

        $('#authmsg').textContent=

        'If this email is registered, check your inbox.';

    } catch(err) {

        $('#authmsg').textContent=

        'Unable to send reset email. Check the email address.';
    }
};

// Logout
$('#logout').onclick=async()=>{

    try {

        await signOut(auth);

    } catch(err) {

        notice(err);
    }
};

// Monitor login status
onAuthStateChanged(auth,session);

}

// =================================
// User session and role
// =================================

async function session(user){

const current=++authVersion;

profile=null;

$('#login').hidden=true;

$('#app').hidden=true;

$('#authmsg').textContent='';

if(!user){

    $('#login').hidden=false;

    return;
}

try {

    const snap=await getDoc(

        doc(db,'profiles',user.uid)
    );

    if(current!==authVersion)return;

    if(

        !snap.exists() ||

        ![
            'admin',
            'operator',
            'viewer'
        ].includes(snap.data().role)

    ){

        $('#login').hidden=false;

        $('#authmsg').textContent=

        'Account is not authorized. Contact your administrator.';

        return;
    }

    profile=snap.data();

    $('#app').hidden=false;

    $('#nav').innerHTML=

        Object.keys(labels).map(k=>`

        <button data-view="${k}">

        ${labels[k]}

        </button>

        `).join('');

    document.querySelectorAll(

        '#nav button'

    ).forEach(b=>{

        b.onclick=()=>{

            view=b.dataset.view;

            render();

            $('#nav').classList
            .remove('open');
        };
    });

    render();

} catch(err){

    if(current!==authVersion)return;

    $('#login').hidden=false;

    $('#authmsg').textContent=

    'Profile could not be loaded. Check Firestore rules and network.';
}
}

// Mobile menu
$('#menu').onclick=()=>{

    $('#nav').classList.toggle('open');
};

// Dark and light mode
$('#theme').onclick=()=>{

    document.body.classList.toggle('dark');
};

// Language
$('#lang').onclick=()=>{

    bn=!bn;

    $('#lang').textContent=

        bn?'English':'বাংলা';

    notice(

        bn

        ?'বাংলা অনুবাদ সম্পূর্ণ নয়; ফর্মের লেবেল ইংরেজিতে থাকবে।'

        :'English interface'
    );
};

// Start application
boot();
