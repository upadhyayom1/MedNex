# RANGER MED-CORE — Complete Frontend Application

## Application overview

Below is the complete, runnable RANGER MED-CORE frontend application containing
all 49 pages (Sections A–H) built strictly with the VITA reference design system
(#0B0D0A obsidian canvas, radial sage ambient glow, #151813 hairline-bordered
bento cards, #1C2019 nested action pills, #A6C965 sage-lime accents, orbital
anatomical silhouette visualization, and role-scoped navigation).

Save the code below as `ranger-med-core.html` and open it directly in any modern browser. You can switch roles (Ranger / Doctor / Health Admin / Auth), click any
of the 49 pages in the sidebar or mobile dock, log doses, click orbital body
nodes, chat with the AI assistant, toggle Care Grants, and review doctor
verifications.

## Complete HTML source

Save the following code as `ranger-med-core.html`.

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>RANGER MED-CORE — Command Center for Health &amp; Power</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg-canvas: #0b0d0a;
      --bg-surface: #151813;
      --bg-elevated: #1c2019;
      --bg-input: #10130e;
      --bg-glass: rgba(14, 17, 13, 0.88);
      --border-subtle: rgba(255, 255, 255, 0.08);
      --border-hover: rgba(255, 255, 255, 0.16);
      --border-active: rgba(166, 201, 101, 0.48);
      --sage: #a6c965;
      --sage-bright: #b9dc78;
      --sage-soft: rgba(166, 201, 101, 0.12);
      --sage-glow: 0 0 26px rgba(166, 201, 101, 0.28);
      --upcoming: #8fa8b8;
      --upcoming-soft: rgba(143, 168, 184, 0.12);
      --warning: #d4b46a;
      --warning-soft: rgba(212, 180, 106, 0.12);
      --critical: #d17b72;
      --critical-soft: rgba(209, 123, 114, 0.14);
      --text-primary: #f2f4ef;
      --text-secondary: #9ca396;
      --text-muted: #686f64;
      --r-card: 20px;
      --r-nested: 14px;
      --r-input: 12px;
      --r-pill: 9999px;
      --sidebar-w: 278px;
      --header-h: 64px;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      height: 100%;
      background: var(--bg-canvas);
      color: var(--text-primary);
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
      font-size: 14px;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
      font-variant-numeric: tabular-nums;
    }

    body::before {
      content: "";
      position: fixed;
      inset: 0;
      pointer-events: none;
      background: radial-gradient(circle at 55% 22%, rgba(164, 198, 99, 0.085) 0%, rgba(11, 13, 10, 0) 58%);
      z-index: 0;
    }

    a, button, input, select, textarea { font-family: inherit; color: inherit; }
    button { cursor: pointer; border: none; background: none; }

    /* Shell Layout */
    .app-shell {
      position: relative;
      z-index: 1;
      display: flex;
      min-height: 100vh;
    }

    /* Sidebar */
    .sidebar {
      width: var(--sidebar-w);
      flex-shrink: 0;
      background: var(--bg-glass);
      backdrop-filter: blur(18px);
      border-right: 1px solid var(--border-subtle);
      display: flex;
      flex-direction: column;
      position: sticky;
      top: 0;
      height: 100vh;
      z-index: 40;
      transition: transform 0.25s ease;
    }

    .sidebar-brand {
      padding: 20px 20px 14px;
      border-bottom: 1px solid var(--border-subtle);
    }

    .wordmark {
      font-size: 12px;
      font-weight: 500;
      letter-spacing: 0.28em;
      text-transform: uppercase;
      color: var(--text-primary);
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .role-tabs {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 4px;
      margin-top: 14px;
      background: var(--bg-input);
      border: 1px solid var(--border-subtle);
      border-radius: 10px;
      padding: 3px;
    }

    .role-tab {
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      padding: 6px 4px;
      border-radius: 7px;
      color: var(--text-muted);
      transition: all 0.15s ease;
    }
    .role-tab.active {
      background: var(--sage-soft);
      color: var(--sage);
      border: 1px solid rgba(166, 201, 101, 0.25);
    }

    .sidebar-search {
      padding: 12px 16px 8px;
    }

    .nav-scroll {
      flex: 1;
      overflow-y: auto;
      padding: 6px 12px 20px;
    }
    .nav-scroll::-webkit-scrollbar { width: 4px; }
    .nav-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 4px; }

    .nav-group-label {
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--text-muted);
      padding: 12px 10px 6px;
    }

    .nav-item {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 10px;
      border-radius: 11px;
      font-size: 12.5px;
      color: var(--text-secondary);
      text-align: left;
      transition: all 0.15s ease;
      position: relative;
      margin-bottom: 2px;
    }
    .nav-item:hover {
      background: rgba(255, 255, 255, 0.03);
      color: var(--text-primary);
    }
    .nav-item.active {
      background: var(--sage-soft);
      color: var(--sage);
      font-weight: 500;
    }
    .nav-item .nav-num {
      font-size: 10px;
      color: var(--text-muted);
      width: 18px;
      flex-shrink: 0;
    }
    .nav-item.active .nav-num { color: var(--sage); }
    .nav-item .nav-dot {
      width: 4px;
      height: 4px;
      border-radius: 50%;
      background: var(--sage);
      margin-left: auto;
      display: none;
    }
    .nav-item.active .nav-dot { display: block; }

    .sidebar-footer {
      padding: 12px 16px;
      border-top: 1px solid var(--border-subtle);
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11.5px;
      color: var(--text-secondary);
    }

    /* Main Column */
    .main-col {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      padding-bottom: 84px;
    }

    .topbar {
      height: var(--header-h);
      position: sticky;
      top: 0;
      z-index: 30;
      background: var(--bg-glass);
      backdrop-filter: blur(18px);
      border-bottom: 1px solid var(--border-subtle);
      padding: 0 28px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }

    .topbar-left {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .mobile-menu-btn {
      display: none;
      width: 36px;
      height: 36px;
      border-radius: 50%;
      border: 1px solid var(--border-subtle);
      background: var(--bg-surface);
      align-items: center;
      justify-content: center;
    }

    .breadcrumb {
      font-size: 12px;
      color: var(--text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .breadcrumb span { color: var(--sage); font-weight: 500; }

    .topbar-right {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .icon-circle {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      border: 1px solid var(--border-subtle);
      background: var(--bg-surface);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: var(--text-secondary);
      transition: all 0.15s ease;
      position: relative;
      flex-shrink: 0;
    }
    .icon-circle:hover {
      border-color: var(--border-active);
      color: var(--text-primary);
    }
    .icon-circle.sage-ring {
      border-color: var(--border-active);
      color: var(--sage);
      font-weight: 600;
      font-size: 13px;
    }
    .badge-dot {
      position: absolute;
      top: 7px;
      right: 8px;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--sage);
    }

    /* Page Container */
    .page-wrap {
      max-width: 1260px;
      width: 100%;
      margin: 0 auto;
      padding: 28px;
    }

    .page-header {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 24px;
    }
    .eyebrow {
      font-size: 13px;
      font-weight: 500;
      color: var(--sage);
      margin-bottom: 6px;
    }
    .page-title {
      font-size: 28px;
      font-weight: 500;
      letter-spacing: -0.02em;
      line-height: 1.18;
      color: var(--text-primary);
    }
    .page-subtitle {
      font-size: 13.5px;
      color: var(--text-secondary);
      margin-top: 6px;
      max-width: 640px;
    }

    /* Cards & Surfaces */
    .card {
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--r-card);
      padding: 22px;
      transition: border-color 0.2s ease;
    }
    .card-tight { padding: 16px 18px; }
    .card-glow {
      border-color: rgba(166, 201, 101, 0.25);
      box-shadow: 0 0 36px rgba(166, 201, 101, 0.06);
    }
    .nested-card {
      background: var(--bg-elevated);
      border: 1px solid var(--border-subtle);
      border-radius: var(--r-nested);
      padding: 14px 16px;
      transition: all 0.15s ease;
    }
    .nested-card.interactive:hover {
      border-color: var(--border-active);
      transform: translateY(-1px);
    }

    /* Grids */
    .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; }
    .grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
    .grid-hero { display: grid; grid-template-columns: 1.08fr 0.92fr; gap: 20px; align-items: start; }
    .grid-split { display: grid; grid-template-columns: 340px 1fr; gap: 20px; align-items: start; }
    .stack { display: flex; flex-direction: column; gap: 14px; }
    .row { display: flex; align-items: center; gap: 12px; }
    .row-between { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }

    /* Split Metric Card (Exact VITA Reference) */
    .split-score-card {
      display: grid;
      grid-template-columns: auto 1px 1fr;
      align-items: center;
      gap: 20px;
    }
    .split-score-val {
      font-size: 46px;
      font-weight: 400;
      line-height: 1;
      color: var(--sage);
      letter-spacing: -0.03em;
    }
    .split-divider {
      width: 1px;
      height: 52px;
      background: var(--border-subtle);
    }

    /* Buttons */
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 10px 18px;
      border-radius: var(--r-pill);
      font-size: 13px;
      font-weight: 500;
      transition: all 0.15s ease;
      white-space: nowrap;
    }
    .btn-sm { padding: 7px 13px; font-size: 12px; }
    .btn-primary {
      background: var(--sage);
      color: #0b0d0a;
      font-weight: 600;
    }
    .btn-primary:hover { background: var(--sage-bright); box-shadow: var(--sage-glow); }
    .btn-secondary {
      background: var(--bg-elevated);
      border: 1px solid rgba(255, 255, 255, 0.12);
      color: var(--text-primary);
    }
    .btn-secondary:hover { border-color: var(--border-active); }
    .btn-danger {
      background: var(--critical-soft);
      border: 1px solid rgba(209, 123, 114, 0.35);
      color: var(--critical);
    }
    .btn-ghost { color: var(--sage); padding: 6px 10px; }
    .btn-ghost:hover { background: var(--sage-soft); }
    .btn:disabled { opacity: 0.4; cursor: not-allowed; }

    /* Form Controls */
    .field { display: flex; flex-direction: column; gap: 6px; }
    .label {
      font-size: 11.5px;
      font-weight: 500;
      color: var(--text-secondary);
      letter-spacing: 0.02em;
    }
    .input, .select, .textarea {
      width: 100%;
      background: var(--bg-input);
      border: 1px solid rgba(255, 255, 255, 0.10);
      border-radius: var(--r-input);
      padding: 10px 13px;
      font-size: 13px;
      color: var(--text-primary);
      outline: none;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .input:focus, .select:focus, .textarea:focus {
      border-color: var(--sage);
      box-shadow: 0 0 0 3px rgba(166, 201, 101, 0.14);
    }
    .textarea { min-height: 88px; resize: vertical; }

    /* Pills & Badges */
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: var(--r-pill);
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.02em;
      border: 1px solid transparent;
    }
    .pill-sage { background: var(--sage-soft); color: var(--sage); border-color: rgba(166,201,101,0.25); }
    .pill-upcoming { background: var(--upcoming-soft); color: var(--upcoming); border-color: rgba(143,168,184,0.25); }
    .pill-warning { background: var(--warning-soft); color: var(--warning); border-color: rgba(212,180,106,0.25); }
    .pill-critical { background: var(--critical-soft); color: var(--critical); border-color: rgba(209,123,114,0.28); }
    .pill-muted { background: rgba(255,255,255,0.05); color: var(--text-secondary); border-color: var(--border-subtle); }

    .chip-bar { display: flex; flex-wrap: wrap; gap: 8px; }
    .chip {
      padding: 7px 14px;
      border-radius: var(--r-pill);
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      color: var(--text-secondary);
      font-size: 12px;
      font-weight: 500;
    }
    .chip.active {
      background: var(--sage-soft);
      border-color: var(--border-active);
      color: var(--sage);
    }

    /* Tables */
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; min-width: 580px; }
    th {
      text-align: left;
      font-size: 10.5px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--text-muted);
      padding: 10px 12px;
      border-bottom: 1px solid var(--border-subtle);
      font-weight: 600;
    }
    td {
      padding: 13px 12px;
      font-size: 13px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.05);
      color: var(--text-primary);
      vertical-align: middle;
    }
    tr:hover td { background: rgba(255, 255, 255, 0.02); }
    tr:last-child td { border-bottom: none; }

    /* Orbital Biometric Visualization (VITA Signature) */
    .orbital-stage {
      position: relative;
      min-height: 410px;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      background:
        radial-gradient(circle at 50% 48%, rgba(166, 201, 101, 0.12) 0%, rgba(21, 24, 19, 0.96) 66%);
    }
    .orbital-node {
      position: absolute;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 6px;
      cursor: pointer;
      transition: transform 0.2s ease;
      z-index: 3;
    }
    .orbital-node:hover { transform: scale(1.04); }
    .orbital-ring {
      width: 48px;
      height: 48px;
      border-radius: 50%;
      background: rgba(18, 21, 16, 0.92);
      border: 1px solid rgba(255, 255, 255, 0.14);
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--text-secondary);
      transition: all 0.2s ease;
    }
    .orbital-node.active .orbital-ring {
      width: 66px;
      height: 66px;
      border: 1.5px solid var(--sage);
      color: var(--sage);
      background: rgba(166, 201, 101, 0.14);
      box-shadow: 0 0 30px rgba(166, 201, 101, 0.34), inset 0 0 14px rgba(166, 201, 101, 0.20);
    }
    .orbital-label {
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--text-secondary);
    }
    .orbital-node.active .orbital-label { color: var(--text-primary); }
    .orbital-val { font-size: 13px; font-weight: 500; color: var(--sage); }
    .orbital-node.active .orbital-val { font-size: 18px; font-weight: 600; }

    /* Medical Notice Banner */
    .notice-banner {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 13px 16px;
      border-radius: var(--r-nested);
      background: var(--bg-elevated);
      border: 1px solid rgba(166, 201, 101, 0.22);
      font-size: 12.5px;
      color: var(--text-secondary);
    }
    .notice-banner.warning { border-color: rgba(212, 180, 106, 0.32); }
    .notice-banner.critical { border-color: rgba(209, 123, 114, 0.38); background: var(--critical-soft); }

    /* Toggle Switch */
    .switch {
      width: 42px;
      height: 24px;
      border-radius: 999px;
      background: rgba(255,255,255,0.12);
      position: relative;
      transition: background 0.2s ease;
      flex-shrink: 0;
    }
    .switch::after {
      content: "";
      position: absolute;
      top: 3px;
      left: 3px;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: var(--text-primary);
      transition: transform 0.2s ease;
    }
    .switch.on { background: var(--sage); }
    .switch.on::after { transform: translateX(18px); background: #0b0d0a; }

    /* Auth Shell */
    .auth-wrap {
      max-width: 460px;
      margin: 24px auto;
      position: relative;
    }

    /* Timeline */
    .timeline {
      position: relative;
      padding-left: 28px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .timeline::before {
      content: "";
      position: absolute;
      left: 10px;
      top: 6px;
      bottom: 6px;
      width: 1px;
      background: var(--border-subtle);
    }
    .timeline-node {
      position: relative;
    }
    .timeline-dot {
      position: absolute;
      left: -24px;
      top: 16px;
      width: 13px;
      height: 13px;
      border-radius: 50%;
      background: var(--bg-canvas);
      border: 2px solid var(--sage);
    }

    /* Heatmap */
    .heatmap-grid {
      display: grid;
      grid-template-columns: repeat(15, 1fr);
      gap: 6px;
    }
    .heat-cell {
      aspect-ratio: 1;
      border-radius: 5px;
      border: 1px solid rgba(255,255,255,0.05);
    }

    /* Calendar Grid */
    .cal-grid {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 8px;
    }
    .cal-day {
      min-height: 92px;
      background: var(--bg-elevated);
      border: 1px solid var(--border-subtle);
      border-radius: 12px;
      padding: 8px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .cal-day.today { border-color: var(--sage); background: rgba(166, 201, 101, 0.06); }

    /* Progress Bar */
    .progress-track {
      height: 6px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      overflow: hidden;
    }
    .progress-fill {
      height: 100%;
      border-radius: 999px;
      background: var(--sage);
    }

    /* Mobile Bottom Dock (Mirrors VITA Reference) */
    .mobile-dock {
      display: none;
      position: fixed;
      bottom: 0;
      left: 0;
      right: 0;
      z-index: 45;
      background: var(--bg-glass);
      backdrop-filter: blur(18px);
      border-top: 1px solid var(--border-subtle);
      padding: 8px 16px 12px;
      justify-content: space-around;
    }
    .dock-btn {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      font-size: 10.5px;
      color: var(--text-muted);
    }
    .dock-btn.active { color: var(--sage); }
    .dock-dot {
      width: 4px;
      height: 4px;
      border-radius: 50%;
      background: var(--sage);
      opacity: 0;
    }
    .dock-btn.active .dock-dot { opacity: 1; }

    /* Modal & Toast */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(5, 7, 5, 0.78);
      backdrop-filter: blur(8px);
      z-index: 60;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .modal-backdrop.open { display: flex; }
    .modal-box {
      max-width: 460px;
      width: 100%;
      background: var(--bg-surface);
      border: 1px solid var(--border-active);
      border-radius: var(--r-card);
      padding: 24px;
    }

    .toast {
      position: fixed;
      bottom: 84px;
      right: 24px;
      z-index: 70;
      background: var(--bg-elevated);
      border: 1px solid var(--border-active);
      border-radius: 14px;
      padding: 12px 16px;
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 13px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
      opacity: 0;
      pointer-events: none;
      transform: translateY(10px);
      transition: all 0.2s ease;
    }
    .toast.show { opacity: 1; transform: translateY(0); }

    /* Responsive Breakpoints */
    @media (max-width: 1080px) {
      .grid-hero, .grid-split, .grid-4 { grid-template-columns: 1fr; }
      .grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 820px) {
      .sidebar {
        position: fixed;
        left: 0;
        top: 0;
        transform: translateX(-100%);
      }
      .sidebar.open { transform: translateX(0); }
      .mobile-menu-btn { display: inline-flex; }
      .mobile-dock { display: flex; }
      .page-wrap { padding: 18px 16px; }
      .topbar { padding: 0 16px; }
      .grid-2, .grid-3 { grid-template-columns: 1fr; }
      .cal-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .split-score-card { grid-template-columns: 1fr; gap: 12px; }
      .split-divider { width: 100%; height: 1px; }
    }
  </style>
</head>
<body>
  <div class="app-shell">
    <!-- Left Sidebar -->
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-brand">
        <div class="wordmark">
          <span>RANGER MED-CORE</span>
          <span class="pill pill-sage" style="font-size:9px;padding:2px 7px;" id="activeRoleBadge">RANGER</span>
        </div>
        <div class="role-tabs" id="roleTabs">
          <button class="role-tab" data-role="auth">Auth</button>
          <button class="role-tab active" data-role="ranger">Ranger</button>
          <button class="role-tab" data-role="doctor">Doctor</button>
          <button class="role-tab" data-role="admin">Admin</button>
        </div>
      </div>

      <div class="sidebar-search">
        <input class="input" id="navFilterInput" placeholder="Filter 49 screens..." style="padding:8px 11px;font-size:12px;" />
      </div>

      <nav class="nav-scroll" id="sidebarNav"></nav>

      <div class="sidebar-footer">
        <span>49/49 Screens Active</span>
        <button class="btn-ghost btn-sm" onclick="go(1)">Sign Out</button>
      </div>
    </aside>

    <!-- Main Column -->
    <div class="main-col">
      <header class="topbar">
        <div class="topbar-left">
          <button class="mobile-menu-btn" onclick="toggleSidebar()" aria-label="Menu">
            <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
          </button>
          <div class="breadcrumb" id="breadcrumb">RANGER MED-CORE / <span>Command Center</span></div>
        </div>
        <div class="topbar-right">
          <button class="btn btn-secondary btn-sm" onclick="go(16)" title="AI Health Assistant">
            <svg width="14" height="14" fill="none" stroke="#a6c965" stroke-width="1.8" viewBox="0 0 24 24"><path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/></svg>
            AI Assistant
          </button>
          <button class="icon-circle" onclick="go(31)" title="Notifications Center">
            <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
            <span class="badge-dot"></span>
          </button>
          <button class="icon-circle sage-ring" onclick="go(33)" title="Profile" id="topAvatar">D</button>
        </div>
      </header>

      <main class="page-wrap" id="pageRoot"></main>
    </div>
  </div>

  <!-- Mobile Bottom Navigation (Mirrors VITA Reference) -->
  <nav class="mobile-dock" id="mobileDock">
    <button class="dock-btn active" onclick="go(6)">
      <svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 24 24"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>
      <span>Home</span><span class="dock-dot"></span>
    </button>
    <button class="dock-btn" onclick="go(11)">
      <svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 24 24"><path d="M12 20V10M18 20V4M6 20v-4"/></svg>
      <span>Doses</span><span class="dock-dot"></span>
    </button>
    <button class="dock-btn" onclick="go(16)">
      <svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 24 24"><path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/></svg>
      <span>AI</span><span class="dock-dot"></span>
    </button>
    <button class="dock-btn" onclick="go(33)">
      <svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.8-3.6 5-5 8-5s6.2 1.4 8 5"/></svg>
      <span>Profile</span><span class="dock-dot"></span>
    </button>
  </nav>

  <!-- Global Confirmation / Detail Modal -->
  <div class="modal-backdrop" id="modalBackdrop" onclick="if(event.target===this) closeModal()">
    <div class="modal-box" id="modalBox"></div>
  </div>

  <!-- Toast -->
  <div class="toast" id="toast">
    <span class="pill pill-sage" style="padding:2px 8px;">OK</span>
    <span id="toastText">Action completed</span>
  </div>

  <script>
    // =========================================================================
    // 1. NAVIGATION CATALOGUE — ALL 49 SCREENS (SECTIONS A–H)
    // =========================================================================
    const SCREEN_GROUPS = [
      {
        id: 'A', role: 'auth', label: 'A. Authentication',
        items: [
          { id: 1, title: 'Login' },
          { id: 2, title: 'Ranger Registration' },
          { id: 3, title: 'Doctor Registration' },
          { id: 4, title: 'Forgot Password' },
          { id: 5, title: 'Reset Password' }
        ]
      },
      {
        id: 'B', role: 'ranger', label: 'B. Ranger Health & Doses',
        items: [
          { id: 6, title: 'Ranger Command Center' },
          { id: 7, title: 'Power Capsules Listing' },
          { id: 8, title: 'Add Power Capsule' },
          { id: 9, title: 'Edit Power Capsule' },
          { id: 10, title: 'Power Capsule Details' },
          { id: 11, title: 'Dose Tracker (Daily)' },
          { id: 12, title: 'Dose History' },
          { id: 13, title: 'Health Timeline' },
          { id: 14, title: 'Symptom Logging' },
          { id: 15, title: 'Symptom Checker & Results' }
        ]
      },
      {
        id: 'C', role: 'ranger', label: 'C. AI & Intelligence',
        items: [
          { id: 16, title: 'AI Health Assistant Chat' },
          { id: 17, title: 'Capsule Explanation View' },
          { id: 18, title: 'Missed-Dose Prediction' },
          { id: 19, title: 'Weekly Health Insights' },
          { id: 20, title: 'Symptom Trends & Routines' }
        ]
      },
      {
        id: 'D', role: 'ranger', label: 'D. Doctors & Appointments',
        items: [
          { id: 21, title: 'Doctor Directory' },
          { id: 22, title: 'Doctor Profile' },
          { id: 23, title: 'Doctor Availability' },
          { id: 24, title: 'Appointment Booking' },
          { id: 25, title: 'Appointment Details' },
          { id: 26, title: 'Appointment History' }
        ]
      },
      {
        id: 'E', role: 'ranger', label: 'E. Hospitals & Calendar',
        items: [
          { id: 27, title: 'Nearby Hospitals' },
          { id: 28, title: 'Interactive Hospital Map' },
          { id: 29, title: 'Morphin Grid Calendar' },
          { id: 30, title: 'Calendar Sync Settings' }
        ]
      },
      {
        id: 'F', role: 'ranger', label: 'F. Notifications & Privacy',
        items: [
          { id: 31, title: 'Notifications Center' },
          { id: 32, title: 'Reminder Preferences' },
          { id: 33, title: 'Ranger Profile' },
          { id: 34, title: 'General Settings' },
          { id: 35, title: 'Privacy & Consent Settings' },
          { id: 36, title: 'Doctor Access & Care Grants' }
        ]
      },
      {
        id: 'G', role: 'doctor', label: 'G. Doctor Workspace',
        items: [
          { id: 37, title: 'Doctor Dashboard' },
          { id: 38, title: 'Doctor Profile Mgmt' },
          { id: 39, title: 'Doctor Availability Mgmt' },
          { id: 40, title: 'Doctor Appointments' },
          { id: 41, title: 'Ranger Patient List' },
          { id: 42, title: 'Ranger Health Summary' },
          { id: 43, title: 'Shared Symptoms & Meds' },
          { id: 44, title: 'Appointment Notes' }
        ]
      },
      {
        id: 'H', role: 'admin', label: 'H. Health Admin Workspace',
        items: [
          { id: 45, title: 'Health Admin Dashboard' },
          { id: 46, title: 'User Management' },
          { id: 47, title: 'Doctor Verification' },
          { id: 48, title: 'System & Job Health' },
          { id: 49, title: 'Audit Logs' }
        ]
      }
    ];

    // =========================================================================
    // 2. LIVE APPLICATION STATE
    // =========================================================================
    const state = {
      screen: 6,
      roleFilter: 'all',
      activeNode: 'recovery',
      selectedCapsuleId: 1,
      selectedDoctorId: 1,
      selectedHospitalId: 1,
      selectedSlot: '16:30',
      symptomSeverity: 4,
      symptomStep: 1,
      checkerDone: false,
      calView: 'Month',
      notifTab: 'All',
      verifyTab: 'Pending',
      selectedVerifyId: 1,
      grantBookingConsent: false,
      capsules: [
        { id: 1, name: 'Morphin-D3 Complex', dose: '2000 IU', form: 'Capsule', freq: 'Daily • 08:00', status: 'Active', adherence: 96, supply: 22, instruction: 'Take after breakfast', purpose: 'Supports bone density, immune balance, and neuromuscular recovery.' },
        { id: 2, name: 'AeroCore Magnesium Glycinate', dose: '400 mg', form: 'Tablet', freq: 'Daily • 21:30', status: 'Active', adherence: 89, supply: 14, instruction: 'Take 30m before sleep', purpose: 'Aids deep sleep architecture and reduces post-mission muscle tension.' },
        { id: 3, name: 'CardioShield Omega-3', dose: '1000 mg', form: 'Softgel', freq: 'Twice Daily • 08:00, 20:00', status: 'Active', adherence: 92, supply: 4, instruction: 'Take with meals', purpose: 'Maintains cardiovascular resilience and inflammatory equilibrium.' },
        { id: 4, name: 'Lumina Electrolyte Matrix', dose: '1 Sachet', form: 'Liquid', freq: 'As Needed', status: 'Paused', adherence: 78, supply: 12, instruction: 'Dissolve in 500ml water', purpose: 'Restores hydration balance during high-stress exertion.' }
      ],
      doses: [
        { id: 101, capId: 1, name: 'Morphin-D3 Complex', dose: '2000 IU', period: 'Morning', time: '08:00', status: 'Taken', actual: '08:04' },
        { id: 102, capId: 3, name: 'CardioShield Omega-3', dose: '1000 mg', period: 'Morning', time: '08:00', status: 'Taken', actual: '08:04' },
        { id: 103, capId: 3, name: 'CardioShield Omega-3', dose: '1000 mg', period: 'Afternoon', time: '14:00', status: 'Missed', actual: '—' },
        { id: 104, capId: 3, name: 'CardioShield Omega-3', dose: '1000 mg', period: 'Evening', time: '20:00', status: 'Upcoming', actual: '—' },
        { id: 105, capId: 2, name: 'AeroCore Magnesium Glycinate', dose: '400 mg', period: 'Bedtime', time: '21:30', status: 'Upcoming', actual: '—' }
      ],
      symptoms: [
        { id: 1, date: 'Today, 09:40', name: 'Mild Fatigue', region: 'General / Systemic', severity: 3, duration: '2 hours', note: 'Felt sluggish after morning briefing' },
        { id: 2, date: 'Nov 29, 18:15', name: 'Tension Headache', region: 'Head & Neck', severity: 5, duration: '4 hours', note: 'Subsided after hydration and rest' },
        { id: 3, date: 'Nov 27, 22:00', name: 'Shoulder Stiffness', region: 'Upper Torso', severity: 4, duration: '1 day', note: 'Post-training strain' }
      ],
      chatMessages: [
        { from: 'ai', text: 'Good morning, David. Your 7-day dose adherence is 91% and recovery is trending upward. How can I assist you with your Power Capsules or symptom logs today?' },
        { from: 'user', text: 'Why is my evening Magnesium dose important for my recovery score?' },
        { from: 'ai', text: 'Your logged sleep duration averaged 7h 42m on nights you took AeroCore Magnesium Glycinate on schedule, compared to 6h 25m when skipped. Note: This insight reflects your personal tracking patterns and is not a medical diagnosis.' }
      ],
      doctors: [
        { id: 1, name: 'Dr. Elena Rostova, MD', spec: 'Internal & Preventive Medicine', hosp: 'Apollo Command Medical Center', exp: '14 yrs', rating: '4.9', next: 'Today 16:30', mode: 'Video & In-Person', verified: true },
        { id: 2, name: 'Dr. Vikram Sethi, DM', spec: 'Cardiology & Biometrics', hosp: 'Morphin Ridge Heart Institute', exp: '18 yrs', rating: '4.8', next: 'Tomorrow 10:00', mode: 'In-Person', verified: true },
        { id: 3, name: 'Dr. Maya Lin, MD', spec: 'Sleep & Neuro-Recovery', hosp: 'Aura Integrative Clinic', exp: '11 yrs', rating: '4.9', next: 'Dec 03, 14:15', mode: 'Video Telehealth', verified: true }
      ],
      careGrants: [
        { id: 1, docId: 1, doc: 'Dr. Elena Rostova, MD', spec: 'Internal Medicine', scopes: ['Power Capsules', 'Symptom Logs', 'Timeline'], expires: 'Dec 18, 2026', lastAccess: 'Today, 10:12', active: true },
        { id: 2, docId: 2, doc: 'Dr. Vikram Sethi, DM', spec: 'Cardiology', scopes: ['Power Capsules', 'Adherence Score'], expires: 'Dec 05, 2026', lastAccess: 'Nov 26, 15:40', active: true }
      ],
      hospitals: [
        { id: 1, name: 'Apollo Command Medical Center', dist: '2.4 km', eta: '7 min', er: 'Open 24/7 • Trauma Level I', tags: ['Emergency', 'Cardiology', 'Imaging'], phone: '+91 11 4002 8800', x: 46, y: 40 },
        { id: 2, name: 'Morphin Ridge Heart Institute', dist: '4.8 km', eta: '13 min', er: 'Open 24/7 • Cardiac Care', tags: ['Cardiac ICU', 'Tele-Triage'], phone: '+91 11 4099 1200', x: 70, y: 32 },
        { id: 3, name: 'Aura General & Urgent Care', dist: '6.1 km', eta: '18 min', er: 'Urgent Care until 23:00', tags: ['General Medicine', 'Diagnostics'], phone: '+91 11 4120 5500', x: 26, y: 66 }
      ],
      verifyQueue: [
        { id: 1, name: 'Dr. Arjun Kulkarni, MD', spec: 'Pulmonology', license: 'MCI-2019-482910', board: 'National Medical Commission', hospital: 'Fortis Biometric Wing', submitted: '2h ago', status: 'Pending' },
        { id: 2, name: 'Dr. Sarah Al-Mansoor, MD', spec: 'Endocrinology', license: 'NMC-2016-119042', board: 'Delhi Medical Council', hospital: 'Max Care Network', submitted: '1d ago', status: 'Pending' },
        { id: 3, name: 'Dr. Elena Rostova, MD', spec: 'Internal Medicine', license: 'NMC-2012-884210', board: 'National Medical Commission', hospital: 'Apollo Command Center', submitted: 'Nov 14', status: 'Approved' }
      ],
      auditLogs: [
        { ts: '2026-12-01 11:42:08', actor: 'dr_rostova (Doctor)', action: 'RECORD_ACCESSED', target: 'ranger_david (Grant #1)', outcome: 'Success', meta: '{"scope":"Power Capsules, Symptoms","ip":"10.24.8.19"}' },
        { ts: '2026-12-01 10:15:44', actor: 'ranger_david (Ranger)', action: 'CARE_GRANT_UPDATED', target: 'dr_sethi', outcome: 'Success', meta: '{"scopes":["Power Capsules","Adherence"],"ttl":"7d"}' },
        { ts: '2026-12-01 09:03:11', actor: 'admin_kiran (Admin)', action: 'DOCTOR_VERIFIED', target: 'dr_lin', outcome: 'Success', meta: '{"license":"NMC-2015-30291"}' },
        { ts: '2026-12-01 07:51:22', actor: 'unknown_client', action: 'LOGIN_FAILED', target: 'ranger_david', outcome: 'Denied', meta: '{"reason":"invalid_otp","attempts":2}' }
      ]
    };

    // =========================================================================
    // 3. UI HELPERS & COMPONENT FACTORIES
    // =========================================================================
    const iconSvg = (d, size = 16, color = 'currentColor') =>
      `<svg width="${size}" height="${size}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24">${d}</svg>`;

    const ICONS = {
      sparkle: '<path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/>',
      arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
      pill: '<path d="M10.5 20.5L20.5 10.5a4.95 4.95 0 1 0-7-7L3.5 13.5a4.95 4.95 0 1 0 7 7z"/><path d="M8.5 8.5l7 7"/>',
      check: '<path d="M20 6L9 17l-5-5"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>',
      shield: '<path d="M12 2l7 4v6c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z"/>',
      moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
      pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
      leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
      lotus: '<path d="M12 21c4-2 7-6 7-10-3 0-5 2-7 5-2-3-4-5-7-5 0 4 3 8 7 10z"/><path d="M12 16c2-4 2-8 0-12-2 4-2 8 0 12z"/>',
      run: '<circle cx="14" cy="5" r="2"/><path d="M10 10l3-1 3 3 3 1M8 21l3-6 3 2 1 4M7 13l3-3"/>',
      user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1.8-3.6 5-5 8-5s6.2 1.4 8 5"/>',
      cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
      map: '<path d="M12 21s-6-5.686-6-10a6 6 0 1 1 12 0c0 4.314-6 10-6 10z"/><circle cx="12" cy="11" r="2"/>',
      lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'
    };

    const disclaimerBanner = (text = 'Informational guidance only — RANGER MED-CORE AI does not diagnose medical conditions or replace a licensed physician.') => `
      <div class="notice-banner" style="margin-top:16px;">
        <div class="icon-circle" style="width:30px;height:30px;border-color:rgba(166,201,101,0.35);color:var(--sage);">${iconSvg(ICONS.shield, 14)}</div>
        <div><strong style="color:var(--text-primary);">Clinical Safety Notice:</strong> ${text}</div>
      </div>`;

    const headerHtml = (eyebrow, title, subtitle = '', rightHtml = '') => `
      <div class="page-header">
        <div>
          <div class="eyebrow">${eyebrow}</div>
          <h1 class="page-title">${title}</h1>
          ${subtitle ? `<p class="page-subtitle">${subtitle}</p>` : ''}
        </div>
        ${rightHtml ? `<div class="row">${rightHtml}</div>` : ''}
      </div>`;

    const statusPill = (status) => {
      const map = {
        Taken: 'pill-sage', Active: 'pill-sage', Approved: 'pill-sage', Confirmed: 'pill-sage', Completed: 'pill-sage', Success: 'pill-sage', Healthy: 'pill-sage',
        Upcoming: 'pill-upcoming', Scheduled: 'pill-upcoming', Info: 'pill-upcoming',
        Skipped: 'pill-warning', Paused: 'pill-warning', Pending: 'pill-warning', Moderate: 'pill-warning',
        Missed: 'pill-critical', Critical: 'pill-critical', Cancelled: 'pill-critical', Denied: 'pill-critical', Revoked: 'pill-critical'
      };
      return `<span class="pill ${map[status] || 'pill-muted'}">${status}</span>`;
    };

    const areaChartSvg = (points = [76, 80, 79, 84, 86, 89, 87], labels = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'], h = 150) => {
      const w = 480;
      const min = Math.min(...points) - 8;
      const max = Math.max(...points) + 6;
      const coords = points.map((v, i) => {
        const x = 24 + (i * (w - 48)) / (points.length - 1);
        const y = h - 26 - ((v - min) / (max - min || 1)) * (h - 46);
        return [x, y, v];
      });
      const line = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c[0].toFixed(1)},${c[1].toFixed(1)}`).join(' ');
      const area = `${line} L${coords[coords.length-1][0]},${h-24} L${coords[0][0]},${h-24} Z`;
      return `
        <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:${h}px;overflow:visible;">
          <defs>
            <linearGradient id="sageAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#a6c965" stop-opacity="0.28"/>
              <stop offset="100%" stop-color="#a6c965" stop-opacity="0"/>
            </linearGradient>
          </defs>
          <line x1="20" y1="${h-24}" x2="${w-20}" y2="${h-24}" stroke="rgba(255,255,255,0.08)" stroke-dasharray="4 4"/>
          <line x1="20" y1="${(h-24)/2}" x2="${w-20}" y2="${(h-24)/2}" stroke="rgba(255,255,255,0.05)" stroke-dasharray="4 4"/>
          <path d="${area}" fill="url(#sageAreaGrad)"/>
          <path d="${line}" fill="none" stroke="#a6c965" stroke-width="2.2"/>
          ${coords.map((c, i) => `
            <circle cx="${c[0]}" cy="${c[1]}" r="3.5" fill="#0b0d0a" stroke="#a6c965" stroke-width="2"/>
            <text x="${c[0]}" y="${h-6}" text-anchor="middle" fill="#686f64" font-size="10">${labels[i] || ''}</text>
          `).join('')}
        </svg>`;
    };

    const orbitalHeroSvg = () => {
      const nodes = {
        sleep: { label: 'SLEEP', val: '7h 42m', desc: 'Deep sleep improved by +18m over baseline.', icon: ICONS.moon, style: 'top:54px;left:22px;' },
        recovery: { label: 'RECOVERY', val: '82%', desc: 'Your body is responding well to improved sleep quality.', icon: ICONS.pulse, style: 'top:36px;right:20px;' },
        activity: { label: 'ACTIVITY', val: '74%', desc: 'Consistent moderate movement logged today.', icon: ICONS.run, style: 'bottom:62px;left:22px;' },
        stress: { label: 'STRESS', val: '28%', desc: 'Autonomic stress load remains low and balanced.', icon: ICONS.lotus, style: 'bottom:62px;right:26px;' },
        nutrition: { label: 'ADHERENCE', val: '91%', desc: 'Power Capsules taken consistently within window.', icon: ICONS.leaf, style: 'bottom:12px;left:50%;transform:translateX(-50%);' }
      };
      const active = nodes[state.activeNode] || nodes.recovery;
      return `
        <div class="card orbital-stage">
          <svg viewBox="0 0 420 380" style="width:100%;max-width:420px;height:360px;opacity:0.95;">
            <defs>
              <radialGradient id="bodyGlow" cx="50%" cy="42%" r="50%">
                <stop offset="0%" stop-color="#a6c965" stop-opacity="0.22"/>
                <stop offset="100%" stop-color="#a6c965" stop-opacity="0"/>
              </radialGradient>
            </defs>
            <!-- Dotted Orbital Rings -->
            <ellipse cx="210" cy="185" rx="145" ry="135" fill="none" stroke="rgba(166,201,101,0.18)" stroke-dasharray="2 5"/>
            <line x1="88" y1="110" x2="180" y2="140" stroke="rgba(166,201,101,0.18)" stroke-dasharray="2 4"/>
            <line x1="322" y1="100" x2="232" y2="140" stroke="rgba(166,201,101,0.34)"/>
            <line x1="90" y1="255" x2="185" y2="215" stroke="rgba(166,201,101,0.16)" stroke-dasharray="2 4"/>
            <line x1="320" y1="255" x2="235" y2="215" stroke="rgba(166,201,101,0.16)" stroke-dasharray="2 4"/>
            <circle cx="210" cy="165" r="95" fill="url(#bodyGlow)"/>
            <!-- Anatomical Silhouette -->
            <g fill="rgba(220,228,214,0.16)" stroke="rgba(242,244,239,0.28)" stroke-width="1.2">
              <circle cx="210" cy="74" r="18"/>
              <path d="M198 95 C176 100 165 114 162 135 L150 198 L163 202 L175 148 L182 200 L180 296 L196 296 L206 218 L214 218 L224 296 L240 296 L238 200 L245 148 L257 202 L270 198 L258 135 C255 114 244 100 222 95 Z"/>
            </g>
            <!-- Biometric Glow Points -->
            <circle cx="210" cy="132" r="4" fill="#a6c965" opacity="0.85"/>
            <circle cx="210" cy="175" r="3.5" fill="#a6c965" opacity="0.65"/>
            <circle cx="210" cy="74" r="3" fill="#a6c965" opacity="0.55"/>
          </svg>

          ${Object.entries(nodes).map(([k, n]) => `
            <div class="orbital-node ${state.activeNode === k ? 'active' : ''}" style="${n.style}" onclick="setNode('${k}')">
              <div class="orbital-ring">${iconSvg(n.icon, state.activeNode === k ? 24 : 18)}</div>
              <div class="orbital-label">${n.label}</div>
              <div class="orbital-val">${n.val}</div>
            </div>
          `).join('')}

          <div style="position:absolute;top:14px;left:18px;font-size:11px;color:var(--text-muted);">
            Focus: <strong style="color:var(--sage);">${active.label} (${active.val})</strong> — ${active.desc}
          </div>
        </div>`;
    };

    // =========================================================================
    // 4. ALL 49 PAGE RENDERERS (NO OMISSIONS, NO PLACEHOLDERS)
    // =========================================================================
    const PAGES = {
      // --- SECTION A: AUTHENTICATION (1–5) ---
      1: () => `
        <div class="auth-wrap">
          <div class="card card-glow">
            <div class="row-between" style="margin-bottom:20px;">
              <span class="wordmark">RANGER MED-CORE</span>
              <span class="pill pill-sage">Encrypted Auth</span>
            </div>
            <div class="eyebrow">Command Terminal Access</div>
            <h1 class="page-title" style="font-size:24px;">Sign in to your workspace</h1>
            <p class="page-subtitle" style="margin-bottom:18px;">Select your clinical role and authenticate securely.</p>
            <div class="chip-bar" style="margin-bottom:18px;">
              <button class="chip active">Ranger</button>
              <button class="chip" onclick="go(37)">Doctor</button>
              <button class="chip" onclick="go(45)">Health Admin</button>
            </div>
            <div class="stack">
              <div class="field"><label class="label">Email or Ranger ID</label><input class="input" value="david.mercer@morphin.med" /></div>
              <div class="field"><label class="label">Password</label><input class="input" type="password" value="••••••••••••" /></div>
              <div class="row-between" style="font-size:12px;">
                <label class="row" style="gap:7px;color:var(--text-secondary);"><input type="checkbox" checked /> Keep terminal active</label>
                <button class="btn-ghost btn-sm" onclick="go(4)">Forgot password?</button>
              </div>
              <button class="btn btn-primary" style="width:100%;" onclick="go(6);notify('Signed in as Ranger David')">Enter Command Center ${iconSvg(ICONS.arrow, 15, '#0b0d0a')}</button>
            </div>
            <div class="row-between" style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border-subtle);font-size:12px;color:var(--text-secondary);">
              <button class="btn-ghost btn-sm" onclick="go(2)">Register as Ranger</button>
              <button class="btn-ghost btn-sm" onclick="go(3)">Doctor Registration</button>
            </div>
          </div>
        </div>`,

      2: () => `
        <div class="auth-wrap" style="max-width:540px;">
          <div class="card card-glow">
            <div class="row-between" style="margin-bottom:14px;">
              <span class="pill pill-sage">Step 1 of 2 • Identity &amp; Consent</span>
              <button class="btn-ghost btn-sm" onclick="go(1)">Back to Login</button>
            </div>
            <h1 class="page-title" style="font-size:24px;">Ranger Registration</h1>
            <p class="page-subtitle" style="margin-bottom:18px;">Create your personal health command profile with zero-trust Care-Grant privacy.</p>
            <div class="grid-2" style="gap:12px;">
              <div class="field"><label class="label">Full Name</label><input class="input" placeholder="e.g., David Mercer" /></div>
              <div class="field"><label class="label">Ranger Callsign (Optional)</label><input class="input" placeholder="e.g., RGR-042" /></div>
              <div class="field"><label class="label">Email Address</label><input class="input" type="email" placeholder="david@morphin.med" /></div>
              <div class="field"><label class="label">Date of Birth</label><input class="input" type="date" value="1994-06-14" /></div>
            </div>
            <div class="field" style="margin-top:12px;">
              <label class="label">Create Password</label>
              <input class="input" type="password" value="Morphin#2026!" />
              <div class="grid-4" style="gap:6px;margin-top:4px;">
                <div class="progress-track"><div class="progress-fill" style="width:100%;"></div></div>
                <div class="progress-track"><div class="progress-fill" style="width:100%;"></div></div>
                <div class="progress-track"><div class="progress-fill" style="width:100%;"></div></div>
                <div class="progress-track"><div class="progress-fill" style="width:60%;"></div></div>
              </div>
              <span style="font-size:11px;color:var(--sage);">Strong password — includes symbol &amp; number</span>
            </div>
            <div class="nested-card" style="margin-top:14px;font-size:12px;color:var(--text-secondary);">
              <label class="row"><input type="checkbox" checked /> I accept the Privacy Policy and understand that doctors only see data I explicitly share via Care Grants.</label>
            </div>
            <button class="btn btn-primary" style="width:100%;margin-top:16px;" onclick="go(6);notify('Ranger profile created')">Create Ranger Account</button>
          </div>
        </div>`,

      3: () => `
        <div class="auth-wrap" style="max-width:580px;">
          <div class="card card-glow">
            <div class="row-between" style="margin-bottom:14px;">
              <span class="pill pill-warning">Clinician Onboarding • Verification Required</span>
              <button class="btn-ghost btn-sm" onclick="go(1)">Back to Login</button>
            </div>
            <h1 class="page-title" style="font-size:24px;">Doctor Registration</h1>
            <p class="page-subtitle" style="margin-bottom:16px;">Licensed physicians undergo Health Admin credential review before seeing patients.</p>
            <div class="grid-2" style="gap:12px;">
              <div class="field"><label class="label">Full Clinical Name</label><input class="input" placeholder="Dr. Elena Rostova, MD" /></div>
              <div class="field"><label class="label">Primary Specialty</label><select class="select"><option>Internal Medicine</option><option>Cardiology</option><option>Pulmonology</option><option>Neurology</option></select></div>
              <div class="field"><label class="label">Medical License Number</label><input class="input" placeholder="NMC-2019-482910" /></div>
              <div class="field"><label class="label">Issuing Council / Board</label><input class="input" placeholder="National Medical Commission" /></div>
            </div>
            <div class="field" style="margin-top:12px;">
              <label class="label">Credential Document Upload (PDF / PNG)</label>
              <div class="nested-card" style="border-style:dashed;border-color:rgba(166,201,101,0.35);text-align:center;padding:20px;">
                <div style="color:var(--sage);font-weight:500;">Drop medical license &amp; hospital ID here</div>
                <div style="font-size:11.5px;color:var(--text-muted);margin-top:4px;">Max 10MB • Encrypted in transit</div>
              </div>
            </div>
            <div class="notice-banner warning" style="margin-top:14px;">Account status remains <strong>Pending Verification</strong> until approved by a Health Admin.</div>
            <button class="btn btn-primary" style="width:100%;margin-top:16px;" onclick="go(47);notify('Doctor application submitted to Verification Queue')">Submit for Verification</button>
          </div>
        </div>`,

      4: () => `
        <div class="auth-wrap">
          <div class="card card-glow">
            <div class="icon-circle sage-ring" style="width:46px;height:46px;margin-bottom:16px;">${iconSvg(ICONS.lock, 20)}</div>
            <h1 class="page-title" style="font-size:24px;">Forgot password</h1>
            <p class="page-subtitle" style="margin-bottom:18px;">Enter your registered email address and we will send a time-limited recovery link.</p>
            <div class="field"><label class="label">Email Address</label><input class="input" value="david.mercer@morphin.med" /></div>
            <button class="btn btn-primary" style="width:100%;margin-top:16px;" onclick="go(5);notify('Recovery link dispatched to d***@morphin.med')">Send Reset Link</button>
            <button class="btn btn-secondary" style="width:100%;margin-top:10px;" onclick="go(1)">Back to Login</button>
          </div>
        </div>`,

      5: () => `
        <div class="auth-wrap">
          <div class="card card-glow">
            <span class="pill pill-sage" style="margin-bottom:14px;">Token Verified</span>
            <h1 class="page-title" style="font-size:24px;">Reset password</h1>
            <p class="page-subtitle" style="margin-bottom:18px;">Choose a strong new credential for your RANGER MED-CORE account.</p>
            <div class="stack">
              <div class="field"><label class="label">New Password</label><input class="input" type="password" value="••••••••••••" /></div>
              <div class="field"><label class="label">Confirm New Password</label><input class="input" type="password" value="••••••••••••" /></div>
              <button class="btn btn-primary" style="width:100%;" onclick="go(1);notify('Password updated successfully')">Update Password &amp; Sign In</button>
            </div>
          </div>
        </div>`,

      // --- SECTION B: RANGER DASHBOARD & HEALTH MANAGEMENT (6–15) ---
      6: () => {
        const taken = state.doses.filter(d => d.status === 'Taken').length;
        const score = Math.round(78 + (taken / state.doses.length) * 14);
        return `
          ${headerHtml('Good morning, David', 'Your body is doing well today.', 'Recovery is strong. Stress is low. Keep moving.', `
            <button class="btn btn-secondary btn-sm" onclick="go(14)">+ Log Symptom</button>
            <button class="btn btn-primary btn-sm" onclick="go(11)">Open Dose Tracker</button>
          `)}
          <div class="grid-hero">
            ${orbitalHeroSvg()}
            <div class="stack">
              <div class="card split-score-card">
                <div class="split-score-val">${score}</div>
                <div class="split-divider"></div>
                <div>
                  <div style="font-weight:500;font-size:15px;">Health Score</div>
                  <div style="font-size:12.5px;color:var(--text-secondary);margin-top:4px;">You're recovering better than <strong style="color:var(--sage);">82%</strong> of your recent days.</div>
                </div>
              </div>

              <div class="card">
                <div class="row" style="margin-bottom:12px;">
                  <div class="icon-circle sage-ring">${iconSvg(ICONS.sparkle, 16)}</div>
                  <div>
                    <div style="font-size:11.5px;color:var(--sage);font-weight:500;">MED-CORE noticed</div>
                    <div style="font-size:16px;font-weight:500;">Your recovery is trending upward.</div>
                  </div>
                </div>
                <p style="font-size:12.5px;color:var(--text-secondary);margin-bottom:14px;">Better sleep over the last three nights and 91% Power Capsule consistency are helping your body recover efficiently.</p>
                <button class="nested-card interactive row-between" style="width:100%;text-align:left;" onclick="go(18)">
                  <div class="row">
                    <div class="icon-circle" style="width:32px;height:32px;">${iconSvg(ICONS.arrow, 14)}</div>
                    <div>
                      <div style="font-size:13px;font-weight:500;">Prioritize recovery &amp; evening window →</div>
                      <div style="font-size:11.5px;color:var(--text-secondary);">2 Power Capsules scheduled tonight</div>
                    </div>
                  </div>
                </button>
              </div>

              <div class="card">
                <div class="row-between" style="margin-bottom:12px;">
                  <div style="font-weight:500;">Today's Next Power Capsules</div>
                  <button class="btn-ghost btn-sm" onclick="go(11)">${taken}/${state.doses.length} taken →</button>
                </div>
                <div class="stack" style="gap:8px;">
                  ${state.doses.slice(2, 5).map(d => `
                    <div class="nested-card row-between">
                      <div>
                        <div style="font-weight:500;font-size:13px;">${d.name}</div>
                        <div style="font-size:11.5px;color:var(--text-secondary);">${d.time} • ${d.dose}</div>
                      </div>
                      <div class="row" style="gap:8px;">
                        ${statusPill(d.status)}
                        ${d.status !== 'Taken' ? `<button class="btn btn-primary btn-sm" onclick="markDose(${d.id}, 'Taken')">Take</button>` : ''}
                      </div>
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>
          </div>`;
      },

      7: () => `
        ${headerHtml('Medication Inventory', 'Power Capsules', 'Manage active regimens, dosage schedules, and supply thresholds.', `
          <button class="btn btn-primary btn-sm" onclick="go(8)">+ Add Power Capsule</button>
        `)}
        <div class="row-between" style="margin-bottom:18px;">
          <div class="chip-bar">
            <button class="chip active">All (${state.capsules.length})</button>
            <button class="chip">Active (${state.capsules.filter(c=>c.status==='Active').length})</button>
            <button class="chip">Low Supply (1)</button>
            <button class="chip">Paused</button>
          </div>
          <input class="input" placeholder="Search capsules..." style="max-width:260px;" />
        </div>
        <div class="grid-2">
          ${state.capsules.map(c => `
            <div class="card">
              <div class="row-between" style="margin-bottom:12px;">
                <div class="row">
                  <div class="icon-circle sage-ring">${iconSvg(ICONS.pill, 16)}</div>
                  <div>
                    <div style="font-weight:500;font-size:15px;">${c.name}</div>
                    <div style="font-size:12px;color:var(--text-secondary);">${c.dose} • ${c.form} • ${c.freq}</div>
                  </div>
                </div>
                ${statusPill(c.status)}
              </div>
              <div class="nested-card row-between" style="margin-bottom:14px;">
                <div><span style="font-size:11px;color:var(--text-muted);">30D ADHERENCE</span><div style="color:var(--sage);font-weight:600;font-size:16px;">${c.adherence}%</div></div>
                <div><span style="font-size:11px;color:var(--text-muted);">SUPPLY LEFT</span><div style="color:${c.supply<=5?'var(--warning)':'var(--text-primary)'};font-weight:600;font-size:16px;">${c.supply} days</div></div>
                <div><span style="font-size:11px;color:var(--text-muted);">GUIDANCE</span><div style="font-size:12px;">${c.instruction}</div></div>
              </div>
              <div class="row-between">
                <div class="row" style="gap:8px;">
                  <button class="btn btn-secondary btn-sm" onclick="state.selectedCapsuleId=${c.id};go(10)">Details</button>
                  <button class="btn btn-secondary btn-sm" onclick="state.selectedCapsuleId=${c.id};go(9)">Edit</button>
                </div>
                <button class="btn-ghost btn-sm" onclick="state.selectedCapsuleId=${c.id};go(17)">AI Explain →</button>
              </div>
            </div>
          `).join('')}
        </div>`,

      8: () => `
        ${headerHtml('Power Capsules / New', 'Add Power Capsule', 'Configure dosage, daily timing windows, and low-supply alerts.', `<button class="btn btn-secondary btn-sm" onclick="go(7)">Cancel</button>`)}
        <div class="grid-2">
          <div class="card stack">
            <div class="field"><label class="label">Medicine / Supplement Name</label><input class="input" placeholder="e.g., Iron Bisglycinate Complex" /></div>
            <div class="grid-2" style="gap:12px;">
              <div class="field"><label class="label">Dosage &amp; Unit</label><input class="input" placeholder="e.g., 25 mg" /></div>
              <div class="field"><label class="label">Form Factor</label><select class="select"><option>Capsule</option><option>Tablet</option><option>Liquid</option><option>Inhaler</option></select></div>
            </div>
            <div class="grid-2" style="gap:12px;">
              <div class="field"><label class="label">Frequency</label><select class="select"><option>Once Daily</option><option>Twice Daily</option><option>Three Times Daily</option><option>As Needed</option></select></div>
              <div class="field"><label class="label">Scheduled Times</label><input class="input" value="08:00, 20:00" /></div>
            </div>
            <div class="grid-2" style="gap:12px;">
              <div class="field"><label class="label">Current Supply (Doses)</label><input class="input" type="number" value="30" /></div>
              <div class="field"><label class="label">Low-Supply Alert At</label><input class="input" type="number" value="5" /></div>
            </div>
            <div class="field"><label class="label">Intake Instructions</label><input class="input" placeholder="Take with a full glass of water after food" /></div>
            <button class="btn btn-primary" onclick="go(7);notify('New Power Capsule added to your schedule')">Save Power Capsule</button>
          </div>
          <div class="card stack">
            <div style="font-weight:500;">Live Schedule Preview</div>
            <div class="nested-card"><div class="eyebrow">08:00 Morning</div><div>Auto-synced to Dose Tracker &amp; Morphin Grid Calendar</div></div>
            <div class="nested-card"><div class="eyebrow">20:00 Evening</div><div>Push reminder 10 minutes before window</div></div>
            ${disclaimerBanner('Always confirm dosage changes with your prescribing clinician.')}
          </div>
        </div>`,

      9: () => {
        const c = state.capsules.find(x => x.id === state.selectedCapsuleId) || state.capsules[0];
        return `
          ${headerHtml('Power Capsules / Edit', `Edit ${c.name}`, 'Updating times modifies future schedule slots without altering historical dose records.', `<button class="btn btn-secondary btn-sm" onclick="go(10)">Back to Details</button>`)}
          <div class="notice-banner warning" style="margin-bottom:18px;">Historical Dose History entries remain immutable for clinical accuracy.</div>
          <div class="card" style="max-width:680px;">
            <div class="stack">
              <div class="field"><label class="label">Medicine Name</label><input class="input" value="${c.name}" /></div>
              <div class="grid-2" style="gap:12px;">
                <div class="field"><label class="label">Dosage</label><input class="input" value="${c.dose}" /></div>
                <div class="field"><label class="label">Schedule</label><input class="input" value="${c.freq}" /></div>
              </div>
              <div class="grid-2" style="gap:12px;">
                <div class="field"><label class="label">Remaining Days Supply</label><input class="input" type="number" value="${c.supply}" /></div>
                <div class="field"><label class="label">Status</label><select class="select"><option>${c.status}</option><option>Active</option><option>Paused</option></select></div>
              </div>
              <div class="field"><label class="label">Instructions</label><input class="input" value="${c.instruction}" /></div>
              <div class="row-between">
                <button class="btn btn-danger btn-sm" onclick="confirmAction('Delete Power Capsule?', 'This archives ${c.name} and stops future reminders.', () => go(7))">Delete Capsule</button>
                <div class="row"><button class="btn btn-secondary" onclick="go(7)">Discard</button><button class="btn btn-primary" onclick="go(10);notify('Power Capsule updated')">Save Updates</button></div>
              </div>
            </div>
          </div>`;
      },

      10: () => {
        const c = state.capsules.find(x => x.id === state.selectedCapsuleId) || state.capsules[0];
        return `
          ${headerHtml('Power Capsule Details', c.name, `${c.dose} • ${c.form} • ${c.freq}`, `
            <button class="btn btn-secondary btn-sm" onclick="go(9)">Edit</button>
            <button class="btn btn-primary btn-sm" onclick="go(17)">AI Explain Capsule</button>
          `)}
          <div class="grid-2">
            <div class="card split-score-card">
              <div class="split-score-val">${c.adherence}%</div>
              <div class="split-divider"></div>
              <div>
                <div style="font-weight:500;">30-Day Adherence</div>
                <div style="font-size:12.5px;color:var(--text-secondary);margin-top:4px;">${c.supply} days remaining • ${c.instruction}</div>
              </div>
            </div>
            <div class="card">
              <div style="font-weight:500;margin-bottom:10px;">14-Day Dose Matrix</div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                ${Array.from({length:14}, (_,i) => `<span title="Day ${i+1}" style="width:18px;height:18px;border-radius:6px;background:${i===9?'var(--critical)':i===4?'var(--warning)':'var(--sage)'};opacity:0.85;"></span>`).join('')}
              </div>
              <div style="font-size:11.5px;color:var(--text-muted);margin-top:10px;">Green: Taken • Amber: Skipped • Coral: Missed</div>
            </div>
          </div>
          <div class="card" style="margin-top:18px;">
            <div style="font-weight:500;margin-bottom:8px;">Purpose &amp; Care Notes</div>
            <p style="color:var(--text-secondary);">${c.purpose}</p>
            <div class="row" style="margin-top:14px;">
              <button class="btn btn-secondary btn-sm" onclick="go(12)">View Dose History</button>
              <button class="btn btn-secondary btn-sm" onclick="go(11)">Go to Today's Schedule</button>
            </div>
          </div>`;
      },

      11: () => {
        const taken = state.doses.filter(d => d.status === 'Taken').length;
        const pct = Math.round((taken / state.doses.length) * 100);
        return `
          ${headerHtml('Daily Schedule', 'Dose Tracker', 'Clear status separation across Taken, Upcoming, Skipped, and Missed doses.', `
            <button class="btn btn-secondary btn-sm" onclick="go(12)">View Full History</button>
          `)}
          <div class="card" style="margin-bottom:18px;">
            <div class="row-between" style="margin-bottom:10px;">
              <div><strong style="color:var(--sage);font-size:18px;">${taken} of ${state.doses.length}</strong> doses completed today (${pct}%)</div>
              <div class="chip-bar">
                <button class="chip">Nov 29</button><button class="chip">Nov 30</button><button class="chip active">Today • Dec 1</button><button class="chip">Dec 2</button>
              </div>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%;"></div></div>
          </div>
          <div class="stack">
            ${state.doses.map(d => `
              <div class="card card-tight row-between" style="border-color:${d.status==='Missed'?'rgba(209,123,114,0.4)':'var(--border-subtle)'};">
                <div class="row">
                  <div class="icon-circle ${d.status==='Taken'?'sage-ring':''}" style="color:${d.status==='Missed'?'var(--critical)':d.status==='Skipped'?'var(--warning)':d.status==='Upcoming'?'var(--upcoming)':'var(--sage)'};">
                    ${iconSvg(d.status==='Taken'?ICONS.check:d.status==='Missed'?ICONS.alert:ICONS.clock, 16)}
                  </div>
                  <div>
                    <div style="font-weight:500;">${d.name} <span style="color:var(--text-secondary);font-weight:400;">• ${d.dose}</span></div>
                    <div style="font-size:12px;color:var(--text-secondary);">${d.period} • Scheduled ${d.time} ${d.actual!=='—' ? `• Logged ${d.actual}` : ''}</div>
                  </div>
                </div>
                <div class="row" style="gap:8px;">
                  ${statusPill(d.status)}
                  ${d.status !== 'Taken' ? `<button class="btn btn-primary btn-sm" onclick="markDose(${d.id},'Taken')">Mark Taken</button>` : ''}
                  ${d.status === 'Upcoming' ? `<button class="btn btn-secondary btn-sm" onclick="markDose(${d.id},'Skipped')">Skip</button>` : ''}
                </div>
              </div>
            `).join('')}
          </div>`;
      },

      12: () => `
        ${headerHtml('Adherence Archive', 'Dose History', '30-day adherence heatmap and verifiable medication logs.', `<button class="btn btn-secondary btn-sm" onclick="notify('Dose History CSV exported')">Export CSV</button>`)}
        <div class="card" style="margin-bottom:18px;">
          <div class="row-between" style="margin-bottom:12px;">
            <span style="font-weight:500;">30-Day Adherence Intensity</span>
            <span class="pill pill-sage">91% Overall</span>
          </div>
          <div class="heatmap-grid">
            ${Array.from({length:30}, (_,i) => {
              const bg = i===11||i===22 ? 'rgba(209,123,114,0.45)' : i%7===5 ? 'rgba(212,180,106,0.42)' : 'rgba(166,201,101,0.55)';
              return `<div class="heat-cell" style="background:${bg};" title="Day ${i+1}"></div>`;
            }).join('')}
          </div>
        </div>
        <div class="card table-wrap">
          <table>
            <thead><tr><th>Date &amp; Time</th><th>Power Capsule</th><th>Scheduled</th><th>Logged</th><th>Status</th><th>Notes</th></tr></thead>
            <tbody>
              ${state.doses.map(d => `
                <tr>
                  <td>Dec 01, 2026</td><td>${d.name}</td><td>${d.time}</td><td>${d.actual}</td><td>${statusPill(d.status)}</td><td style="color:var(--text-secondary);">Routine window</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>`,

      13: () => `
        ${headerHtml('Chronological Record', 'Health Timeline', 'Unified medical stream across doses, symptoms, AI assessments, and appointments.')}
        <div class="chip-bar" style="margin-bottom:18px;">
          <button class="chip active">All Events</button><button class="chip">Doses</button><button class="chip">Symptoms</button><button class="chip">Appointments</button><button class="chip">Care Grants</button>
        </div>
        <div class="timeline">
          <div class="timeline-node"><div class="timeline-dot"></div><div class="card card-tight"><div class="row-between"><strong>Care Grant Accessed by Dr. Elena Rostova</strong><span style="font-size:11.5px;color:var(--text-muted);">Today 10:12</span></div><div style="font-size:12.5px;color:var(--text-secondary);margin-top:4px;">Reviewed active Power Capsules &amp; 7-day symptom summary.</div></div></div>
          <div class="timeline-node"><div class="timeline-dot" style="border-color:var(--warning);"></div><div class="card card-tight"><div class="row-between"><strong>Symptom Logged: Mild Fatigue (3/10)</strong><span style="font-size:11.5px;color:var(--text-muted);">Today 09:40</span></div><div style="font-size:12.5px;color:var(--text-secondary);margin-top:4px;">Duration: 2 hours • Correlated with morning schedule.</div></div></div>
          <div class="timeline-node"><div class="timeline-dot"></div><div class="card card-tight"><div class="row-between"><strong>Morning Power Capsules Taken</strong><span style="font-size:11.5px;color:var(--text-muted);">Today 08:04</span></div><div style="font-size:12.5px;color:var(--text-secondary);margin-top:4px;">Morphin-D3 Complex &amp; CardioShield Omega-3 logged on time.</div></div></div>
          <div class="timeline-node"><div class="timeline-dot" style="border-color:var(--upcoming);"></div><div class="card card-tight"><div class="row-between"><strong>Appointment Scheduled with Dr. Rostova</strong><span style="font-size:11.5px;color:var(--text-muted);">Nov 28</span></div><div style="font-size:12.5px;color:var(--text-secondary);margin-top:4px;">Video Telehealth • Dec 01 at 16:30.</div></div></div>
        </div>`,

      14: () => `
        ${headerHtml('Symptom Intake', 'Symptom Logging', 'Record physical or cognitive symptoms with severity and timing context.', `<button class="btn btn-secondary btn-sm" onclick="go(15)">Run Symptom Checker →</button>`)}
        <div class="grid-2">
          <div class="card stack">
            <div class="field"><label class="label">Primary Symptom</label><input class="input" id="symInput" placeholder="e.g., Fatigue, Headache, Dizziness" value="Mild Fatigue" /></div>
            <div class="field"><label class="label">Body Region</label><select class="select"><option>General / Systemic</option><option>Head &amp; Neck</option><option>Chest / Respiratory</option><option>Abdomen</option><option>Musculoskeletal</option></select></div>
            <div class="field">
              <div class="row-between"><label class="label">Severity (1–10)</label><span class="pill pill-warning" id="sevLabel">${state.symptomSeverity} / 10 • Moderate</span></div>
              <input type="range" min="1" max="10" value="${state.symptomSeverity}" oninput="state.symptomSeverity=this.value;document.getElementById('sevLabel').textContent=this.value+' / 10'" style="accent-color:var(--sage);" />
            </div>
            <div class="field"><label class="label">Notes &amp; Triggers</label><textarea class="textarea" placeholder="Describe onset, duration, or relation to capsules..."></textarea></div>
            <div class="row">
              <button class="btn btn-primary" onclick="logSymptom()">Save Symptom Log</button>
              <button class="btn btn-secondary" onclick="go(15)">Save &amp; Assess</button>
            </div>
          </div>
          <div class="card stack">
            <div style="font-weight:500;">Recent Logged Symptoms</div>
            ${state.symptoms.map(s => `
              <div class="nested-card">
                <div class="row-between"><strong>${s.name}</strong><span class="pill ${s.severity>=7?'pill-critical':s.severity>=4?'pill-warning':'pill-sage'}">Severity ${s.severity}/10</span></div>
                <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">${s.date} • ${s.region} • ${s.duration}</div>
                <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">${s.note}</div>
              </div>
            `).join('')}
          </div>
        </div>`,

      15: () => `
        ${headerHtml('Guided Assessment', 'Symptom Checker & Results', 'Structured clinical triage guidance—never presented as a medical diagnosis.')}
        <div class="grid-2">
          <div class="card stack">
            <div class="row-between">
              <span class="pill pill-sage">Step ${state.symptomStep} of 3</span>
              <span style="font-size:12px;color:var(--text-muted);">Context: 3 Active Power Capsules</span>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${state.symptomStep*33}%;"></div></div>
            <div style="font-weight:500;font-size:16px;margin-top:6px;">Red-Flag &amp; Duration Screening</div>
            <label class="nested-card row"><input type="checkbox" /> Severe chest pain or pressure</label>
            <label class="nested-card row"><input type="checkbox" /> Difficulty breathing or fainting</label>
            <label class="nested-card row"><input type="checkbox" checked /> Gradual onset mild fatigue (&lt; 48 hours)</label>
            <div class="row-between">
              <button class="btn btn-secondary btn-sm" onclick="state.symptomStep=Math.max(1,state.symptomStep-1);render()">Previous</button>
              <button class="btn btn-primary btn-sm" onclick="state.symptomStep=3;state.checkerDone=true;render();notify('Assessment updated')">Generate Guidance</button>
            </div>
          </div>
          <div class="card stack">
            <div class="notice-banner" style="border-color:rgba(166,201,101,0.4);">
              <div class="icon-circle sage-ring">${iconSvg(ICONS.check, 16)}</div>
              <div>
                <div style="color:var(--sage);font-weight:600;">Suggested Urgency: Routine Monitoring / Telehealth</div>
                <div style="margin-top:3px;">No emergency red flags selected. Monitor hydration, sleep window, and evening Magnesium adherence.</div>
              </div>
            </div>
            <div class="nested-card">
              <strong>Questions to Ask Dr. Elena Rostova</strong>
              <ul style="margin:6px 0 0 18px;color:var(--text-secondary);font-size:12.5px;">
                <li>Could afternoon missed Omega-3 doses correlate with daytime energy dips?</li>
                <li>Should we review iron or vitamin D lab baselines at today's 16:30 visit?</li>
              </ul>
            </div>
            <div class="row">
              <button class="btn btn-secondary btn-sm" onclick="go(24)">Book Follow-up</button>
              <button class="btn btn-danger btn-sm" onclick="go(27)">Emergency? Find Hospital</button>
            </div>
            ${disclaimerBanner()}
          </div>
        </div>`,

      // --- SECTION C: AI AND INTELLIGENCE (16–20) ---
      16: () => `
        ${headerHtml('MED-CORE Intelligence', 'AI Health Assistant', 'Conversational reasoning grounded in your Power Capsules, doses, and symptom logs.')}
        <div class="grid-split">
          <div class="card stack">
            <div style="font-weight:500;">Recent Threads</div>
            <button class="nested-card interactive" style="text-align:left;border-color:var(--border-active);"><strong>Evening Magnesium &amp; Sleep</strong><div style="font-size:11.5px;color:var(--text-muted);">Active thread • Today</div></button>
            <button class="nested-card interactive" style="text-align:left;"><strong>Omega-3 Supply &amp; Timing</strong><div style="font-size:11.5px;color:var(--text-muted);">Nov 28</div></button>
            <button class="nested-card interactive" style="text-align:left;" onclick="go(18)"><strong>Missed-Dose Risk Analysis →</strong><div style="font-size:11.5px;color:var(--text-muted);">Prediction Engine</div></button>
          </div>
          <div class="card stack">
            ${disclaimerBanner('AI responses explain tracked patterns and medication info only—never diagnoses or prescriptions.')}
            <div class="stack" style="max-height:330px;overflow-y:auto;padding:6px 2px;">
              ${state.chatMessages.map(m => `
                <div style="display:flex;justify-content:${m.from==='user'?'flex-end':'flex-start'};">
                  <div class="${m.from==='user'?'nested-card':'card card-tight'}" style="max-width:82%;border-color:${m.from==='user'?'var(--border-active)':'var(--border-subtle)'};">
                    <div style="font-size:10.5px;color:${m.from==='user'?'var(--text-muted)':'var(--sage)'};margin-bottom:4px;">${m.from==='user'?'YOU':'MED-CORE AI'}</div>
                    <div style="font-size:13px;">${m.text}</div>
                  </div>
                </div>
              `).join('')}
            </div>
            <div class="chip-bar">
              <button class="chip" onclick="sendAiPrompt('Explain my morning capsules')">Explain my morning capsules</button>
              <button class="chip" onclick="sendAiPrompt('Why am I seeing fatigue trends?')">Why am I seeing fatigue trends?</button>
            </div>
            <div class="row">
              <input class="input" id="chatInput" placeholder="Ask about your capsules, schedule, or symptom patterns..." onkeydown="if(event.key==='Enter') sendAiPrompt()" />
              <button class="btn btn-primary" onclick="sendAiPrompt()">Send</button>
            </div>
          </div>
        </div>`,

      17: () => {
        const c = state.capsules.find(x => x.id === state.selectedCapsuleId) || state.capsules[0];
        return `
          ${headerHtml('AI Intelligence / Capsule Guide', `Capsule Explanation: ${c.name}`, 'Plain-language medication summary tailored to your active schedule.', `<button class="btn btn-secondary btn-sm" onclick="go(16)">Ask Follow-up in AI Chat</button>`)}
          <div class="grid-2">
            <div class="card"><div class="eyebrow">01 • What It Does</div><p style="color:var(--text-secondary);">${c.purpose}</p></div>
            <div class="card"><div class="eyebrow">02 • Your Schedule &amp; Intake</div><p style="color:var(--text-secondary);">Configured for <strong>${c.freq}</strong>. ${c.instruction}.</p></div>
            <div class="card"><div class="eyebrow">03 • Common vs. Escalation Signs</div><p style="color:var(--text-secondary);">Mild GI adjustment can occur initially. Seek clinical care immediately if rash, swelling, or breathing difficulty occurs.</p></div>
            <div class="card"><div class="eyebrow">04 • Missed-Dose Guidance</div><p style="color:var(--text-secondary);">If missed within 4 hours of scheduled time, log as a late dose; otherwise skip and resume your next scheduled window. Never double-dose.</p></div>
          </div>
          ${disclaimerBanner()}`;
      },

      18: () => `
        ${headerHtml('Predictive Intelligence', 'Missed-Dose Prediction', 'Forecasting adherence risk over the next 48 hours from behavioral patterns.')}
        <div class="grid-2">
          <div class="card split-score-card">
            <div class="split-score-val" style="color:var(--warning);">34%</div>
            <div class="split-divider"></div>
            <div>
              <div style="font-weight:500;">48-Hour Missed-Dose Risk</div>
              <div style="font-size:12.5px;color:var(--text-secondary);margin-top:4px;">Elevated risk detected for <strong style="color:var(--warning);">20:00 Evening Omega-3</strong> window.</div>
            </div>
          </div>
          <div class="card stack">
            <div style="font-weight:500;">Detected Risk Drivers</div>
            <div class="nested-card">14:00 &amp; 20:00 doses are delayed 2.4x more often on high-activity weekdays.</div>
            <button class="nested-card interactive row-between" style="width:100%;" onclick="notify('15-min early reminder enabled for 20:00 window')">
              <span>Apply 15-minute early nudge for tonight's 20:00 dose →</span><span class="pill pill-sage">1-Tap</span>
            </button>
          </div>
        </div>`,

      19: () => `
        ${headerHtml('Weekly Synthesis', 'Weekly Health Insights', 'Nov 24 – Dec 01 • Composite adherence, sleep, and recovery analytics.')}
        <div class="grid-3" style="margin-bottom:18px;">
          <div class="card"><div class="eyebrow">Adherence Trend</div><div class="split-score-val" style="font-size:36px;">91%</div><div style="font-size:12px;color:var(--text-secondary);">+4% vs last week</div></div>
          <div class="card"><div class="eyebrow">Avg Sleep Window</div><div class="split-score-val" style="font-size:36px;">7h 42m</div><div style="font-size:12px;color:var(--text-secondary);">Consistent bedtime 22:45</div></div>
          <div class="card"><div class="eyebrow">Symptom Burden</div><div class="split-score-val" style="font-size:36px;color:var(--upcoming);">Low</div><div style="font-size:12px;color:var(--text-secondary);">3 mild entries logged</div></div>
        </div>
        <div class="card">
          <div class="row-between" style="margin-bottom:10px;"><strong>7-Day Composite Health &amp; Adherence Score</strong><span class="pill pill-sage">Trending Upward</span></div>
          ${areaChartSvg([78, 81, 80, 84, 86, 88, 87])}
        </div>`,

      20: () => `
        ${headerHtml('Longitudinal Patterns', 'Symptom Trends & Routine Recommendations', '30-day correlation between dose regularity and reported symptom severity.')}
        <div class="grid-hero">
          <div class="card">
            <div class="row-between" style="margin-bottom:10px;"><strong>30-Day Recovery vs. Symptom Reduction</strong><span class="pill pill-sage">30D View</span></div>
            ${areaChartSvg([68, 72, 75, 74, 81, 85, 87], ['W1','W1+','W2','W2+','W3','W4','Now'], 180)}
          </div>
          <div class="card stack">
            <div style="font-weight:500;">Personalized Routine Recommendations</div>
            <div class="nested-card row-between"><div><strong>Anchor 21:30 Magnesium</strong><div style="font-size:12px;color:var(--text-secondary);">Associated with -28% morning fatigue</div></div><button class="btn btn-primary btn-sm" onclick="notify('Routine adopted')">Adopt</button></div>
            <div class="nested-card row-between"><div><strong>Hydration Pairing at 14:00</strong><div style="font-size:12px;color:var(--text-secondary);">Reduces afternoon tension headaches</div></div><button class="btn btn-secondary btn-sm" onclick="notify('Routine adopted')">Adopt</button></div>
          </div>
        </div>`,

      // --- SECTION D: DOCTORS AND APPOINTMENTS (21–26) ---
      21: () => `
        ${headerHtml('Verified Clinicians', 'Doctor Directory', 'Search board-verified specialists and inspect Care-Grant readiness.')}
        <div class="row-between" style="margin-bottom:18px;">
          <input class="input" placeholder="Search by doctor name, specialty, or hospital..." style="max-width:340px;" />
          <div class="chip-bar"><button class="chip active">All Verified</button><button class="chip">Video Telehealth</button><button class="chip">Available Today</button></div>
        </div>
        <div class="grid-3">
          ${state.doctors.map(d => `
            <div class="card stack">
              <div class="row-between">
                <div class="icon-circle sage-ring" style="width:44px;height:44px;">${d.name.split(' ')[1][0]}</div>
                <span class="pill pill-sage">Verified MD</span>
              </div>
              <div>
                <div style="font-weight:500;font-size:15px;">${d.name}</div>
                <div style="font-size:12.5px;color:var(--sage);">${d.spec}</div>
                <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">${d.hosp} • ${d.exp}</div>
              </div>
              <div class="nested-card row-between" style="font-size:12px;"><span>Next Open Slot</span><strong style="color:var(--sage);">${d.next}</strong></div>
              <div class="row-between">
                <button class="btn btn-secondary btn-sm" onclick="state.selectedDoctorId=${d.id};go(22)">Profile</button>
                <button class="btn btn-primary btn-sm" onclick="state.selectedDoctorId=${d.id};go(24)">Book Visit</button>
              </div>
            </div>
          `).join('')}
        </div>`,

      22: () => {
        const d = state.doctors.find(x => x.id === state.selectedDoctorId) || state.doctors[0];
        return `
          ${headerHtml('Doctor Profile', d.name, `${d.spec} • ${d.hosp}`, `
            <button class="btn btn-secondary btn-sm" onclick="go(23)">Check Availability</button>
            <button class="btn btn-primary btn-sm" onclick="go(24)">Book Appointment</button>
          `)}
          <div class="grid-hero">
            <div class="card stack">
              <div class="row"><span class="pill pill-sage">Board Verified</span><span class="pill pill-muted">${d.mode}</span><span class="pill pill-muted">${d.exp} experience</span></div>
              <p style="color:var(--text-secondary);">Specializes in preventive metabolic medicine, medication adherence optimization, and autonomic recovery metrics for active Rangers.</p>
              <div class="nested-card"><strong>Care-Grant Privacy Preview:</strong> ${d.name} cannot view your Power Capsules or Symptom Logs unless you explicitly toggle a Care Grant during booking or in Privacy Settings.</div>
            </div>
            <div class="card stack">
              <div style="font-weight:500;">Next Available Windows</div>
              <div class="chip-bar">
                ${['16:30','17:15','18:00'].map(s => `<button class="chip ${state.selectedSlot===s?'active':''}" onclick="state.selectedSlot='${s}';render()">Today ${s}</button>`).join('')}
              </div>
              <button class="btn btn-primary" onclick="go(24)">Continue with ${state.selectedSlot}</button>
            </div>
          </div>`;
      },

      23: () => `
        ${headerHtml('Schedule Grid', 'Doctor Availability', 'Select an open consultation slot in your local timezone (IST).')}
        <div class="grid-2">
          <div class="card stack">
            <div style="font-weight:500;">Select Date — December 2026</div>
            <div class="chip-bar">
              <button class="chip active">Dec 01 (Today)</button><button class="chip">Dec 02</button><button class="chip">Dec 03</button><button class="chip">Dec 04</button>
            </div>
          </div>
          <div class="card stack">
            <div style="font-weight:500;">Open Time Slots</div>
            <div class="eyebrow" style="margin:0;">Afternoon / Evening</div>
            <div class="chip-bar">
              ${['15:00','16:30','17:15','18:00','19:30'].map(s => `<button class="chip ${state.selectedSlot===s?'active':''}" onclick="state.selectedSlot='${s}';render()">${s}</button>`).join('')}
            </div>
            <button class="btn btn-primary" onclick="go(24)">Proceed to Booking (${state.selectedSlot})</button>
          </div>
        </div>`,

      24: () => {
        const d = state.doctors.find(x => x.id === state.selectedDoctorId) || state.doctors[0];
        return `
          ${headerHtml('Consultation Checkout', 'Appointment Booking', `Confirming visit with ${d.name}`)}
          <div class="grid-hero">
            <div class="card stack">
              <div class="field"><label class="label">Visit Format</label><select class="select"><option>Video Telehealth (Encrypted)</option><option>In-Person at ${d.hosp}</option></select></div>
              <div class="field"><label class="label">Primary Reason for Visit</label><textarea class="textarea" placeholder="Describe questions, symptom trends, or Power Capsule review..."></textarea></div>
              <div class="nested-card row-between" style="border-color:${state.grantBookingConsent?'var(--border-active)':'var(--border-subtle)'};">
                <div style="max-width:80%;">
                  <strong style="color:var(--sage);">Care Grant Consent (Optional)</strong>
                  <div style="font-size:12px;color:var(--text-secondary);">Grant ${d.name} temporary 7-day read access to my Power Capsules &amp; Symptom Logs for this appointment.</div>
                </div>
                <button class="switch ${state.grantBookingConsent?'on':''}" onclick="state.grantBookingConsent=!state.grantBookingConsent;render()"></button>
              </div>
            </div>
            <div class="card stack">
              <div style="font-weight:500;">Booking Summary</div>
              <div class="nested-card"><div><strong>${d.name}</strong></div><div style="font-size:12px;color:var(--text-secondary);">${d.spec} • Dec 01 at ${state.selectedSlot}</div></div>
              <div style="font-size:12px;color:var(--text-secondary);">Care-Grant Sharing: <strong style="color:var(--sage);">${state.grantBookingConsent?'Enabled (7 days)':'Private (No records shared)'}</strong></div>
              <button class="btn btn-primary" onclick="go(25);notify('Appointment confirmed')">Confirm Appointment</button>
            </div>
          </div>`;
      },

      25: () => `
        ${headerHtml('Visit Record', 'Appointment Details', 'APT-2026-8841 • Video Telehealth', `
          <button class="btn btn-secondary btn-sm" onclick="go(29)">Add to Calendar</button>
          <button class="btn btn-primary btn-sm" onclick="notify('Launching encrypted Telehealth room...')">Join Video Room</button>
        `)}
        <div class="grid-2">
          <div class="card stack">
            <div class="row-between"><strong>Dr. Elena Rostova, MD</strong>${statusPill('Confirmed')}</div>
            <div style="color:var(--text-secondary);font-size:13px;">Today, Dec 01 at ${state.selectedSlot} • Internal &amp; Preventive Medicine</div>
            <div class="nested-card row-between">
              <div><strong>Active Care Grant</strong><div style="font-size:12px;color:var(--text-secondary);">Read access: Capsules &amp; Symptoms until Dec 18</div></div>
              <button class="btn btn-danger btn-sm" onclick="go(36)">Manage Grant</button>
            </div>
          </div>
          <div class="card stack">
            <div style="font-weight:500;">Actions &amp; Preparation</div>
            <button class="btn btn-secondary" onclick="go(44)">Preview Shared Clinical Notes Format</button>
            <button class="btn btn-danger btn-sm" onclick="confirmAction('Cancel Appointment?', 'Notify Dr. Rostova and release this slot?', () => go(26))">Cancel Appointment</button>
          </div>
        </div>`,

      26: () => `
        ${headerHtml('Consultations', 'Appointment History', 'Track upcoming, completed, and cancelled appointments.')}
        <div class="card table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Doctor</th><th>Specialty</th><th>Type</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              <tr><td>Dec 01, 16:30</td><td>Dr. Elena Rostova, MD</td><td>Internal Medicine</td><td>Video</td><td>${statusPill('Confirmed')}</td><td><button class="btn btn-secondary btn-sm" onclick="go(25)">Details</button></td></tr>
              <tr><td>Nov 14, 11:00</td><td>Dr. Vikram Sethi, DM</td><td>Cardiology</td><td>In-Person</td><td>${statusPill('Completed')}</td><td><button class="btn btn-secondary btn-sm" onclick="go(25)">Notes</button></td></tr>
              <tr><td>Oct 29, 09:30</td><td>Dr. Maya Lin, MD</td><td>Sleep Recovery</td><td>Video</td><td>${statusPill('Cancelled')}</td><td><button class="btn btn-ghost btn-sm" onclick="go(24)">Rebook</button></td></tr>
            </tbody>
          </table>
        </div>`,

      // --- SECTION E: HOSPITAL FINDER & CALENDAR (27–30) ---
      27: () => `
        ${headerHtml('Emergency & Care Access', 'Nearby Hospitals', 'Verified medical centers sorted by distance and 24/7 trauma availability.', `<button class="btn btn-primary btn-sm" onclick="go(28)">Open Interactive Map →</button>`)}
        <div class="chip-bar" style="margin-bottom:18px;">
          <button class="chip active">All Nearby</button><button class="chip">24/7 Emergency</button><button class="chip">Trauma Center</button><button class="chip">Within 5 km</button>
        </div>
        <div class="stack">
          ${state.hospitals.map(h => `
            <div class="card row-between">
              <div>
                <div class="row" style="gap:10px;"><strong>${h.name}</strong><span class="pill pill-sage">${h.dist} • ${h.eta}</span></div>
                <div style="font-size:12.5px;color:var(--sage);margin-top:4px;">${h.er}</div>
                <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">${h.tags.join(' • ')} • ${h.phone}</div>
              </div>
              <div class="row"><button class="btn btn-secondary btn-sm" onclick="state.selectedHospitalId=${h.id};go(28)">Show on Map</button><button class="btn btn-primary btn-sm" onclick="notify('Calling ${h.phone}...')">Call</button></div>
            </div>
          `).join('')}
        </div>`,

      28: () => {
        const sel = state.hospitals.find(h => h.id === state.selectedHospitalId) || state.hospitals[0];
        return `
          ${headerHtml('Geospatial Finder', 'Interactive Hospital Map', 'Dark biometric map view with real-time center selection.')}
          <div class="grid-hero">
            <div class="card" style="position:relative;min-height:380px;overflow:hidden;background:#0d100c;">
              <svg viewBox="0 0 600 380" style="width:100%;height:350px;display:block;">
                <g stroke="rgba(255,255,255,0.06)" stroke-width="1">
                  <path d="M0 90 H600 M0 190 H600 M0 280 H600 M120 0 V380 M290 0 V380 M460 0 V380"/>
                  <path d="M40 340 Q240 200 560 70" stroke="rgba(166,201,101,0.18)" stroke-width="2" fill="none"/>
                </g>
                <circle cx="300" cy="190" r="9" fill="#8fa8b8" stroke="#0b0d0a" stroke-width="2"/>
                <text x="300" y="212" text-anchor="middle" fill="#8fa8b8" font-size="10">Your Location</text>
                ${state.hospitals.map(h => `
                  <g style="cursor:pointer;" onclick="state.selectedHospitalId=${h.id};render()">
                    <circle cx="${h.x*5.8}" cy="${h.y*3.4}" r="${h.id===sel.id?16:11}" fill="${h.id===sel.id?'rgba(166,201,101,0.28)':'rgba(209,123,114,0.25)'}" stroke="${h.id===sel.id?'#a6c965':'#d17b72'}" stroke-width="1.8"/>
                    <text x="${h.x*5.8}" y="${h.y*3.4+4}" text-anchor="middle" fill="#f2f4ef" font-size="10" font-weight="600">H</text>
                  </g>
                `).join('')}
              </svg>
              <div class="nested-card row-between" style="margin-top:8px;">
                <div><strong style="color:var(--sage);">${sel.name}</strong><div style="font-size:12px;color:var(--text-secondary);">${sel.er} • ${sel.dist} (${sel.eta})</div></div>
                <button class="btn btn-primary btn-sm" onclick="notify('Opening turn-by-turn directions')">Directions</button>
              </div>
            </div>
            <div class="stack">
              ${state.hospitals.map(h => `
                <button class="card card-tight" style="text-align:left;border-color:${h.id===sel.id?'var(--border-active)':'var(--border-subtle)'};" onclick="state.selectedHospitalId=${h.id};render()">
                  <div class="row-between"><strong>${h.name}</strong><span style="color:var(--sage);font-size:12px;">${h.dist}</span></div>
                  <div style="font-size:12px;color:var(--text-secondary);margin-top:3px;">${h.er}</div>
                </button>
              `).join('')}
            </div>
          </div>`;
      },

      29: () => `
        ${headerHtml('Schedule Matrix', 'Morphin Grid Calendar', 'December 2026 • Visually distinct Power Capsule doses and clinical appointments.', `
          <button class="btn btn-secondary btn-sm" onclick="go(30)">Sync Settings</button>
        `)}
        <div class="row-between" style="margin-bottom:14px;">
          <div class="chip-bar"><button class="chip active">Month</button><button class="chip">Week</button><button class="chip">Agenda</button></div>
          <div class="row" style="font-size:12px;"><span class="pill pill-sage">Doses</span><span class="pill pill-upcoming">Appointment</span><span class="pill pill-warning">Refill Due</span></div>
        </div>
        <div class="cal-grid">
          ${Array.from({length:14}, (_,i) => {
            const day = i + 1;
            return `
              <div class="cal-day ${day===1?'today':''}">
                <div class="row-between"><strong style="font-size:12px;">Dec ${day}</strong>${day===1?'<span class="pill pill-sage" style="padding:1px 6px;font-size:9px;">Today</span>':''}</div>
                <span class="pill pill-sage" style="font-size:10px;padding:2px 6px;">3 Capsules</span>
                ${day===1?'<span class="pill pill-upcoming" style="font-size:10px;padding:2px 6px;">16:30 Dr. Rostova</span>':''}
                ${day===5?'<span class="pill pill-warning" style="font-size:10px;padding:2px 6px;">Omega-3 Refill</span>':''}
              </div>`;
          }).join('')}
        </div>`,

      30: () => `
        ${headerHtml('External Sync', 'Calendar Integration & Synchronization', 'Mirror appointments and masked dose blocks into external calendars.')}
        <div class="stack" style="max-width:760px;">
          <div class="card row-between">
            <div><strong>Google Calendar</strong><div style="font-size:12px;color:var(--sage);">Connected • Last synced 12 mins ago</div></div>
            <div class="row"><button class="btn btn-secondary btn-sm" onclick="notify('Synced with Google Calendar')">Sync Now</button><button class="btn btn-danger btn-sm">Disconnect</button></div>
          </div>
          <div class="card row-between">
            <div><strong>Apple Calendar (ICS Feed)</strong><div style="font-size:12px;color:var(--text-secondary);">Not linked</div></div>
            <button class="btn btn-primary btn-sm" onclick="notify('ICS subscription link copied')">Connect ICS</button>
          </div>
          <div class="card row-between">
            <div><strong>Privacy Name Masking</strong><div style="font-size:12px;color:var(--text-secondary);">Display exact capsule names as generic "MED-CORE Dose" on external calendars.</div></div>
            <button class="switch on" onclick="this.classList.toggle('on');notify('Calendar masking updated')"></button>
          </div>
        </div>`,

      // --- SECTION F: NOTIFICATIONS & SETTINGS (31–36) ---
      31: () => `
        ${headerHtml('Activity Feed', 'Notifications Center', 'Dose alerts, appointment updates, Care-Grant access, and AI notices.', `<button class="btn btn-secondary btn-sm" onclick="notify('All notifications marked read')">Mark all as read</button>`)}
        <div class="stack">
          <div class="card card-tight row-between" style="border-color:var(--border-active);"><div><strong style="color:var(--sage);">Evening Dose Window Approaching</strong><div style="font-size:12.5px;color:var(--text-secondary);">CardioShield Omega-3 scheduled at 20:00.</div></div><button class="btn btn-primary btn-sm" onclick="go(11)">Open Tracker</button></div>
          <div class="card card-tight row-between"><div><strong>Care Grant Accessed</strong><div style="font-size:12.5px;color:var(--text-secondary);">Dr. Elena Rostova reviewed your shared summary at 10:12.</div></div><button class="btn btn-secondary btn-sm" onclick="go(36)">Audit Access</button></div>
          <div class="card card-tight row-between"><div><strong>Low Supply Alert</strong><div style="font-size:12.5px;color:var(--warning);">CardioShield Omega-3 has 4 days remaining.</div></div><button class="btn btn-secondary btn-sm" onclick="go(7)">View Capsule</button></div>
        </div>`,

      32: () => `
        ${headerHtml('Alert Routing', 'Reminder Preferences', 'Fine-tune dose lead times, quiet hours, and escalation channels.')}
        <div class="card stack" style="max-width:720px;">
          <div class="row-between"><div><strong>Pre-Dose Lead Time</strong><div style="font-size:12px;color:var(--text-secondary);">Notify before scheduled Power Capsule window</div></div><select class="select" style="width:160px;"><option>15 minutes</option><option>5 minutes</option><option>30 minutes</option></select></div>
          <div class="row-between"><div><strong>Quiet Hours (22:30 – 06:30)</strong><div style="font-size:12px;color:var(--text-secondary);">Silence non-urgent insights overnight</div></div><button class="switch on" onclick="this.classList.toggle('on')"></button></div>
          <div class="row-between"><div><strong>Push &amp; SMS Missed-Dose Escalation</strong><div style="font-size:12px;color:var(--text-secondary);">Send follow-up alert 45 mins after missed window</div></div><button class="switch on" onclick="this.classList.toggle('on')"></button></div>
        </div>`,

      33: () => `
        ${headerHtml('Identity & Baseline', 'Ranger Profile', 'Personal demographics, callsign, and emergency clinical baseline.', `<button class="btn btn-primary btn-sm" onclick="notify('Profile changes saved')">Save Profile</button>`)}
        <div class="grid-2">
          <div class="card stack">
            <div class="row"><div class="icon-circle sage-ring" style="width:56px;height:56px;font-size:20px;">D</div><div><div style="font-size:18px;font-weight:500;">David Mercer</div><div style="color:var(--sage);font-size:12.5px;">Ranger ID: RGR-042 • Active</div></div></div>
            <div class="field"><label class="label">Full Name</label><input class="input" value="David Mercer" /></div>
            <div class="field"><label class="label">Email</label><input class="input" value="david.mercer@morphin.med" /></div>
          </div>
          <div class="card stack">
            <div style="font-weight:500;">Clinical Baseline &amp; Emergency Contact</div>
            <div class="grid-2" style="gap:12px;"><div class="field"><label class="label">Blood Group</label><input class="input" value="O+" /></div><div class="field"><label class="label">Known Allergies</label><input class="input" value="Penicillin" /></div></div>
            <div class="field"><label class="label">Emergency Contact</label><input class="input" value="Sarah Mercer • +91 98100 44210" /></div>
          </div>
        </div>`,

      34: () => `
        ${headerHtml('Preferences', 'General Settings', 'Regional units, timezone, accessibility, and portable archive export.')}
        <div class="card stack" style="max-width:740px;">
          <div class="grid-2" style="gap:14px;">
            <div class="field"><label class="label">Timezone</label><select class="select"><option>Asia/Kolkata (IST, UTC+5:30)</option><option>UTC</option></select></div>
            <div class="field"><label class="label">Measurement Units</label><select class="select"><option>Metric (mg, kg, km)</option><option>Imperial (lbs, mi)</option></select></div>
          </div>
          <div class="row-between"><div><strong>Reduced Motion Mode</strong><div style="font-size:12px;color:var(--text-secondary);">Minimize orbital glow transitions</div></div><button class="switch" onclick="this.classList.toggle('on')"></button></div>
          <div class="row-between" style="padding-top:12px;border-top:1px solid var(--border-subtle);">
            <div><strong>Export Personal Health Archive</strong><div style="font-size:12px;color:var(--text-secondary);">Download Power Capsules, Doses, and Symptoms (JSON/PDF)</div></div>
            <button class="btn btn-secondary btn-sm" onclick="notify('Health archive export started')">Download Archive</button>
          </div>
        </div>`,

      35: () => `
        ${headerHtml('Data Governance', 'Privacy & Consent Settings', 'Granular control over AI processing, telemetry, and retention.')}
        <div class="card stack" style="max-width:760px;">
          <div class="row-between"><div><strong>AI Health Assistant Context</strong><div style="font-size:12px;color:var(--text-secondary);">Allow MED-CORE AI to reference active capsules for personalized explanations</div></div><button class="switch on" onclick="this.classList.toggle('on')"></button></div>
          <div class="row-between"><div><strong>Anonymized Research Telemetry</strong><div style="font-size:12px;color:var(--text-secondary);">Opt-in only — off by default</div></div><button class="switch" onclick="this.classList.toggle('on')"></button></div>
          <div class="nested-card"><strong>Consent Audit:</strong> Accepted Clinical Privacy Policy v2.4 on Nov 01, 2026. <button class="btn-ghost btn-sm" onclick="go(36)">Manage Doctor Care Grants →</button></div>
        </div>`,

      36: () => `
        ${headerHtml('Zero-Trust Permissions', 'Doctor Access & Care Grant Management', 'Only clinicians listed with an Active Grant can inspect your shared health records.')}
        <div class="notice-banner" style="margin-bottom:18px;">Revoking a Care Grant terminates clinician access immediately and writes an entry to your audit log.</div>
        <div class="stack">
          ${state.careGrants.map(g => `
            <div class="card row-between">
              <div>
                <div class="row"><strong>${g.doc}</strong>${statusPill(g.active?'Active':'Revoked')}</div>
                <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">Scopes: ${g.scopes.join(', ')} • Expires: ${g.expires} • Last Viewed: ${g.lastAccess}</div>
              </div>
              <div class="row">
                <button class="btn btn-secondary btn-sm" onclick="notify('Scope editor opened')">Modify Scope</button>
                ${g.active ? `<button class="btn btn-danger btn-sm" onclick="revokeGrant(${g.id})">Revoke Access</button>` : `<button class="btn btn-primary btn-sm" onclick="revokeGrant(${g.id})">Re-enable</button>`}
              </div>
            </div>
          `).join('')}
        </div>`,

      // --- SECTION G: DOCTOR WORKSPACE (37–44) ---
      37: () => `
        ${headerHtml('Doctor Workspace • Dr. Elena Rostova', 'Doctor Dashboard', 'Care-Grant scoped patient queue, upcoming visits, and clinical documentation.')}
        <div class="grid-4" style="margin-bottom:18px;">
          <div class="card"><div class="eyebrow">Today's Visits</div><div class="split-score-val" style="font-size:34px;">6</div></div>
          <div class="card"><div class="eyebrow">Active Care-Grant Rangers</div><div class="split-score-val" style="font-size:34px;">14</div></div>
          <div class="card"><div class="eyebrow">Pending Notes</div><div class="split-score-val" style="font-size:34px;color:var(--warning);">2</div></div>
          <div class="card"><div class="eyebrow">Next Telehealth</div><div class="split-score-val" style="font-size:34px;color:var(--upcoming);">16:30</div></div>
        </div>
        <div class="grid-2">
          <div class="card stack">
            <div style="font-weight:500;">Today's Appointment Queue</div>
            <div class="nested-card row-between"><div><strong>David Mercer (RGR-042)</strong><div style="font-size:12px;color:var(--sage);">16:30 • Care Grant Active (Capsules + Symptoms)</div></div><button class="btn btn-primary btn-sm" onclick="go(42)">Open Summary</button></div>
            <div class="nested-card row-between"><div><strong>Karan Verma (RGR-118)</strong><div style="font-size:12px;color:var(--text-secondary);">17:15 • Care Grant: Appointments Only</div></div><button class="btn btn-secondary btn-sm" onclick="go(44)">Notes</button></div>
          </div>
          <div class="card stack">
            <div style="font-weight:500;">Authorized Patient Alerts</div>
            <div class="nested-card">David Mercer logged <strong>Mild Fatigue (3/10)</strong> and 1 missed afternoon Omega-3 dose today.</div>
            <button class="btn btn-secondary btn-sm" onclick="go(41)">View Authorized Ranger List →</button>
          </div>
        </div>`,

      38: () => `
        ${headerHtml('Doctor Workspace', 'Doctor Profile Management', 'Update consultation details; credential changes trigger Health Admin re-verification.')}
        <div class="card stack" style="max-width:720px;">
          <div class="grid-2" style="gap:12px;"><div class="field"><label class="label">Name</label><input class="input" value="Dr. Elena Rostova, MD" /></div><div class="field"><label class="label">Specialty</label><input class="input" value="Internal & Preventive Medicine" /></div></div>
          <div class="field"><label class="label">Clinical Bio</label><textarea class="textarea">Board-certified internist focusing on biometric recovery and preventive pharmacology.</textarea></div>
          <div class="nested-card row-between"><div><strong>Verified License:</strong> NMC-2012-884210</div><span class="pill pill-sage">Verified</span></div>
          <button class="btn btn-primary" style="align-self:flex-start;" onclick="notify('Doctor profile updated')">Save Profile</button>
        </div>`,

      39: () => `
        ${headerHtml('Doctor Workspace', 'Doctor Availability Management', 'Configure weekly consultation shifts, slot lengths, and date overrides.')}
        <div class="card stack" style="max-width:760px;">
          <div class="row-between"><strong>Monday – Friday Shift</strong><span class="pill pill-sage">09:30 – 18:30 • 30m slots</span></div>
          <div class="row-between"><div><strong>Telehealth Video Availability</strong><div style="font-size:12px;color:var(--text-secondary);">Allow Rangers to book encrypted video consultations</div></div><button class="switch on" onclick="this.classList.toggle('on')"></button></div>
          <div class="field"><label class="label">Block Specific Date (Time Off)</label><div class="row"><input class="input" type="date" value="2026-12-10" style="max-width:220px;" /><button class="btn btn-secondary btn-sm" onclick="notify('Date override saved')">Add Override</button></div></div>
        </div>`,

      40: () => `
        ${headerHtml('Doctor Workspace', 'Doctor Appointments', 'Manage scheduled consultations and launch clinical notes.')}
        <div class="card table-wrap">
          <table>
            <thead><tr><th>Time</th><th>Ranger</th><th>Type</th><th>Care Grant</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              <tr><td>Today 16:30</td><td>David Mercer</td><td>Video</td><td>${statusPill('Active')}</td><td>${statusPill('Confirmed')}</td><td><button class="btn btn-primary btn-sm" onclick="go(44)">Write Note</button></td></tr>
              <tr><td>Today 17:15</td><td>Karan Verma</td><td>In-Person</td><td>${statusPill('Paused')}</td><td>${statusPill('Confirmed')}</td><td><button class="btn btn-secondary btn-sm" onclick="go(42)">View</button></td></tr>
            </tbody>
          </table>
        </div>`,

      41: () => `
        ${headerHtml('Doctor Workspace', 'Ranger Patient List', 'Strictly scoped: displays only Rangers who have granted you active Care-Grant access.')}
        <div class="notice-banner" style="margin-bottom:18px;">Zero-trust isolation enforced: Rangers without an active Care Grant are hidden from this workspace.</div>
        <div class="card table-wrap">
          <table>
            <thead><tr><th>Ranger</th><th>Authorized Scopes</th><th>Grant Expires</th><th>Adherence</th><th>Action</th></tr></thead>
            <tbody>
              <tr><td>David Mercer (RGR-042)</td><td>Power Capsules, Symptoms, Timeline</td><td>Dec 18, 2026</td><td style="color:var(--sage);">91%</td><td><button class="btn btn-primary btn-sm" onclick="go(42)">Health Summary</button></td></tr>
              <tr><td>Ananya Rao (RGR-089)</td><td>Power Capsules</td><td>Dec 09, 2026</td><td style="color:var(--sage);">95%</td><td><button class="btn btn-secondary btn-sm" onclick="go(43)">Shared Meds</button></td></tr>
            </tbody>
          </table>
        </div>`,

      42: () => `
        ${headerHtml('Care-Grant Scoped Review', 'Ranger Health Summary — David Mercer', 'Viewing authorized scopes only: Power Capsules, Symptoms, Timeline • Expires Dec 18.')}
        <div class="notice-banner" style="margin-bottom:18px;">Care-Grant Active • Some private baseline settings remain restricted by Ranger consent.</div>
        <div class="grid-2">
          <div class="card split-score-card"><div class="split-score-val">91%</div><div class="split-divider"></div><div><strong>30-Day Capsule Adherence</strong><div style="font-size:12px;color:var(--text-secondary);">3 Active Power Capsules shared</div></div></div>
          <div class="card stack"><div style="font-weight:500;">Quick Clinical Navigation</div><div class="row"><button class="btn btn-primary btn-sm" onclick="go(43)">Shared Symptoms &amp; Meds</button><button class="btn btn-secondary btn-sm" onclick="go(44)">Write Appointment Note</button></div></div>
        </div>`,

      43: () => `
        ${headerHtml('Care-Grant Scoped Review', 'Shared Symptoms & Medication Overview', 'David Mercer (RGR-042) • Read-only authorized clinical view.')}
        <div class="grid-2">
          <div class="card stack">
            <div style="font-weight:500;">Shared Power Capsules</div>
            ${state.capsules.slice(0,3).map(c => `<div class="nested-card row-between"><div><strong>${c.name}</strong><div style="font-size:12px;color:var(--text-secondary);">${c.dose} • ${c.freq}</div></div><span class="pill pill-sage">${c.adherence}%</span></div>`).join('')}
          </div>
          <div class="card stack">
            <div style="font-weight:500;">Shared Symptom Logs</div>
            ${state.symptoms.map(s => `<div class="nested-card"><strong>${s.name} (${s.severity}/10)</strong><div style="font-size:12px;color:var(--text-secondary);">${s.date} • ${s.note}</div></div>`).join('')}
          </div>
        </div>`,

      44: () => `
        ${headerHtml('Clinical Documentation', 'Appointment Notes — David Mercer', 'APT-2026-8841 • Finalized notes become visible to the Ranger.')}
        <div class="card stack" style="max-width:780px;">
          <div class="field"><label class="label">Chief Complaint</label><input class="input" value="Routine adherence review & mild morning fatigue" /></div>
          <div class="field"><label class="label">Clinical Observations &amp; Assessment</label><textarea class="textarea">91% capsule adherence noted. Sleep recovery trending upward (7h 42m). Discussed anchoring 14:00 Omega-3 dose with lunch.</textarea></div>
          <div class="field"><label class="label">Follow-up Plan</label><input class="input" value="Continue current Power Capsules; follow up in 3 weeks." /></div>
          <div class="row-between">
            <button class="btn btn-secondary" onclick="notify('Draft saved')">Save Draft</button>
            <button class="btn btn-primary" onclick="notify('Clinical note finalized & shared with Ranger')">Finalize &amp; Share Note</button>
          </div>
        </div>`,

      // --- SECTION H: HEALTH ADMIN WORKSPACE (45–49) ---
      45: () => `
        ${headerHtml('Operations & Compliance', 'Health Admin Dashboard', 'Platform metrics, doctor verification queue, background workers, and audit telemetry.')}
        <div class="grid-4" style="margin-bottom:18px;">
          <div class="card"><div class="eyebrow">Total Accounts</div><div class="split-score-val" style="font-size:34px;">1,482</div></div>
          <div class="card"><div class="eyebrow">Pending Verifications</div><div class="split-score-val" style="font-size:34px;color:var(--warning);">${state.verifyQueue.filter(v=>v.status==='Pending').length}</div></div>
          <div class="card"><div class="eyebrow">Active Jobs</div><div class="split-score-val" style="font-size:34px;">12</div></div>
          <div class="card"><div class="eyebrow">System Uptime</div><div class="split-score-val" style="font-size:34px;">99.98%</div></div>
        </div>
        <div class="grid-2">
          <div class="card stack">
            <div class="row-between"><strong>Verification Queue Preview</strong><button class="btn-ghost btn-sm" onclick="go(47)">Review All →</button></div>
            ${state.verifyQueue.filter(v=>v.status==='Pending').map(v => `<div class="nested-card row-between"><div><strong>${v.name}</strong><div style="font-size:12px;color:var(--text-secondary);">${v.spec} • ${v.license}</div></div><button class="btn btn-primary btn-sm" onclick="state.selectedVerifyId=${v.id};go(47)">Inspect</button></div>`).join('')}
          </div>
          <div class="card">
            <div class="row-between" style="margin-bottom:8px;"><strong>7-Day Job Execution Health</strong><span class="pill pill-sage">Nominal</span></div>
            ${areaChartSvg([99, 100, 99, 100, 98, 100, 100])}
          </div>
        </div>`,

      46: () => `
        ${headerHtml('Identity Governance', 'User Management', 'Manage account status without accessing private Ranger medical records.')}
        <div class="notice-banner" style="margin-bottom:18px;">Admin privacy boundary: Clinical symptom logs and Power Capsule records are cryptographically isolated from Admin views.</div>
        <div class="card table-wrap">
          <table>
            <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Last Active</th><th>Actions</th></tr></thead>
            <tbody>
              <tr><td>David Mercer (david@morphin.med)</td><td>Ranger</td><td>${statusPill('Active')}</td><td>2 mins ago</td><td><button class="btn btn-secondary btn-sm" onclick="notify('2FA reset email sent')">Reset 2FA</button></td></tr>
              <tr><td>Dr. Elena Rostova</td><td>Doctor</td><td>${statusPill('Approved')}</td><td>18 mins ago</td><td><button class="btn btn-secondary btn-sm" onclick="go(47)">Credentials</button></td></tr>
              <tr><td>Dr. Arjun Kulkarni</td><td>Doctor</td><td>${statusPill('Pending')}</td><td>2 hours ago</td><td><button class="btn btn-primary btn-sm" onclick="go(47)">Verify</button></td></tr>
            </tbody>
          </table>
        </div>`,

      47: () => {
        const doc = state.verifyQueue.find(v => v.id === state.selectedVerifyId) || state.verifyQueue[0];
        return `
          ${headerHtml('Credential Compliance', 'Doctor Verification', 'Inspect medical licenses and approve or reject clinician onboarding.')}
          <div class="grid-split">
            <div class="stack">
              ${state.verifyQueue.map(v => `
                <button class="card card-tight" style="text-align:left;border-color:${v.id===doc.id?'var(--border-active)':'var(--border-subtle)'};" onclick="state.selectedVerifyId=${v.id};render()">
                  <div class="row-between"><strong>${v.name}</strong>${statusPill(v.status)}</div>
                  <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">${v.spec} • ${v.submitted}</div>
                </button>
              `).join('')}
            </div>
            <div class="card stack">
              <div class="row-between"><div><div class="eyebrow">Credential Inspector</div><h2 style="font-size:20px;font-weight:500;">${doc.name}</h2></div>${statusPill(doc.status)}</div>
              <div class="grid-2" style="gap:12px;">
                <div class="nested-card"><span style="font-size:11px;color:var(--text-muted);">LICENSE NUMBER</span><div style="font-weight:600;">${doc.license}</div></div>
                <div class="nested-card"><span style="font-size:11px;color:var(--text-muted);">ISSUING BOARD</span><div style="font-weight:600;">${doc.board}</div></div>
              </div>
              <div class="nested-card">Hospital Affiliation: <strong>${doc.hospital}</strong> • Specialty: <strong>${doc.spec}</strong></div>
              <div class="row">
                <button class="btn btn-primary" onclick="verifyDoc(${doc.id},'Approved')">Approve Doctor</button>
                <button class="btn btn-danger" onclick="verifyDoc(${doc.id},'Denied')">Reject Application</button>
              </div>
            </div>
          </div>`;
      },

      48: () => `
        ${headerHtml('Infrastructure Telemetry', 'System & Job Health Monitoring', 'Real-time service status and background clinical notification workers.')}
        <div class="grid-3" style="margin-bottom:18px;">
          <div class="card row-between"><div><strong>Auth &amp; Care-Grant Gate</strong><div style="font-size:12px;color:var(--text-secondary);">18 ms avg latency</div></div>${statusPill('Healthy')}</div>
          <div class="card row-between"><div><strong>AI Intelligence Gateway</strong><div style="font-size:12px;color:var(--text-secondary);">240 ms avg latency</div></div>${statusPill('Healthy')}</div>
          <div class="card row-between"><div><strong>Calendar Sync Engine</strong><div style="font-size:12px;color:var(--text-secondary);">99.4% sync rate</div></div>${statusPill('Healthy')}</div>
        </div>
        <div class="card table-wrap">
          <table>
            <thead><tr><th>Background Job</th><th>Schedule</th><th>Last Run</th><th>Failure Rate</th><th>Action</th></tr></thead>
            <tbody>
              <tr><td>Dose Reminder Dispatch</td><td>Every 1 min</td><td>14s ago</td><td style="color:var(--sage);">0.01%</td><td><button class="btn btn-secondary btn-sm" onclick="notify('Job triggered')">Run Now</button></td></tr>
              <tr><td>Missed-Dose Prediction Batch</td><td>Hourly</td><td>22m ago</td><td style="color:var(--sage);">0.00%</td><td><button class="btn btn-secondary btn-sm" onclick="notify('Batch queued')">Run Now</button></td></tr>
              <tr><td>External ICS Calendar Sync</td><td>Every 15 min</td><td>6m ago</td><td style="color:var(--warning);">0.42%</td><td><button class="btn btn-secondary btn-sm" onclick="notify('Retrying failed syncs')">Retry Failed</button></td></tr>
            </tbody>
          </table>
        </div>`,

      49: () => `
        ${headerHtml('Immutable Compliance', 'Audit Logs', 'Forensic event trail of authentication, Care-Grant mutations, and clinical access.', `<button class="btn btn-secondary btn-sm" onclick="notify('Audit CSV exported')">Export Audit CSV</button>`)}
        <div class="card table-wrap">
          <table>
            <thead><tr><th>Timestamp (UTC)</th><th>Actor</th><th>Event Action</th><th>Target Resource</th><th>Outcome</th><th>Payload</th></tr></thead>
            <tbody>
              ${state.auditLogs.map((l, idx) => `
                <tr>
                  <td>${l.ts}</td><td>${l.actor}</td><td><code style="color:var(--sage);font-size:12px;">${l.action}</code></td><td>${l.target}</td><td>${statusPill(l.outcome)}</td>
                  <td><button class="btn btn-ghost btn-sm" onclick="showLogPayload(${idx})">Inspect JSON</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>`
    };

    // =========================================================================
    // 5. ROUTING & INTERACTIVE CONTROLLERS
    // =========================================================================
    function go(screenId) {
      state.screen = screenId;
      document.getElementById('sidebar').classList.remove('open');
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function setNode(k) { state.activeNode = k; render(); }

    function markDose(id, status) {
      const d = state.doses.find(x => x.id === id);
      if (d) {
        d.status = status;
        d.actual = status === 'Taken' ? new Date().toTimeString().slice(0, 5) : '—';
        notify(`${d.name} marked as ${status}`);
        render();
      }
    }

    function logSymptom() {
      const val = document.getElementById('symInput')?.value.trim() || 'Logged Symptom';
      state.symptoms.unshift({ id: Date.now(), date: 'Just now', name: val, region: 'General', severity: Number(state.symptomSeverity), duration: 'Ongoing', note: 'Logged via Ranger Command Center' });
      notify(`Symptom "${val}" saved`);
      render();
    }

    function sendAiPrompt(preset) {
      const input = document.getElementById('chatInput');
      const text = preset || input?.value.trim();
      if (!text) return;
      state.chatMessages.push({ from: 'user', text });
      state.chatMessages.push({
        from: 'ai',
        text: `Based on your tracked Power Capsules (91% adherence) and recent logs regarding "${text}", keeping your 08:00 and 21:30 windows consistent supports recovery. Please discuss persistent symptoms with Dr. Elena Rostova — this is informational guidance, not a diagnosis.`
      });
      if (input) input.value = '';
      render();
    }

    function revokeGrant(id) {
      const g = state.careGrants.find(x => x.id === id);
      if (g) {
        g.active = !g.active;
        notify(g.active ? `Care Grant re-enabled for ${g.doc}` : `Care Grant revoked for ${g.doc}`);
        render();
      }
    }

    function verifyDoc(id, status) {
      const v = state.verifyQueue.find(x => x.id === id);
      if (v) { v.status = status; notify(`${v.name} marked ${status}`); render(); }
    }

    function showLogPayload(idx) {
      const l = state.auditLogs[idx];
      openModal(`Audit Event • ${l.action}`, `<pre style="background:var(--bg-input);padding:14px;border-radius:12px;overflow:auto;color:var(--sage);font-size:12px;">${l.meta}</pre>`);
    }

    function confirmAction(title, desc, onConfirm) {
      openModal(title, `<p style="color:var(--text-secondary);margin-bottom:18px;">${desc}</p><div class="row-between"><button class="btn btn-secondary" onclick="closeModal()">Cancel</button><button class="btn btn-danger" id="confirmBtn">Confirm</button></div>`);
      document.getElementById('confirmBtn').onclick = () => { closeModal(); onConfirm(); notify('Action confirmed'); };
    }

    function openModal(title, html) {
      document.getElementById('modalBox').innerHTML = `<div class="row-between" style="margin-bottom:14px;"><strong style="font-size:16px;">${title}</strong><button class="icon-circle" onclick="closeModal()">✕</button></div>${html}`;
      document.getElementById('modalBackdrop').classList.add('open');
    }
    function closeModal() { document.getElementById('modalBackdrop').classList.remove('open'); }
    function toggleSidebar() { document.getElementById('sidebar').classList.toggle('open'); }

    let toastTimer;
    function notify(msg) {
      const el = document.getElementById('toast');
      document.getElementById('toastText').textContent = msg;
      el.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
    }

    function renderSidebar() {
      const q = (document.getElementById('navFilterInput').value || '').toLowerCase();
      const nav = document.getElementById('sidebarNav');
      let currentTitle = 'Command Center', currentRole = 'RANGER', avatarChar = 'D';

      nav.innerHTML = SCREEN_GROUPS.map(g => {
        const showGroup = state.roleFilter === 'all' || state.roleFilter === g.role || (state.roleFilter === 'ranger' && g.role === 'ranger');
        const items = g.items.filter(it => it.title.toLowerCase().includes(q) || String(it.id).includes(q));
        if (!showGroup && !q) return '';
        if (!items.length) return '';
        return `
          <div class="nav-group-label">${g.label}</div>
          ${items.map(it => {
            if (it.id === state.screen) {
              currentTitle = `${String(it.id).padStart(2,'0')} • ${it.title}`;
              currentRole = g.role.toUpperCase();
              avatarChar = g.role === 'doctor' ? 'E' : g.role === 'admin' ? 'A' : 'D';
            }
            return `
              <button class="nav-item ${it.id === state.screen ? 'active' : ''}" onclick="go(${it.id})">
                <span class="nav-num">${String(it.id).padStart(2,'0')}</span>
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${it.title}</span>
                <span class="nav-dot"></span>
              </button>`;
          }).join('')}`;
      }).join('');

      document.getElementById('breadcrumb').innerHTML = `RANGER MED-CORE / <span>${currentTitle}</span>`;
      document.getElementById('activeRoleBadge').textContent = currentRole;
      document.getElementById('topAvatar').textContent = avatarChar;
    }

    function render() {
      renderSidebar();
      const fn = PAGES[state.screen] || PAGES[6];
      document.getElementById('pageRoot').innerHTML = fn();
    }

    // Role tab quick-switchers
    document.querySelectorAll('.role-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.role-tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const r = btn.dataset.role;
        state.roleFilter = r === 'ranger' ? 'all' : r;
        if (r === 'auth') go(1);
        else if (r === 'doctor') go(37);
        else if (r === 'admin') go(45);
        else go(6);
      });
    });

    document.getElementById('navFilterInput').addEventListener('input', renderSidebar);
    render();
  </script>
</body>
</html>
```

## Verification Checklist of Generated Pages

  - Section A — Authentication (01–05): Login, Ranger Registration, Doctor
    Registration, Forgot Password, Reset Password.
  - Section B — Ranger Dashboard & Health Management (06–15): Ranger Command
    Center (with the interactive Orbital Biometric Silhouette + Split Score Card
    + Nested AI Insight Pill), Power Capsules Listing, Add/Edit/Details, Daily
    Dose Tracker (Taken/Upcoming/Skipped/Missed), Dose History Heatmap, Health
    Timeline, Symptom Logging, and Guided Symptom Checker with Safety
    Disclaimer.
  - Section C — AI & Intelligence (16–20): Live AI Health Assistant Chat,
    Capsule Explanation View, Missed-Dose Prediction, Weekly Health Insights,
    and Symptom Trends & Routines.
  - Section D — Doctors & Appointments (21–26): Doctor Directory, Profile,
    Availability, Appointment Booking (with Care-Grant Consent Toggle), Details,
    and History.
  - Section E — Hospitals & Calendar (27–30): Nearby Hospitals, Interactive Dark
    Vector Hospital Map, Morphin Grid Calendar, and Calendar Sync Settings.
  - Section F — Notifications & Settings (31–36): Notifications Center, Reminder
    Preferences, Ranger Profile, General Settings, Privacy & Consent, and
    Care-Grant Management.
  - Section G — Doctor Workspace (37–44): Doctor Dashboard, Profile &
    Availability Management, Appointments, Care-Grant-Scoped Ranger Patient
    List, Ranger Health Summary, Shared Symptoms & Meds, and Clinical
    Appointment Notes.
  - Section H — Health Admin Workspace (45–49): Health Admin Dashboard,
    Zero-Knowledge User Management, Split Doctor Verification Inspector, System
    & Job Health Monitoring, and Forensic Audit Logs with JSON Payload
    Inspection.
