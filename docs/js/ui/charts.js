// Grafici SVG/HTML leggeri, con tooltip al tocco e vista tabella.
import { html, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { fmtPct, fmtNum } from './common.js';

export function useWidth(initial = 340) {
  const ref = useRef(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    if (!ref.current) return undefined;
    const update = () => { if (ref.current) setW(Math.max(240, Math.round(ref.current.clientWidth))); };
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function useTip(containerRef) {
  const [tip, setTip] = useState(null);
  useEffect(() => {
    if (!tip) return undefined;
    const onDown = (e) => { if (containerRef.current && !containerRef.current.contains(e.target)) setTip(null); };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [tip]);
  const show = (x, y, width, content, key) => {
    const tx = x < 80 ? '-12px' : x > width - 80 ? 'calc(-100% + 12px)' : '-50%';
    setTip({ x, y, tx, content, key });
  };
  const node = tip ? html`<div class="tooltip" role="status" style=${`left:${tip.x}px; top:${tip.y - 8}px; transform: translate(${tip.tx}, -100%)`}>${tip.content}</div>` : null;
  return { tip, show, hide: () => setTip(null), node };
}

function barPath(x, y, w, h, r) {
  if (h <= 0.5) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}L${x},${y + rr}Q${x},${y} ${x + rr},${y}L${x + w - rr},${y}Q${x + w},${y} ${x + w},${y + rr}L${x + w},${y + h}Z`;
}

export function niceTicks(max, count = 4) {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((s) => s * mag).find((s) => s >= raw) || 10 * mag;
  const ticks = [];
  for (let v = 0; v <= max + step * 0.999; v += step) ticks.push(Math.round(v * 1000) / 1000);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

export function Legend({ items }) {
  return html`<div class="legend">${items.map((it) => html`<span><i class="sw" style=${`background:${it.color}`}></i>${it.label}</span>`)}</div>`;
}

export function TableView({ columns, rows, caption }) {
  return html`<details class="table-toggle">
    <summary>Mostra i valori in tabella</summary>
    <table class="data-table">
      ${caption ? html`<caption class="sr-only">${caption}</caption>` : null}
      <thead><tr>${columns.map((c) => html`<th class=${c.num ? 'num' : ''} scope="col">${c.label}</th>`)}</tr></thead>
      <tbody>${rows.map((r) => html`<tr>${columns.map((c) => html`<td class=${c.num ? 'num' : ''}>${c.get(r)}</td>`)}</tr>`)}</tbody>
    </table>
  </details>`;
}

/** Colonne impilate (es. giorni con attacco per mese, per tipo). */
export function StackedColumns({ data, series, height = 190, label }) {
  const [ref, width] = useWidth();
  const tip = useTip(ref);
  const m = { top: 12, right: 6, bottom: 24, left: 26 };
  const iw = width - m.left - m.right;
  const ih = height - m.top - m.bottom;
  const totals = data.map((d) => d.values.reduce((s, v) => s + v, 0));
  const ticks = niceTicks(Math.max(1, ...totals));
  const yMax = ticks[ticks.length - 1];
  const band = iw / Math.max(1, data.length);
  const bw = Math.max(4, Math.min(24, band * 0.62));
  const y = (v) => m.top + ih - (v / yMax) * ih;
  const every = Math.ceil(data.length / Math.max(1, Math.floor(iw / 38)));
  const showTip = (i) => {
    const d = data[i];
    const cx = m.left + band * i + band / 2;
    tip.show(cx, y(totals[i]), width, html`<div class="tt-title">${d.title || d.label}</div>
      <div><strong>${totals[i]}</strong> ${totals[i] === 1 ? 'giorno' : 'giorni'} con sintomi${d.extra ? html`, ${d.extra}` : null}</div>
      ${series.map((s, k) => html`<div class="tt-row"><i class="tt-key" style=${`background:${s.color}`}></i>${s.label}: ${d.values[k]}</div>`)}`, i);
  };
  return html`<div class="chart" ref=${ref}>
    <svg width=${width} height=${height} viewBox=${`0 0 ${width} ${height}`} role="img" aria-label=${label}>
      ${ticks.map((t) => html`<g key=${`t${t}`}>
        <line class="gridline" x1=${m.left} x2=${width - m.right} y1=${y(t)} y2=${y(t)} />
        <text x=${m.left - 6} y=${y(t) + 4} text-anchor="end">${t}</text></g>`)}
      ${data.map((d, i) => {
        const cx = m.left + band * i + band / 2;
        let acc = 0;
        const segs = [];
        d.values.forEach((v, k) => { if (v > 0) { segs.push({ k, from: acc, to: acc + v }); acc += v; } });
        return html`<g key=${d.label}>
          ${segs.map((s, j) => {
            const isTop = j === segs.length - 1;
            const top = y(s.to) + (isTop ? 0 : 1);
            const bottom = y(s.from) - (j === 0 ? 0 : 1);
            return html`<path class=${tip.tip && tip.tip.key === i ? 'mark-on' : ''} d=${barPath(cx - bw / 2, top, bw, bottom - top, isTop ? 4 : 0)} fill=${series[s.k].color} />`;
          })}
          ${i % every === 0 || i === data.length - 1 ? html`<text x=${cx} y=${height - 6} text-anchor="middle">${d.label}</text>` : null}
          <rect class="hit" x=${m.left + band * i} y=${m.top} width=${band} height=${ih} tabindex="0"
            aria-label=${`${d.title || d.label}: ${totals[i]} giorni con sintomi`}
            onClick=${() => showTip(i)} onFocus=${() => showTip(i)} onBlur=${tip.hide}
            onPointerEnter=${(e) => { if (e.pointerType === 'mouse') showTip(i); }} onPointerLeave=${(e) => { if (e.pointerType === 'mouse') tip.hide(); }} />
        </g>`;
      })}
      <line class="axisline" x1=${m.left} x2=${width - m.right} y1=${y(0)} y2=${y(0)} />
    </svg>
    ${tip.node}
  </div>`;
}

/**
 * Colonne con la frequenza di attacco per fascia.
 * rows: [{ label, n, onsets, rate, band? }]
 */
export function RateColumns({ rows, baseline, color = 'var(--accent)', height = 170, label, showN = true, unitLabel = 'giorni' }) {
  const [ref, width] = useWidth();
  const tip = useTip(ref);
  const m = { top: 14, right: 6, bottom: showN ? 38 : 24, left: 34 };
  const iw = width - m.left - m.right;
  const ih = height - m.top - m.bottom;
  const maxRate = Math.max(0.05, baseline || 0, ...rows.map((r) => r.rate || 0));
  const ticks = niceTicks(maxRate * 100, 4).map((t) => t / 100);
  const yMax = ticks[ticks.length - 1];
  const band = iw / Math.max(1, rows.length);
  const bw = Math.max(4, Math.min(24, band * 0.6));
  const y = (v) => m.top + ih - (v / yMax) * ih;
  const best = rows.reduce((bi, r, i) => (r.rate != null && (bi < 0 || r.rate > rows[bi].rate) ? i : bi), -1);
  const showTip = (i) => {
    const r = rows[i];
    tip.show(m.left + band * i + band / 2, r.rate != null ? y(r.rate) : y(0), width, html`<div class="tt-title">${r.title || r.label}</div>
      ${r.n ? html`<div><strong>${fmtPct(r.rate)}</strong> attacchi</div><div>${r.onsets} su ${r.n} ${unitLabel}</div>` : html`<div>Nessun giorno registrato</div>`}`, i);
  };
  const bandRows = rows.map((r, i) => (r.band ? i : -1)).filter((i) => i >= 0);
  return html`<div class="chart" ref=${ref}>
    <svg width=${width} height=${height} viewBox=${`0 0 ${width} ${height}`} role="img" aria-label=${label}>
      ${bandRows.length ? html`<rect class="band" x=${m.left + band * bandRows[0]} y=${m.top - 6} width=${band * (bandRows[bandRows.length - 1] - bandRows[0] + 1)} height=${ih + 6} rx="6" />` : null}
      ${ticks.map((t) => html`<g key=${`t${t}`}>
        <line class="gridline" x1=${m.left} x2=${width - m.right} y1=${y(t)} y2=${y(t)} />
        <text x=${m.left - 6} y=${y(t) + 4} text-anchor="end">${Math.round(t * 100)}%</text></g>`)}
      ${baseline != null ? html`<line class="refline" x1=${m.left} x2=${width - m.right} y1=${y(baseline)} y2=${y(baseline)} />` : null}
      ${rows.map((r, i) => {
        const cx = m.left + band * i + band / 2;
        const has = r.rate != null && r.n > 0;
        return html`<g key=${r.label}>
          ${has ? html`<path class=${tip.tip && tip.tip.key === i ? 'mark-on' : ''} d=${barPath(cx - bw / 2, y(r.rate), bw, y(0) - y(r.rate), 4)} fill=${color} />` : null}
          ${i === best && has ? html`<text class="halo" x=${cx} y=${y(r.rate) - 5} text-anchor="middle" style="font-weight:700; fill: var(--ink)">${fmtPct(r.rate)}</text>` : null}
          <text x=${cx} y=${height - (showN ? 20 : 6)} text-anchor="middle">${r.label}</text>
          ${showN ? html`<text x=${cx} y=${height - 5} text-anchor="middle" style="fill: var(--ink-3); font-size: 10px">${r.n ? `n ${r.n}` : '—'}</text>` : null}
          <rect class="hit" x=${m.left + band * i} y=${m.top} width=${band} height=${ih} tabindex="0"
            aria-label=${`${r.title || r.label}: ${r.n ? `${fmtPct(r.rate)}, ${r.onsets} attacchi su ${r.n} ${unitLabel}` : 'nessun dato'}`}
            onClick=${() => showTip(i)} onFocus=${() => showTip(i)} onBlur=${tip.hide}
            onPointerEnter=${(e) => { if (e.pointerType === 'mouse') showTip(i); }} onPointerLeave=${(e) => { if (e.pointerType === 'mouse') tip.hide(); }} />
        </g>`;
      })}
      <line class="axisline" x1=${m.left} x2=${width - m.right} y1=${y(0)} y2=${y(0)} />
      ${baseline != null ? html`<text class="halo" x=${width - m.right} y=${y(baseline) - 4} text-anchor="end" style="font-size:10px">media ${fmtPct(baseline)}</text>` : null}
    </svg>
    ${tip.node}
  </div>`;
}

/** Barre orizzontali ordinate (una serie). rows: [{label, n, pct}] */
export function RankedBars({ rows, color = 'var(--accent)', max = 8, total, unit = 'attacchi' }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return html`<p class="empty">Ancora nessun dato.</p>`;
  const shown = all ? rows : rows.slice(0, max);
  const top = Math.max(...rows.map((r) => r.pct || 0), 0.0001);
  return html`<div class="bars">
    ${shown.map((r) => html`<div class="bar-row" key=${r.id || r.label}>
      <span class="bar-label">${r.label}</span>
      <span class="bar-value"><strong>${fmtPct(r.pct)}</strong> (${r.n}${total ? ` su ${total}` : ''})</span>
      <span class="bar-track" aria-hidden="true"><span class="bar-fill" style=${`width:${Math.max(2, (r.pct / top) * 100)}%; --bar:${color}`}></span></span>
    </div>`)}
    ${rows.length > max ? html`<button type="button" class="link-btn" onClick=${() => setAll(!all)}>${all ? 'Mostra meno' : `Mostra tutti (${rows.length})`}</button>` : null}
    <span class="sr-only">Percentuali calcolate sul totale degli ${unit}.</span>
  </div>`;
}

const LOG_MIN = Math.log2(0.25);
const LOG_MAX = Math.log2(8);

function forestX(v, w, pad = 8) {
  const lv = Math.min(LOG_MAX, Math.max(LOG_MIN, Math.log2(v)));
  return pad + ((lv - LOG_MIN) / (LOG_MAX - LOG_MIN)) * (w - 2 * pad);
}

/** Riga del forest plot (rischio relativo con IC 95%, scala logaritmica). */
export function ForestStrip({ rr, lo, hi, emphasis }) {
  const [ref, width] = useWidth();
  const h = 22;
  const color = emphasis ? 'var(--accent)' : 'var(--ink-3)';
  const x1 = forestX(lo, width);
  const x2 = forestX(hi, width);
  const xr = forestX(rr, width);
  const x0 = forestX(1, width);
  return html`<div class="chart forest-plot" ref=${ref} aria-hidden="true">
    <svg width=${width} height=${h} viewBox=${`0 0 ${width} ${h}`}>
      <line class="refline" x1=${x0} x2=${x0} y1="0" y2=${h} />
      <line x1=${x1} x2=${x2} y1=${h / 2} y2=${h / 2} stroke=${color} stroke-width="2" stroke-linecap="round" />
      ${lo < 0.25 ? html`<path d=${`M${x1 + 5},${h / 2 - 4}L${x1},${h / 2}L${x1 + 5},${h / 2 + 4}`} fill="none" stroke=${color} stroke-width="2" />` : null}
      ${hi > 8 ? html`<path d=${`M${x2 - 5},${h / 2 - 4}L${x2},${h / 2}L${x2 - 5},${h / 2 + 4}`} fill="none" stroke=${color} stroke-width="2" />` : null}
      <circle cx=${xr} cy=${h / 2} r="5" fill=${color} stroke="var(--surface)" stroke-width="2" />
    </svg>
  </div>`;
}

export function ForestAxis() {
  const [ref, width] = useWidth();
  const ticks = [0.25, 0.5, 1, 2, 4, 8];
  return html`<div class="chart forest-axis" ref=${ref}>
    <svg width=${width} height="30" viewBox=${`0 0 ${width} 30`} role="img" aria-label="Scala del rischio relativo da 0,25 a 8; 1 significa nessuna differenza">
      <line class="axisline" x1="8" x2=${width - 8} y1="6" y2="6" />
      ${ticks.map((t) => html`<g key=${t}><line class="axisline" x1=${forestX(t, width)} x2=${forestX(t, width)} y1="3" y2="9" />
        <text x=${forestX(t, width)} y="22" text-anchor="middle">${fmtNum(t, 2)}</text></g>`)}
    </svg>
    <div class="legend"><span>← meno attacchi</span><span style="margin-left:auto">più attacchi →</span></div>
  </div>`;
}

/** Barra segmentata sottile (es. efficacia di un farmaco). parts: [{value, color, label}] */
export function MiniSegments({ parts }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  if (!total) return null;
  return html`<div class="seg-mini" role="img" aria-label=${parts.map((p) => `${p.label}: ${p.value}`).join(', ')}>
    ${parts.filter((p) => p.value > 0).map((p) => html`<span style=${`width:${(p.value / total) * 100}%; background:${p.color}`}></span>`)}
  </div>`;
}
