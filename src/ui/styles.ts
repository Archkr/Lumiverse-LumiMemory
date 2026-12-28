export const LUMI_MEMORY_CSS = `
.lmem-root {
  --lmem-text: var(--lumiverse-text, #ececf2);
  --lmem-muted: var(--lumiverse-text-muted, #a3a5b4);
  --lmem-dim: var(--lumiverse-text-dim, #747788);
  --lmem-bg: var(--lumiverse-bg-deep, #111219);
  --lmem-panel: var(--lumiverse-bg-elevated, #191a23);
  --lmem-raised: var(--lumiverse-bg-hover, #22242f);
  --lmem-fill: var(--lumiverse-fill-subtle, rgba(255,255,255,.045));
  --lmem-fill-hover: var(--lumiverse-fill-hover, rgba(255,255,255,.075));
  --lmem-line: var(--lumiverse-border, rgba(255,255,255,.1));
  --lmem-line-hover: var(--lumiverse-border-hover, rgba(255,255,255,.18));
  --lmem-accent: var(--lumiverse-primary, #8b7cf6);
  --lmem-accent-hover: var(--lumiverse-primary-hover, #9b8eff);
  --lmem-accent-soft: var(--lumiverse-primary-light, rgba(139,124,246,.18));
  --lmem-accent-muted: var(--lumiverse-primary-muted, rgba(139,124,246,.1));
  --lmem-accent-fg: var(--lumiverse-primary-contrast, #fff);
  --lmem-success: var(--lumiverse-success, #69c79f);
  --lmem-warning: var(--lumiverse-warning, #e1a75c);
  --lmem-danger: var(--lumiverse-danger, #e17078);
  --lmem-radius-sm: var(--lumiverse-radius-sm, 6px);
  --lmem-radius: var(--lumiverse-radius-md, 9px);
  --lmem-radius-lg: var(--lumiverse-radius-lg, 13px);
  --lmem-radius-xl: var(--lumiverse-radius-xl, 18px);
  --lmem-transition: var(--lumiverse-transition-fast, 150ms ease);
  color: var(--lmem-text);
  font-family: var(--lumiverse-font-family, inherit);
  font-size: 13px;
  line-height: 1.48;
}

.lmem-root *, .lmem-root *::before, .lmem-root *::after { box-sizing: border-box; }
.lmem-root h1, .lmem-root h2, .lmem-root h3, .lmem-root p { margin: 0; }
.lmem-root :where(button, input, select, textarea) { font: inherit; }
.lmem-root :where(button) { color: inherit; }
.lmem-icon > svg, .lmem-mark > svg, .lmem-hero-emblem > svg { display: block; width: 100%; height: 100%; }

.lmem-drawer {
  container-type: inline-size;
  min-height: 100%;
  padding: 15px 14px 30px;
  display: flex;
  flex-direction: column;
  gap: 13px;
  background:
    radial-gradient(circle at 100% 0, color-mix(in srgb, var(--lmem-accent) 9%, transparent), transparent 34%),
    transparent;
}

/* Header */
.lmem-header {
  display: grid;
  grid-template-columns: 38px minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
}
.lmem-mark {
  width: 38px;
  height: 38px;
  padding: 8px;
  border: 1px solid color-mix(in srgb, var(--lmem-accent) 36%, var(--lmem-line));
  border-radius: 12px;
  color: var(--lmem-accent);
  background: linear-gradient(145deg, var(--lmem-accent-soft), var(--lmem-fill));
  box-shadow: inset 0 1px 0 rgba(255,255,255,.06), 0 8px 24px rgba(0,0,0,.16);
}
.lmem-brand-copy { min-width: 0; }
.lmem-title-row { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.lmem-eyebrow {
  color: var(--lmem-accent);
  font-size: 10px;
  font-weight: 750;
  letter-spacing: .13em;
  text-transform: uppercase;
}
.lmem-subtitle {
  color: var(--lmem-muted);
  font-size: 11px;
  margin-top: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lmem-tool-group {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--lmem-line);
  border-radius: 10px;
  background: var(--lmem-fill);
}

/* Icons & Icon Buttons */
.lmem-icon { width: 15px; height: 15px; display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; }
.lmem-icon-sm { width: 13px; height: 13px; }
.lmem-icon-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 28px;
  height: 28px;
  padding: 6px;
  border: 1px solid transparent;
  border-radius: 8px;
  color: var(--lmem-muted);
  background: transparent;
  cursor: pointer;
  transition: all var(--lmem-transition);
}
.lmem-icon-btn:hover:not(:disabled) { color: var(--lmem-text); background: var(--lmem-fill-hover); border-color: var(--lmem-line); }
.lmem-icon-btn.active { color: var(--lmem-accent); background: var(--lmem-accent-muted); border-color: color-mix(in srgb, var(--lmem-accent) 28%, var(--lmem-line)); }
.lmem-icon-btn.good { color: var(--lmem-success); }
.lmem-icon-btn.danger:hover:not(:disabled) { color: var(--lmem-danger); background: color-mix(in srgb, var(--lmem-danger) 10%, transparent); border-color: color-mix(in srgb, var(--lmem-danger) 28%, var(--lmem-line)); }
.lmem-icon-btn.primary { color: var(--lmem-accent-fg); background: var(--lmem-accent); border-color: var(--lmem-accent); }
.lmem-icon-btn.primary:hover:not(:disabled) { background: var(--lmem-accent-hover); border-color: var(--lmem-accent-hover); }
.lmem-icon-btn:disabled { opacity: .38; cursor: not-allowed; }
.lmem-icon-btn-xs { width: 24px; height: 24px; padding: 5px; border-radius: 6px; }

.lmem-root :is(.lmem-icon-btn, .lmem-nav-btn, .lmem-btn, .lmem-subnav-btn, .lmem-preset-chip):focus-visible {
  outline: 2px solid var(--lmem-accent);
  outline-offset: 2px;
}

/* Pills & Badges */
.lmem-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid var(--lmem-line);
  background: var(--lmem-fill);
  color: var(--lmem-muted);
  font-size: 9.5px;
  font-weight: 700;
  white-space: nowrap;
}
.lmem-scene-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  align-items: flex-start;
  min-width: 0;
}
.lmem-scene-pill {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  padding: 3px 9px;
  border-radius: 10px;
  border: 1px solid var(--lmem-line);
  background: var(--lmem-fill);
  color: var(--lmem-muted);
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.38;
  white-space: normal;
  overflow-wrap: anywhere;
}
.lmem-pill-good { color: var(--lmem-success); border-color: color-mix(in srgb, var(--lmem-success) 35%, var(--lmem-line)); background: color-mix(in srgb, var(--lmem-success) 10%, transparent); }
.lmem-pill-accent { color: var(--lmem-accent); border-color: color-mix(in srgb, var(--lmem-accent) 36%, var(--lmem-line)); background: var(--lmem-accent-muted); }
.lmem-pill-warn { color: var(--lmem-warning); border-color: color-mix(in srgb, var(--lmem-warning) 35%, var(--lmem-line)); background: color-mix(in srgb, var(--lmem-warning) 10%, transparent); }
.lmem-pill-danger { color: var(--lmem-danger); border-color: color-mix(in srgb, var(--lmem-danger) 35%, var(--lmem-line)); background: color-mix(in srgb, var(--lmem-danger) 10%, transparent); }

.lmem-mini-badge {
  padding: 1px 5px;
  border: 1px solid var(--lmem-line);
  border-radius: 5px;
  background: var(--lmem-panel);
  color: var(--lmem-dim);
  font-size: 8.5px;
  font-weight: 750;
  text-transform: uppercase;
  letter-spacing: .04em;
}
.lmem-mini-badge.accent { color: var(--lmem-accent); border-color: color-mix(in srgb, var(--lmem-accent) 30%, var(--lmem-line)); }
.lmem-mini-badge.good { color: var(--lmem-success); border-color: color-mix(in srgb, var(--lmem-success) 30%, var(--lmem-line)); }
.lmem-mini-badge.warn { color: var(--lmem-warning); border-color: color-mix(in srgb, var(--lmem-warning) 30%, var(--lmem-line)); }
.lmem-mini-badge.danger { color: var(--lmem-danger); border-color: color-mix(in srgb, var(--lmem-danger) 30%, var(--lmem-line)); }

/* Buttons */
.lmem-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 31px;
  padding: 6px 11px;
  border: 1px solid var(--lmem-line);
  border-radius: 8px;
  background: var(--lmem-panel);
  color: var(--lmem-text);
  font-size: 11px;
  font-weight: 650;
  cursor: pointer;
  transition: all var(--lmem-transition);
  white-space: nowrap;
}
.lmem-btn:hover:not(:disabled) { border-color: var(--lmem-line-hover); background: var(--lmem-raised); transform: translateY(-1px); }
.lmem-btn:disabled { opacity: .45; cursor: not-allowed; }
.lmem-btn-primary { color: var(--lmem-accent-fg); background: var(--lmem-accent); border-color: var(--lmem-accent); box-shadow: 0 2px 10px color-mix(in srgb, var(--lmem-accent) 22%, transparent); }
.lmem-btn-primary:hover:not(:disabled) { background: var(--lmem-accent-hover); border-color: var(--lmem-accent-hover); }
.lmem-btn-danger { color: var(--lmem-danger); background: color-mix(in srgb, var(--lmem-danger) 8%, var(--lmem-panel)); border-color: color-mix(in srgb, var(--lmem-danger) 28%, var(--lmem-line)); }
.lmem-btn-quiet { min-height: 26px; padding: 4px 8px; border-color: transparent; background: transparent; color: var(--lmem-muted); }
.lmem-btn-quiet:hover:not(:disabled) { color: var(--lmem-text); background: var(--lmem-fill-hover); border-color: var(--lmem-line); transform: none; }
.lmem-btn-sm { min-height: 25px; padding: 3px 8px; font-size: 10.5px; }

/* Navigation */
.lmem-nav {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--lmem-line);
  border-radius: 10px;
  background: var(--lmem-fill);
}
.lmem-nav-btn {
  appearance: none;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 0;
  min-height: 34px;
  border: 0;
  border-radius: 7px;
  padding: 6px 4px;
  background: transparent;
  color: var(--lmem-muted);
  font-size: 10.5px;
  font-weight: 650;
  cursor: pointer;
  transition: all var(--lmem-transition);
}
.lmem-nav-btn:hover { color: var(--lmem-text); background: var(--lmem-fill-hover); }
.lmem-nav-btn.active {
  color: var(--lmem-accent);
  background: var(--lmem-raised);
  box-shadow: 0 1px 4px rgba(0,0,0,.18), inset 0 1px 0 rgba(255,255,255,.04);
}
.lmem-nav-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@container (max-width: 390px) {
  .lmem-nav-btn { flex-direction: column; gap: 2px; padding: 6px 2px; font-size: 9px; }
}

/* Status & Notices */
.lmem-notice {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: start;
  gap: 8px;
  padding: 9px 10px;
  border-radius: var(--lmem-radius);
  border: 1px solid var(--lmem-line);
  background: var(--lmem-panel);
  color: var(--lmem-muted);
  font-size: 11px;
}
.lmem-notice-text { min-width: 0; overflow-wrap: anywhere; }
.lmem-subpanel {
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: 10px 11px;
  border: 1px solid var(--lmem-line);
  border-radius: var(--lmem-radius);
  background: var(--lmem-fill);
}
.lmem-notice-dot { width: 7px; height: 7px; margin-top: 5px; border-radius: 50%; flex: 0 0 auto; background: var(--lmem-accent); box-shadow: 0 0 0 3px var(--lmem-accent-muted); }
.lmem-notice-success .lmem-notice-dot { background: var(--lmem-success); box-shadow: 0 0 0 3px color-mix(in srgb, var(--lmem-success) 14%, transparent); }
.lmem-notice-warning .lmem-notice-dot { background: var(--lmem-warning); box-shadow: 0 0 0 3px color-mix(in srgb, var(--lmem-warning) 14%, transparent); }
.lmem-notice-error .lmem-notice-dot { background: var(--lmem-danger); box-shadow: 0 0 0 3px color-mix(in srgb, var(--lmem-danger) 14%, transparent); }

.lmem-live-banner {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 9px;
  align-items: center;
  padding: 9px 11px;
  border: 1px solid color-mix(in srgb, var(--lmem-accent) 32%, var(--lmem-line));
  border-radius: var(--lmem-radius);
  background: linear-gradient(120deg, var(--lmem-accent-muted), var(--lmem-panel));
}
.lmem-pulse {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--lmem-accent);
  box-shadow: 0 0 0 0 var(--lmem-accent-soft);
  animation: lmem-pulse 1.7s ease-out infinite;
}
@keyframes lmem-pulse {
  70% { box-shadow: 0 0 0 7px transparent; }
  100% { box-shadow: 0 0 0 0 transparent; }
}
@keyframes lmem-spin { to { transform: rotate(360deg); } }

/* Activation Hero */
.lmem-hero {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
  padding: 26px 18px;
  margin-top: 4px;
  border: 1px solid color-mix(in srgb, var(--lmem-accent) 26%, var(--lmem-line));
  border-radius: var(--lmem-radius-xl);
  background: linear-gradient(150deg, color-mix(in srgb, var(--lmem-accent) 10%, var(--lmem-panel)), var(--lmem-panel));
}
.lmem-hero::after {
  content: "";
  position: absolute;
  width: 190px;
  height: 190px;
  border-radius: 50%;
  right: -90px;
  top: -100px;
  background: var(--lmem-accent);
  filter: blur(75px);
  opacity: .11;
  pointer-events: none;
}
.lmem-hero-visual {
  position: relative;
  width: 84px;
  height: 84px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--lmem-accent);
}
.lmem-hero-emblem { width: 32px; height: 32px; z-index: 1; }
.lmem-hero-ring {
  position: absolute;
  inset: 4px;
  border: 1px solid color-mix(in srgb, var(--lmem-accent) 34%, transparent);
  border-radius: 50%;
}
.lmem-hero-ring.inner {
  inset: 16px;
  border-style: dashed;
  animation: lmem-spin 16s linear infinite;
}
.lmem-hero h2 { font-size: 19px; line-height: 1.2; letter-spacing: -.015em; }
.lmem-hero p { font-size: 12px; color: var(--lmem-muted); max-width: 380px; }
.lmem-chip-row { display: flex; flex-wrap: wrap; gap: 5px; justify-content: center; }

/* View & Cards */
.lmem-view { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.lmem-card {
  min-width: 0;
  padding: 12px 13px;
  border: 1px solid var(--lmem-line);
  border-radius: var(--lmem-radius-lg);
  background: var(--lmem-panel);
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.lmem-card-accent {
  background: linear-gradient(135deg, color-mix(in srgb, var(--lmem-accent) 6%, var(--lmem-panel)), var(--lmem-panel));
  border-color: color-mix(in srgb, var(--lmem-accent) 24%, var(--lmem-line));
}
.lmem-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.lmem-section-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 10px;
  font-weight: 750;
  letter-spacing: .09em;
  text-transform: uppercase;
  color: var(--lmem-muted);
}

/* KPI Grid */
.lmem-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 7px;
}
@container (max-width: 360px) {
  .lmem-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.lmem-kpi {
  padding: 9px 10px;
  border: 1px solid var(--lmem-line);
  border-radius: var(--lmem-radius);
  background: linear-gradient(160deg, var(--lmem-panel), var(--lmem-fill));
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.lmem-kpi-label { font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--lmem-dim); }
.lmem-kpi-val { font-size: 17px; font-weight: 780; font-variant-numeric: tabular-nums; line-height: 1.15; }
.lmem-kpi-val.good { color: var(--lmem-success); }
.lmem-kpi-val.accent { color: var(--lmem-accent); }
.lmem-kpi-sub { font-size: 9px; color: var(--lmem-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lmem-meter {
  height: 4px;
  border-radius: 999px;
  background: var(--lmem-fill-hover);
  overflow: hidden;
  margin-top: 2px;
}
.lmem-meter-fill { height: 100%; border-radius: 999px; background: var(--lmem-accent); transition: width 220ms ease; }
.lmem-meter-fill.good { background: var(--lmem-success); }

/* Scene Cast Pills */
.lmem-cast-rail { display: flex; flex-wrap: wrap; gap: 5px; }
.lmem-cast-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  padding: 3px 8px 3px 4px;
  border: 1px solid var(--lmem-line);
  border-radius: 999px;
  background: var(--lmem-fill);
  font-size: 11px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.lmem-cast-avatar {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--lmem-accent-soft);
  color: var(--lmem-accent);
  font-size: 8.5px;
  font-weight: 800;
}

/* Chronicle Timeline Spine & Collapsible Entries */
.lmem-timeline {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-left: 14px;
}
.lmem-timeline::before {
  content: "";
  position: absolute;
  left: 4px;
  top: 14px;
  bottom: 14px;
  width: 1.5px;
  background: linear-gradient(180deg, color-mix(in srgb, var(--lmem-accent) 45%, var(--lmem-line)), var(--lmem-line));
}
.lmem-chron-entry {
  position: relative;
  border: 1px solid var(--lmem-line);
  border-radius: var(--lmem-radius);
  background: var(--lmem-fill);
  overflow: hidden;
  transition: border-color var(--lmem-transition);
}
.lmem-chron-entry[open] { border-color: var(--lmem-line-hover); background: color-mix(in srgb, var(--lmem-panel) 75%, var(--lmem-fill)); }
.lmem-chron-entry::before {
  content: "";
  position: absolute;
  left: -13.5px;
  top: 15px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 2px solid var(--lmem-panel);
  background: var(--lmem-muted);
}
.lmem-chron-entry.tier-volume::before { background: var(--lmem-warning); box-shadow: 0 0 0 2px color-mix(in srgb, var(--lmem-warning) 28%, transparent); }
.lmem-chron-entry.tier-arc::before { background: var(--lmem-accent); box-shadow: 0 0 0 2px var(--lmem-accent-muted); }
.lmem-chron-entry.tier-chapter::before { background: var(--lmem-success); }

.lmem-chron-summary {
  list-style: none;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  align-items: center;
  padding: 9px 10px;
  cursor: pointer;
  user-select: none;
}
.lmem-chron-summary::-webkit-details-marker { display: none; }
.lmem-chron-summary:hover { background: var(--lmem-fill-hover); }
.lmem-chron-chevron { transition: transform var(--lmem-transition); color: var(--lmem-dim); }
.lmem-chron-entry[open] .lmem-chron-chevron { transform: rotate(180deg); }
.lmem-chron-body {
  padding: 0 11px 11px;
  border-top: 1px solid var(--lmem-line);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.lmem-chron-text { padding-top: 8px; font-size: 12px; line-height: 1.55; white-space: pre-wrap; word-break: break-word; }

/* Ledger Items */
.lmem-item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  padding: 10px 11px;
  border: 1px solid var(--lmem-line);
  border-radius: var(--lmem-radius);
  background: var(--lmem-fill);
  transition: border-color var(--lmem-transition);
}
.lmem-item:hover { border-color: var(--lmem-line-hover); }
.lmem-item.pinned { border-left: 2.5px solid var(--lmem-accent); }
.lmem-item.locked { background: linear-gradient(95deg, var(--lmem-accent-muted), var(--lmem-fill) 32%); }
.lmem-item-main { min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.lmem-item-title { font-size: 12.5px; font-weight: 700; }
.lmem-item-body { font-size: 12px; line-height: 1.5; white-space: pre-wrap; word-break: break-word; }
.lmem-item-meta { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; font-size: 10px; color: var(--lmem-dim); }
.lmem-item-rail { display: flex; flex-direction: column; gap: 2px; align-items: center; }

.lmem-quote {
  padding: 7px 10px;
  border-left: 2.5px solid var(--lmem-accent);
  background: var(--lmem-panel);
  border-radius: 0 var(--lmem-radius-sm) var(--lmem-radius-sm) 0;
  font-style: italic;
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.lmem-epistemic-box {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 7px 9px;
  border-radius: var(--lmem-radius-sm);
  background: var(--lmem-panel);
  border: 1px solid color-mix(in srgb, var(--lmem-accent) 22%, var(--lmem-line));
  font-size: 11px;
}
.lmem-epistemic-row { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; }
.lmem-epistemic-dot { width: 6px; height: 6px; border-radius: 50%; flex: 0 0 auto; align-self: center; }
.lmem-epistemic-dot.known { background: var(--lmem-success); }
.lmem-epistemic-dot.hidden { background: var(--lmem-warning); }
.lmem-epistemic-dot.false { background: var(--lmem-accent); }
.lmem-epistemic-label { font-size: 9.5px; font-weight: 750; text-transform: uppercase; letter-spacing: .04em; color: var(--lmem-muted); }

/* Compact Window Progress Strip & Scene Footer */
.lmem-strip {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 11px;
  border: 1px solid var(--lmem-line);
  border-radius: var(--lmem-radius);
  background: var(--lmem-panel);
  min-width: 0;
}
.lmem-strip-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.lmem-strip-count {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--lmem-text);
  font-variant-numeric: tabular-nums;
}
.lmem-scene-summary-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}
.lmem-scene-preview {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  color: var(--lmem-dim);
}

/* Search & Subnav */
.lmem-subnav {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--lmem-line);
  border-radius: 9px;
  background: var(--lmem-fill);
}
.lmem-subnav-btn {
  appearance: none;
  flex: 1 1 auto;
  padding: 5px 7px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: var(--lmem-muted);
  font-size: 10px;
  font-weight: 650;
  cursor: pointer;
  transition: all var(--lmem-transition);
  text-align: center;
  white-space: nowrap;
}
.lmem-subnav-btn:hover { color: var(--lmem-text); background: var(--lmem-fill-hover); }
.lmem-subnav-btn.active { color: var(--lmem-accent); background: var(--lmem-raised); box-shadow: 0 1px 3px rgba(0,0,0,.15); }

.lmem-search-wrap {
  position: relative;
  flex: 1;
  min-width: 120px;
}
.lmem-search-wrap > .lmem-icon {
  position: absolute;
  left: 9px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--lmem-dim);
  pointer-events: none;
}
.lmem-search-wrap > .lmem-input { padding-left: 29px; }

/* Visual Two-Zone Cache Bar */
.lmem-zone-bar {
  display: flex;
  height: 10px;
  border-radius: 999px;
  overflow: hidden;
  background: var(--lmem-fill-hover);
  border: 1px solid var(--lmem-line);
}
.lmem-zone-seg { height: 100%; transition: width 250ms ease; }
.lmem-zone-seg.prefix { background: linear-gradient(90deg, var(--lmem-success), color-mix(in srgb, var(--lmem-success) 75%, var(--lmem-accent))); }
.lmem-zone-seg.dynamic { background: var(--lmem-accent); }
.lmem-zone-seg.tail { background: var(--lmem-dim); opacity: .55; }
.lmem-zone-legend { display: flex; flex-wrap: wrap; gap: 10px; font-size: 10px; color: var(--lmem-muted); }
.lmem-legend-item { display: inline-flex; align-items: center; gap: 5px; }
.lmem-legend-swatch { width: 8px; height: 8px; border-radius: 3px; }

.lmem-code {
  padding: 10px 11px;
  border-radius: var(--lmem-radius);
  border: 1px solid var(--lmem-line);
  background: var(--lmem-bg);
  color: var(--lmem-muted);
  font-family: var(--lumiverse-font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 11px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 260px;
  overflow-y: auto;
  user-select: text;
}

/* Preset Chips & Mode Selector */
.lmem-preset-row { display: flex; flex-wrap: wrap; gap: 5px; }
.lmem-preset-chip {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border: 1px solid var(--lmem-line);
  border-radius: 999px;
  background: var(--lmem-fill);
  color: var(--lmem-muted);
  font-size: 10.5px;
  font-weight: 650;
  cursor: pointer;
  transition: all var(--lmem-transition);
}
.lmem-preset-chip:hover { color: var(--lmem-text); border-color: color-mix(in srgb, var(--lmem-accent) 45%, var(--lmem-line)); background: var(--lmem-accent-muted); }

.lmem-mode-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
}
@container (max-width: 340px) {
  .lmem-mode-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.lmem-mode-btn {
  appearance: none;
  padding: 7px 6px;
  border: 1px solid var(--lmem-line);
  border-radius: 8px;
  background: var(--lmem-fill);
  color: var(--lmem-muted);
  font-size: 11px;
  font-weight: 650;
  text-transform: capitalize;
  cursor: pointer;
  transition: all var(--lmem-transition);
}
.lmem-mode-btn:hover { color: var(--lmem-text); border-color: var(--lmem-line-hover); }
.lmem-mode-btn.active {
  color: var(--lmem-accent);
  border-color: color-mix(in srgb, var(--lmem-accent) 45%, var(--lmem-line));
  background: var(--lmem-accent-muted);
}

/* Capability Matrix */
.lmem-cap-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}
.lmem-cap {
  display: grid;
  grid-template-columns: 7px minmax(0, 1fr) auto;
  gap: 6px;
  align-items: center;
  padding: 5px 8px;
  border-radius: 7px;
  background: var(--lmem-fill);
  font-size: 10px;
}
.lmem-cap-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--lmem-danger); }
.lmem-cap.granted .lmem-cap-dot { background: var(--lmem-success); }
.lmem-cap strong { font-size: 9px; color: var(--lmem-dim); text-transform: uppercase; }

/* Forms, Controls & Switches */
.lmem-form { display: flex; flex-direction: column; gap: 10px; }
.lmem-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.lmem-field-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
@container (max-width: 340px) {
  .lmem-field-row { grid-template-columns: 1fr; }
}
.lmem-label { font-size: 10px; font-weight: 700; letter-spacing: .04em; color: var(--lmem-muted); }
.lmem-hint { font-size: 10.5px; color: var(--lmem-dim); line-height: 1.45; }
.lmem-control-slot { width: 100%; min-width: 0; }

.lmem-input, .lmem-select, .lmem-textarea {
  appearance: none;
  width: 100%;
  border-radius: 8px;
  border: 1px solid var(--lmem-line);
  background: var(--lmem-fill);
  color: var(--lmem-text);
  font-size: 12px;
  outline: none;
  transition: border-color var(--lmem-transition), background var(--lmem-transition), box-shadow var(--lmem-transition);
}
.lmem-input, .lmem-select { min-height: 33px; padding: 6px 9px; }
.lmem-textarea { padding: 8px 9px; line-height: 1.5; resize: vertical; }
.lmem-input:hover, .lmem-select:hover, .lmem-textarea:hover { border-color: var(--lmem-line-hover); }
.lmem-input:focus, .lmem-select:focus, .lmem-textarea:focus {
  border-color: var(--lmem-accent);
  background: var(--lmem-panel);
  box-shadow: 0 0 0 3px var(--lmem-accent-muted);
}
.lmem-select option { background: var(--lmem-panel); color: var(--lmem-text); }

.lmem-switch-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px;
  align-items: center;
  padding: 8px 0;
  border-top: 1px solid var(--lmem-line);
}
.lmem-switch-row:first-of-type { border-top: 0; padding-top: 2px; }
.lmem-switch-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.lmem-switch-copy strong { font-size: 11.5px; font-weight: 650; }
.lmem-switch-copy span { font-size: 10px; color: var(--lmem-muted); line-height: 1.4; }

/* Custom toggle fallback when host mountSwitch is unavailable */
.lmem-fallback-toggle { position: relative; display: inline-flex; cursor: pointer; }
.lmem-fallback-toggle input { position: absolute; opacity: 0; pointer-events: none; }
.lmem-fallback-track {
  position: relative;
  width: 34px;
  height: 19px;
  border: 1px solid var(--lmem-line-hover);
  border-radius: 999px;
  background: var(--lmem-fill);
  transition: all var(--lmem-transition);
}
.lmem-fallback-track::after {
  content: "";
  position: absolute;
  width: 13px;
  height: 13px;
  left: 2px;
  top: 2px;
  border-radius: 50%;
  background: var(--lmem-muted);
  transition: all var(--lmem-transition);
}
.lmem-fallback-toggle input:checked + .lmem-fallback-track { border-color: var(--lmem-accent); background: var(--lmem-accent); }
.lmem-fallback-toggle input:checked + .lmem-fallback-track::after { left: 17px; background: var(--lmem-accent-fg); }

.lmem-empty {
  padding: 16px 12px;
  border: 1px dashed var(--lmem-line);
  border-radius: var(--lmem-radius);
  background: var(--lmem-fill);
  color: var(--lmem-dim);
  text-align: center;
  font-size: 11px;
  line-height: 1.5;
}

.lmem-toolbar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.lmem-provenance { font-size: 10px; color: var(--lmem-dim); }
.lmem-provenance summary { cursor: pointer; user-select: none; }
.lmem-provenance blockquote {
  margin: 4px 0 0;
  padding: 5px 8px;
  border-left: 2px solid var(--lmem-line-hover);
  color: var(--lmem-muted);
  font-size: 10.5px;
}

/* Interactive Window Cadence Diagram */
.lmem-window-viz {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px 11px;
  border: 1px solid color-mix(in srgb, var(--lmem-accent) 26%, var(--lmem-line));
  border-radius: var(--lmem-radius);
  background: linear-gradient(135deg, color-mix(in srgb, var(--lmem-accent) 7%, var(--lmem-panel)), var(--lmem-fill));
}
.lmem-window-bar {
  display: flex;
  height: 24px;
  border-radius: 7px;
  overflow: hidden;
  border: 1px solid var(--lmem-line);
  font-size: 10px;
  font-weight: 700;
}
.lmem-window-seg {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 6px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: flex-grow 200ms ease;
}
.lmem-window-seg.seal {
  background: color-mix(in srgb, var(--lmem-accent) 28%, var(--lmem-panel));
  color: var(--lmem-text);
  border-right: 1px solid var(--lmem-line-hover);
}
.lmem-window-seg.keep {
  background: color-mix(in srgb, var(--lmem-success) 20%, var(--lmem-panel));
  color: var(--lmem-success);
}
.lmem-window-summary {
  font-size: 11px;
  color: var(--lmem-muted);
  line-height: 1.45;
}
.lmem-window-summary strong { color: var(--lmem-text); }

/* Collapsible Advanced Section */
.lmem-accordion {
  border: 1px solid var(--lmem-line);
  border-radius: var(--lmem-radius-lg);
  background: var(--lmem-panel);
  overflow: hidden;
}
.lmem-accordion-head {
  list-style: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 13px;
  cursor: pointer;
  user-select: none;
}
.lmem-accordion-head::-webkit-details-marker { display: none; }
.lmem-accordion-head:hover { background: var(--lmem-fill-hover); }
.lmem-accordion[open] .lmem-chron-chevron { transform: rotate(180deg); }
.lmem-accordion-body {
  padding: 2px 13px 13px;
  border-top: 1px solid var(--lmem-line);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.lmem-link-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border: 1px solid var(--lmem-line);
  border-radius: 999px;
  background: var(--lmem-fill);
  color: var(--lmem-muted);
  font-size: 10px;
  font-weight: 650;
  cursor: pointer;
  transition: all var(--lmem-transition);
}
.lmem-link-btn:hover { color: var(--lmem-accent); border-color: color-mix(in srgb, var(--lmem-accent) 40%, var(--lmem-line)); background: var(--lmem-accent-muted); }

@media (prefers-reduced-motion: reduce) {
  .lmem-root *, .lmem-root *::before, .lmem-root *::after {
    animation-duration: .01ms !important;
    transition-duration: .01ms !important;
  }
}
`;
