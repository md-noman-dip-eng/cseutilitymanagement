
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@500;600;700;800&display=swap');

:root {
  --bg:#0b1220;
  --panel:#121d2e;
  --line:#26364d;
  --text:#edf3fb;
  --muted:#91a2b8;
  --blue:#6c9cff;
  --cyan:#56d5d0;
  --green:#4bd1a0;
  --red:#ff7474;
}

* { box-sizing:border-box; }

body {
  margin:0;
  background:var(--bg);
  color:var(--text);
  font-family:'DM Sans',sans-serif;
  font-size:14px;
}

button,input,select { font:inherit; }

.sidebar {
  position:fixed;
  inset:0 auto 0 0;
  width:248px;
  background:#0e1929;
  border-right:1px solid var(--line);
  padding:25px 16px;
  display:flex;
  flex-direction:column;
  z-index:20;
}

.brand {
  display:flex;
  align-items:center;
  gap:12px;
  padding:0 9px 30px;
}

.brand-mark {
  width:40px;
  height:40px;
  border-radius:12px;
  background:linear-gradient(135deg,#6c9cff,#4bd1c5);
  display:grid;
  place-items:center;
  color:#071323;
  font-weight:800;
}

.brand strong,.brand small { display:block; }
.brand small { color:var(--muted); font-size:11px; }

.sidebar nav { display:grid; gap:7px; }

.nav-link {
  border:0;
  background:transparent;
  color:#9aabc0;
  text-align:left;
  padding:12px 13px;
  border-radius:10px;
  cursor:pointer;
  font-weight:600;
}

.nav-link:hover,.nav-link.active {
  background:#1c2d45;
  color:white;
}

.nav-link.active {
  box-shadow:inset 3px 0 var(--cyan);
}

.sidebar-foot {
  margin-top:auto;
  padding:14px 10px;
  color:#dce7f4;
  font-size:12px;
  line-height:1.8;
}

.main {
  margin-left:248px;
  padding:0 34px 30px;
  max-width:1700px;
}

.topbar {
  height:100px;
  border-bottom:1px solid var(--line);
  display:flex;
  align-items:center;
  justify-content:space-between;
  margin-bottom:28px;
}

.eyebrow {
  font-size:10px;
  letter-spacing:1.7px;
  color:var(--cyan);
  font-weight:700;
}

.topbar h1 {
  font-size:25px;
  margin:5px 0 0;
}

.mobile-menu {
  display:none;
  background:transparent;
  border:0;
  color:white;
  font-size:22px;
}

.view { display:none; }
.view.active { display:block; }

.welcome-row,.section-intro {
  display:flex;
  justify-content:space-between;
  align-items:center;
  gap:20px;
  margin-bottom:22px;
}

.welcome-row h2,.section-intro h2 {
  font-size:19px;
  margin:0 0 5px;
}

.welcome-row p,.section-intro p {
  color:var(--muted);
  margin:0;
  font-size:12px;
}

.stat-grid {
  display:grid;
  grid-template-columns:repeat(4,minmax(0,1fr));
  gap:15px;
  margin-bottom:18px;
}

.stat-grid.compact {
  grid-template-columns:repeat(3,minmax(0,1fr));
}

.stat-card,.panel {
  background:var(--panel);
  border:1px solid var(--line);
  border-radius:14px;
}

.stat-card {
  padding:19px 20px;
  min-width:0;
}

.stat-card span {
  color:var(--muted);
  font-size:11px;
  display:block;
}

.stat-card strong {
  display:block;
  font-size:24px;
  margin:10px 0 5px;
  overflow-wrap:anywhere;
}

.content-grid {
  display:grid;
  grid-template-columns:1fr 1fr;
  gap:17px;
  margin-bottom:18px;
}

.panel {
  padding:20px;
  margin-bottom:18px;
  min-width:0;
}

.panel h3 {
  font-size:14px;
  margin:0 0 15px;
}

.panel p {
  color:var(--muted);
  font-size:12px;
  line-height:1.7;
}

.chart-wrap {
  height:245px;
  position:relative;
}

.btn {
  border:1px solid transparent;
  border-radius:9px;
  padding:10px 15px;
  cursor:pointer;
  font-weight:700;
  font-size:12px;
}

.btn-primary {
  background:linear-gradient(135deg,#6c9cff,#5383e7);
  color:#071323;
}

.btn-outline {
  background:#17263a;
  border-color:#344861;
  color:#dce8f7;
}

.btn-danger {
  background:#54252c;
  color:#ffb8b8;
  border-color:#853c48;
}

.form-grid {
  display:grid;
  grid-template-columns:repeat(3,minmax(0,1fr));
  gap:15px;
}

.form-grid label {
  display:flex;
  flex-direction:column;
  gap:7px;
  color:#b8c6d8;
  font-size:11px;
  font-weight:600;
}

.form-grid input,.form-grid select {
  width:100%;
  background:#0c1727;
  border:1px solid #304158;
  border-radius:8px;
  padding:11px 12px;
  color:var(--text);
  outline:none;
  min-width:0;
}

.form-grid input:focus,.form-grid select:focus {
  border-color:var(--blue);
}

.full { grid-column:1/-1; }

.form-foot {
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:15px;
  margin-top:3px;
}

.form-foot strong { color:var(--cyan); }

.form-subhead {
  font-size:11px;
  font-weight:700;
  color:var(--cyan);
  padding:8px 0;
  border-bottom:1px solid var(--line);
}

.table-wrap {
  overflow-x:auto;
  width:100%;
}

table {
  border-collapse:collapse;
  width:100%;
  min-width:720px;
  text-align:left;
}

th {
  color:#8295ad;
  font-size:10px;
  text-transform:uppercase;
  padding:11px 12px;
  border-bottom:1px solid var(--line);
  white-space:nowrap;
}

td {
  padding:12px;
  border-bottom:1px solid #24334a;
  color:#d7e1ee;
  font-size:11px;
  white-space:nowrap;
}

.empty {
  text-align:center;
  color:var(--muted);
  padding:25px;
}

.table-action {
  border:0;
  background:#253751;
  color:#9fc0ff;
  padding:6px 9px;
  border-radius:6px;
  cursor:pointer;
  font-size:10px;
}

.bill-preview {
  display:grid;
  grid-template-columns:repeat(4,1fr);
  gap:10px;
  background:#0d1929;
  border:1px solid var(--line);
  padding:15px;
  border-radius:10px;
}

.bill-preview span,.bill-preview strong {
  display:block;
}

.bill-preview span {
  font-size:10px;
  color:var(--muted);
  margin-bottom:7px;
}

.bill-preview strong { font-size:16px; }
.bill-preview div:last-child strong { color:var(--green); }

.file-btn {
  display:inline-flex;
  align-items:center;
}

.danger-zone { border-color:#69343e; }
.danger-zone h3 { color:#ff9c9c; }

.footer {
  text-align:center;
  color:#60748e;
  font-size:10px;
  padding:14px;
}

.toast {
  position:fixed;
  right:22px;
  bottom:22px;
  background:#1c3d39;
  border:1px solid #327a68;
  color:#c5ffeb;
  padding:12px 17px;
  border-radius:9px;
  opacity:0;
  transform:translateY(12px);
  transition:.25s;
  pointer-events:none;
  z-index:50;
}

.toast.show {
  opacity:1;
  transform:translateY(0);
}

@media(max-width:1100px) {
  .main { padding:0 22px 25px; }
  .stat-grid { grid-template-columns:repeat(2,1fr); }
  .form-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .content-grid { grid-template-columns:1fr; }
}

@media(max-width:760px) {
  .sidebar {
    transform:translateX(-100%);
    transition:.25s;
    width:250px;
  }

  .sidebar.open {
    transform:translateX(0);
    box-shadow:20px 0 60px #0008;
  }

  .main {
    margin-left:0;
    padding:0 14px 22px;
  }

  .topbar {
    height:78px;
    gap:12px;
    margin-bottom:20px;
  }

  .mobile-menu { display:block; }

  .topbar h1 { font-size:20px; }

  .welcome-row,.section-intro {
    align-items:flex-start;
    flex-direction:column;
  }

  .stat-grid,.stat-grid.compact {
    grid-template-columns:repeat(2,minmax(0,1fr));
    gap:10px;
  }

  .stat-card { padding:14px; }
  .stat-card strong { font-size:19px; }
  .panel { padding:15px; }

  .form-grid {
    grid-template-columns:1fr;
    gap:12px;
  }

  .full { grid-column:auto; }

  .form-foot {
    align-items:flex-start;
    flex-direction:column;
  }

  .form-foot .btn { width:100%; }

  .bill-preview {
    grid-template-columns:repeat(2,1fr);
  }

  .chart-wrap { height:220px; }
}
