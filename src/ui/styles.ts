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

.lmem-drawer {
  container-type: inline-size;
  min-height: 100%;
  padding: 14px 14px 28px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: radial-gradient(circle at 100% 0, color-mix(in srgb, var(--lmem-accent) 8%, transparent), transparent 34%), transparent;
}

.lmem-header {
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
}

.lmem-mark {
  width: 36px;
  height: 36px;
  padding: 7px;
  border: 1px solid color-mix(in srgb, var(--lmem-accent) 36%, var(--lmem-line));
  border-radius: 11px;
  color: var(--lmem-accent);
  background: linear-gradient(145deg, var(--lmem-accent-soft), var(--lmem-fill));
  display: flex;
  align-items: center;
  justify-content: center;
}
.lmem-mark svg, .lmem-icon svg { width: 100%; height: 100%; display: block; }
.lmem-icon { width: 14px; height: 14px; display: inline-flex; flex: 0 0 auto; }

.lmem-title-row { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.lmem-eyebrow { color: var(--lmem-accent); font-size: 10px; font-weight: 750; letter-spacing: .12em; text-transform: uppercase; }
.lmem-subtitle { color: var(--lmem-muted); font-size: 11px; margin-top: 2px; }

.lmem-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid var(--lmem-line);
  background: var(--lmem-fill);
  color: var(--lmem-muted);
  font-size: 10px;
  font-weight: 700;
  white-space: nowrap;
}
.lmem-pill-good { color: var(--lmem-success); border-color: color-mix(in srgb, var(--lmem-success) 35%, var(--lmem-line)); background: color-mix(in srgb, var(--lmem-success) 10%, transparent); }
.lmem-pill-accent { color: var(--lmem-accent); border-color: color-mix(in srgb, var(--lmem-accent) 35%, var(--lmem-line)); background: var(--lmem-accent-muted); }
.lmem-pill-warn { color: var(--lmem-warning); border-color: color-mix(in srgb, var(--lmem-warning) 35%, var(--lmem-line)); background: color-mix(in srgb, var(--lmem-warning) 10%, transparent); }
.lmem-pill-danger { color: var(--lmem-danger); border-color: color-mix(in srgb, var(--lmem-danger) 35%, var(--lmem-line)); background: color-mix(in srgb, var(--lmem-danger) 10%, transparent); }

.lmem-actions { display: inline-flex; align-items: center; gap: 4px; }

.lmem-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 30px;
  padding: 5px 10px;
  border: 1px solid var(--lmem-line);
  border-radius: 8px;
  background: var(--lmem-panel);
  color: var(--lmem-text);
  font-size: 11px;
  font-weight: 650;
  cursor: pointer;
  transition: all var(--lmem-transition);
}
.lmem-btn:hover:not(:disabled) { border-color: var(--lmem-line-hover); background: var(--lmem-raised); }
.lmem-btn:disabled { opacity: .45; cursor: not-allowed; }
.lmem-btn-primary { color: var(--lmem-accent-fg); background: var(--lmem-accent); border-color: var(--lmem-accent); }
.lmem-btn-primary:hover:not(:disabled) { background: var(--lmem-accent-hover); border-color: var(--lmem-accent-hover); }
.lmem-btn-danger { color: var(--lmem-danger); background: color-mix(in srgb, var(--lmem-danger) 8%, var(--lmem-panel)); border-color: color-mix(in srgb, var(--lmem-danger) 28%, var(--lmem-line)); }
.lmem-btn-quiet { min-height: 24px; padding: 3px 6px; border-color: transparent; background: transparent; color: var(--lmem-muted); }
.lmem-btn-quiet:hover:not(:disabled) { color: var(--lmem-text); background: var(--lmem-fill-hover); border-color: var(--lmem-line); }
.lmem-btn-sm { min-height: 24px; padding: 3px 7px; font-size: 10px; }

.lmem-nav {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--lmem-line);
  border-radius: 10px;
  background: var(--lmem-fill);
}
.lmem-nav-btn {
  appearance: none;
  border: 0;
  border-radius: 7px;
  padding: 6px 4px;
  background: transparent;
  color: var(--lmem-muted);
  font-size: 11px;
  font-weight: 650;
  cursor: pointer;
  transition: all var(--lmem-transition);
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lmem-nav-btn:hover { color: var(--lmem-text); background: var(--lmem-fill-hover); }
.lmem-nav-btn.active { color: var(--lmem-accent); background: var(--lmem-raised); box-shadow: 0 1px 4px rgba(0,0,0,.16); }

.lmem-subnav {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.lmem-subnav-btn {
  appearance: none;
  padding: 4px 9px;
  border-radius: 999px;
  border: 1px solid var(--lmem-line);
  background: var(--lmem-fill);
  color: var(--lmem-muted);
  font-size: 11px;
  font-weight: 650;
  cursor: pointer;
}
.lmem-subnav-btn.active {
  color: var(--lmem-accent);
  border-color: color-mix(in srgb, var(--lmem-accent) 45%, var(--lmem-line));
  background: var(--lmem-accent-muted);
}

.lmem-notice {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: var(--lmem-radius);
  border: 1px solid var(--lmem-line);
  background: var(--lmem-panel);
  color: var(--lmem-muted);
  font-size: 11px;
}
.lmem-notice-dot { width: 7px; height: 7px; border-radius: 50%; flex: 0 0 auto; background: var(--lmem-accent); }
.lmem-notice-success .lmem-notice-dot { background: var(--lmem-success); }
.lmem-notice-warning .lmem-notice-dot { background: var(--lmem-warning); }
.lmem-notice-error .lmem-notice-dot { background: var(--lmem-danger); }

.lmem-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 7px;
}
@container (max-width: 340px) {
  .lmem-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.lmem-kpi {
  padding: 8px 9px;
  border: 1px solid var(--lmem-line);
  border-radius: var(--lmem-radius);
  background: var(--lmem-panel);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.lmem-kpi-label { font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .07em; color: var(--lmem-dim); }
.lmem-kpi-val { font-size: 16px; font-weight: 750; font-variant-numeric: tabular-nums; color: var(--lmem-text); }
.lmem-kpi-sub { font-size: 9px; color: var(--lmem-muted); }

.lmem-card {
  padding: 11px 12px;
  border: 1px solid var(--lmem-line);
  border-radius: var(--lmem-radius-lg);
  background: var(--lmem-panel);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.lmem-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.lmem-section-title { font-size: 10px; font-weight: 750; letter-spacing: .09em; text-transform: uppercase; color: var(--lmem-muted); }

.lmem-item {
  padding: 9px 10px;
  border: 1px solid var(--lmem-line);
  border-radius: var(--lmem-radius);
  background: var(--lmem-fill);
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.lmem-item-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.lmem-item-title { font-size: 12px; font-weight: 700; color: var(--lmem-text); }
.lmem-item-body { font-size: 12px; color: var(--lmem-text); line-height: 1.5; white-space: pre-wrap; word-break: break-word; }
.lmem-item-meta { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; font-size: 10px; color: var(--lmem-dim); }

.lmem-epistemic-box {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 6px 8px;
  border-radius: var(--lmem-radius-sm);
  background: color-mix(in srgb, var(--lmem-accent) 6%, var(--lmem-panel));
  border: 1px solid color-mix(in srgb, var(--lmem-accent) 22%, var(--lmem-line));
  font-size: 11px;
}
.lmem-epistemic-row strong { color: var(--lmem-muted); font-size: 10px; text-transform: uppercase; letter-spacing: .04em; margin-right: 5px; }

.lmem-quote {
  padding: 6px 9px;
  border-left: 2px solid var(--lmem-accent);
  background: var(--lmem-panel);
  border-radius: 0 var(--lmem-radius-sm) var(--lmem-radius-sm) 0;
  font-style: italic;
  font-size: 12px;
}

.lmem-code {
  padding: 9px 10px;
  border-radius: var(--lmem-radius);
  border: 1px solid var(--lmem-line);
  background: var(--lmem-bg);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  line-height: 1.45;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 280px;
  overflow-y: auto;
}

.lmem-empty {
  padding: 14px;
  border: 1px dashed var(--lmem-line);
  border-radius: var(--lmem-radius);
  background: var(--lmem-fill);
  color: var(--lmem-dim);
  text-align: center;
  font-size: 11px;
}

.lmem-hero {
  padding: 20px 16px;
  border: 1px solid color-mix(in srgb, var(--lmem-accent) 28%, var(--lmem-line));
  border-radius: var(--lmem-radius-lg);
  background: linear-gradient(150deg, color-mix(in srgb, var(--lmem-accent) 9%, var(--lmem-panel)), var(--lmem-panel));
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
}
.lmem-hero h2 { font-size: 17px; }
.lmem-hero p { font-size: 12px; color: var(--lmem-muted); max-width: 360px; }
.lmem-chip-row { display: flex; flex-wrap: wrap; gap: 5px; justify-content: center; }

.lmem-form { display: flex; flex-direction: column; gap: 10px; }
.lmem-field { display: flex; flex-direction: column; gap: 4px; }
.lmem-field-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.lmem-label { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--lmem-muted); }
.lmem-hint { font-size: 10px; color: var(--lmem-dim); }
.lmem-input, .lmem-select, .lmem-textarea {
  width: 100%;
  padding: 7px 9px;
  border-radius: var(--lmem-radius-sm);
  border: 1px solid var(--lmem-line);
  background: var(--lmem-bg);
  color: var(--lmem-text);
  font-size: 12px;
}
.lmem-input:focus, .lmem-select:focus, .lmem-textarea:focus {
  outline: none;
  border-color: var(--lmem-accent);
}
.lmem-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 9px;
  border: 1px solid var(--lmem-line);
  border-radius: var(--lmem-radius-sm);
  background: var(--lmem-fill);
  cursor: pointer;
}
.lmem-toggle-copy { display: flex; flex-direction: column; gap: 1px; }
.lmem-toggle-copy strong { font-size: 12px; font-weight: 650; }
.lmem-toggle-copy span { font-size: 10px; color: var(--lmem-dim); }

.lmem-toolbar {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
`;
