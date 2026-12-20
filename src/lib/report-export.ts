import type { AnalysisReport, AnalysisReportTable } from '@/lib/analysis-report-types';
import { exclusionCopy } from '@/lib/format-agent-analysis-report';
import { provenanceBannerText, provenanceTraceState } from '@/lib/analysis-runs';
import { errorBarFootnote } from '@/lib/chart-error-bars';

export type ReportExportIdentity = {
  runId?: string;
  datasetId?: string;
  contentFingerprint?: string;
  traceState?: string;
  traceBanner?: string | null;
};

export function exportIdentityFrom(args: {
  runId?: string;
  datasetId?: string;
  provenance?: Record<string, unknown> | null;
}): ReportExportIdentity {
  const p = args.provenance;
  const fp = p && typeof p.content_fingerprint === 'string' ? p.content_fingerprint : undefined;
  const state = provenanceTraceState(p);
  return {
    runId: args.runId,
    datasetId: args.datasetId,
    contentFingerprint: fp,
    traceState: state.kind,
    traceBanner: provenanceBannerText(state),
  };
}

function identityMarkdown(identity?: ReportExportIdentity | null): string[] {
  if (!identity) return [];
  const lines = ['## Identity', ''];
  if (identity.runId) lines.push(`- **Run id:** ${identity.runId}`);
  if (identity.datasetId) lines.push(`- **Dataset id:** ${identity.datasetId}`);
  if (identity.contentFingerprint) {
    lines.push(`- **Content fingerprint:** ${identity.contentFingerprint}`);
  }
  if (identity.traceState) lines.push(`- **Trace state:** ${identity.traceState}`);
  if (identity.traceBanner) {
    lines.push('', identity.traceBanner);
  }
  lines.push('');
  return lines;
}

function identityCsvPreamble(identity?: ReportExportIdentity | null): string {
  if (!identity) return '';
  const lines: string[] = [];
  if (identity.runId) lines.push(`# run_id: ${identity.runId}`);
  if (identity.datasetId) lines.push(`# dataset_id: ${identity.datasetId}`);
  if (identity.contentFingerprint) {
    lines.push(`# content_fingerprint: ${identity.contentFingerprint}`);
  }
  if (identity.traceState) lines.push(`# trace_state: ${identity.traceState}`);
  if (identity.traceBanner) lines.push(`# ${identity.traceBanner}`);
  return lines.length ? `${lines.join('\n')}\n\n` : '';
}

function identityHtmlBlock(identity?: ReportExportIdentity | null): string {
  if (!identity) return '';
  const bits: string[] = [];
  if (identity.runId) bits.push(`Run id: ${escHtml(identity.runId)}`);
  if (identity.datasetId) bits.push(`Dataset id: ${escHtml(identity.datasetId)}`);
  if (identity.contentFingerprint) {
    bits.push(`Content fingerprint: ${escHtml(identity.contentFingerprint)}`);
  }
  if (identity.traceState) bits.push(`Trace state: ${escHtml(identity.traceState)}`);
  if (identity.traceBanner) bits.push(escHtml(identity.traceBanner));
  if (!bits.length) return '';
  return `<section class="identity" style="margin:1rem 0 1.5rem;font-size:0.9rem;color:#334155">
    ${bits.map(b => `<p style="margin:0.25rem 0">${b}</p>`).join('\n')}
  </section>`;
}

function escCsv(cell: string): string {
  const s = String(cell);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function tableToCsvBlock(t: AnalysisReportTable): string {
  const lines = [t.columns.map(escCsv).join(','), ...t.rows.map(row => row.map(escCsv).join(','))];
  return [`## ${t.title}`, lines.join('\n')].join('\n');
}

export function reportTablesToCsv(
  report: AnalysisReport,
  identity?: ReportExportIdentity | null
): string {
  const tables = [...(report.spss_blocks ?? []), ...report.tables];
  const body = tables.length ? tables.map(tableToCsvBlock).join('\n\n') : '';
  return `${identityCsvPreamble(identity)}${body}`;
}

export function reportToMarkdown(
  report: AnalysisReport,
  identity?: ReportExportIdentity | null
): string {
  const lines: string[] = [
    `# ${report.meta.title}`,
    '',
    report.meta.subtitle ? `_${report.meta.subtitle}_` : '',
    '',
    `Generated: ${new Date(report.meta.generated_at).toLocaleString()}`,
    '',
    ...identityMarkdown(identity),
  ];

  if (report.summary) {
    lines.push('## Summary', '', report.summary, '');
  }

  if (report.metrics.length) {
    lines.push('## Key metrics', '');
    for (const m of report.metrics) {
      lines.push(`- **${m.label}:** ${m.value}${m.hint ? ` (${m.hint})` : ''}`);
    }
    lines.push('');
  }

  const charts = report.charts?.length ? report.charts : report.chart ? [report.chart] : [];
  if (charts.length) {
    lines.push('## Charts', '');
    for (const ch of charts) {
      if (!ch) continue;
      const title = ch.title || 'Chart';
      lines.push(`![${title}](chart:${encodeURIComponent(title)})`);
      lines.push(`*Figure: ${title}* (${ch.kind})`);
      lines.push('');
    }
  }

  const tables = [...(report.spss_blocks ?? []), ...report.tables];
  for (const t of tables) {
    lines.push(`## ${t.title}`, '');
    lines.push(`| ${t.columns.join(' | ')} |`);
    lines.push(`| ${t.columns.map(() => '---').join(' | ')} |`);
    for (const row of t.rows) {
      lines.push(`| ${row.join(' | ')} |`);
    }
    if (t.interpretation && !report.summary?.includes(t.interpretation)) {
      lines.push('', t.interpretation, '');
    }
    lines.push('');
  }

  if (report.trust.notes.length) {
    lines.push('## Notes', '');
    for (const n of report.trust.notes) lines.push(`- ${n}`);
    lines.push('');
  }

  if (report.trust.warnings.length) {
    lines.push('## Warnings', '');
    for (const w of report.trust.warnings) lines.push(`- ${w}`);
    lines.push('');
  }

  return lines.filter(line => line !== undefined).join('\n');
}

function escHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function chartToHtmlSnippet(chart: NonNullable<AnalysisReport['chart']>): string {
  const title = escHtml(chart.title || 'Chart');
  if (chart.kind === 'histogram' && chart.bins?.length) {
    const max = Math.max(...chart.bins.map(b => b.count), 1);
    const bars = chart.bins
      .map(b => {
        const h = Math.max(4, Math.round((b.count / max) * 120));
        return `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;flex:1;min-width:24px">
          <div style="height:${h}px;width:100%;background:#2563eb;border-radius:3px 3px 0 0" title="${b.count}"></div>
          <span style="font-size:10px;color:#64748b">${escHtml(String(b.start))}</span>
        </div>`;
      })
      .join('');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600;margin-bottom:0.5rem">${title}</figcaption>
      <div style="display:flex;align-items:flex-end;gap:4px;height:140px;border-bottom:1px solid #e2e8f0;padding:0 4px">${bars}</div>
      <p style="font-size:12px;color:#64748b;margin-top:0.35rem">${escHtml(chart.x_label)}</p></figure>`;
  }
  if (chart.kind === 'roc' || chart.kind === 'qq' || chart.kind === 'pp') {
    const raw = chart.points || [];
    if (!raw.length) {
      return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption></figure>`;
    }
    const unit = chart.kind !== 'qq';
    const minX = unit ? 0 : Math.min(...raw.map(point => point.x));
    const maxX = unit ? 1 : Math.max(...raw.map(point => point.x), minX + 1);
    const minY = unit ? 0 : Math.min(...raw.map(point => point.y));
    const maxY = unit ? 1 : Math.max(...raw.map(point => point.y), minY + 1);
    const pts = raw
      .map(point => {
        const x = ((point.x - minX) / (maxX - minX)) * 100;
        const y = 100 - ((point.y - minY) / (maxY - minY)) * 100;
        return `${x},${y}`;
      })
      .join(' ');
    const auc =
      chart.kind === 'roc' && chart.auc != null ? ` AUC ${Number(chart.auc).toFixed(3)}` : '';
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600;margin-bottom:0.5rem">${title}${escHtml(auc)}</figcaption>
      <svg viewBox="0 0 100 100" style="width:100%;height:160px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px">
        <polyline fill="none" stroke="#2563eb" stroke-width="1.5" points="${pts}" />
      </svg></figure>`;
  }
  if (chart.kind === 'density') {
    const points = chart.series?.[0]?.points ?? [];
    if (!points.length) {
      return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600;margin-bottom:0.5rem">${title}</figcaption></figure>`;
    }
    const maxY = Math.max(...points.map(point => point.y), 1);
    const minX = Math.min(...points.map(point => point.x));
    const maxX = Math.max(...points.map(point => point.x), minX + 1);
    const pts = points
      .map(point => `${((point.x - minX) / (maxX - minX)) * 100},${100 - (point.y / maxY) * 90}`)
      .join(' ');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600;margin-bottom:0.5rem">${title}</figcaption>
      <svg viewBox="0 0 100 100" style="width:100%;height:140px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px">
        <polyline fill="none" stroke="#2563eb" stroke-width="1.5" points="${pts}" />
      </svg></figure>`;
  }
  if (chart.kind === 'violin') {
    const labels = (chart.groups || []).map(group => escHtml(group.label)).join(', ');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
      <p style="font-size:13px;color:#334155">Violin groups: ${labels || 'none'}.</p></figure>`;
  }
  if (chart.kind === 'sankey') {
    const flowCount = (chart.links || []).length;
    const nodeLabels = (chart.nodes || [])
      .map(node => escHtml(node.name))
      .filter((name, index, all) => all.indexOf(name) === index)
      .join(', ');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
      <p style="font-size:13px;color:#334155">${flowCount} flow${flowCount === 1 ? '' : 's'}${
        nodeLabels ? `: ${nodeLabels}` : ''
      }.</p></figure>`;
  }
  if (chart.kind === 'bump') {
    const periods = (chart.periods || []).map(period => escHtml(period)).join(', ');
    const items = (chart.series || []).map(item => escHtml(item.name)).join(', ');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
      <p style="font-size:13px;color:#334155">Ranks of ${items || 'no items'} across ${periods || 'no periods'}.</p></figure>`;
  }
  if (chart.kind === 'stream') {
    const periods = (chart.periods || []).map(period => escHtml(period)).join(', ');
    const items = (chart.series || []).map(item => escHtml(item.name)).join(', ');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
      <p style="font-size:13px;color:#334155">Bands for ${items || 'no items'} across ${periods || 'no periods'}.</p></figure>`;
  }
  if (chart.kind === 'venn') {
    const [a, b] = chart.sets || [];
    const r = chart.regions;
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
      <p style="font-size:13px;color:#334155">Only ${escHtml(a?.label ?? '')}: ${r.only_a}; both: ${r.both}; only ${escHtml(b?.label ?? '')}: ${r.only_b}; neither: ${r.neither}.</p></figure>`;
  }
  if (chart.kind === 'palm') {
    const trees = (chart.trees || []).map(tree => escHtml(tree.name)).join(', ');
    const attrs = (chart.attributes || []).map(attr => escHtml(attr)).join(', ');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
      <p style="font-size:13px;color:#334155">Palm trees for ${trees || 'no cases'} across ${attrs || 'no attributes'}.</p></figure>`;
  }
  if (chart.kind === 'parallel') {
    const items = (chart.series || []).map(item => escHtml(item.name)).join(', ');
    const attrs = (chart.attributes || []).map(attr => escHtml(attr)).join(', ');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
      <p style="font-size:13px;color:#334155">Parallel coordinates for ${items || 'no cases'} across ${attrs || 'no attributes'}.</p></figure>`;
  }
  if (chart.kind === 'sparkline' || chart.kind === 'time_window') {
    const items = (chart.series || []).map(item => escHtml(item.name)).join(', ');
    const periods = (chart.periods || []).map(period => escHtml(String(period))).join(', ');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
      <p style="font-size:13px;color:#334155">${chart.kind === 'sparkline' ? 'Sparklines' : 'Time window'} for ${items || 'no items'} across ${periods || 'no periods'}.</p></figure>`;
  }
  if (chart.kind === 'pyramid') {
    const bands = (chart.bands || [])
      .map(band => `${escHtml(band.label)} (${Math.round(Number(band.value) || 0)})`)
      .join(', ');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
      <p style="font-size:13px;color:#334155">Pyramid stages: ${bands || 'none'}.</p></figure>`;
  }
  if (chart.kind === 'mekko') {
    const cols = (chart.columns || []).map(col => escHtml(col.label)).join(', ');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
      <p style="font-size:13px;color:#334155">Mekko columns: ${cols || 'none'}.</p></figure>`;
  }
  if (chart.kind === 'diverging_bar') {
    const cats = (chart.categories || []).map(cat => escHtml(cat)).join(', ');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
      <p style="font-size:13px;color:#334155">Diverging bars for ${cats || 'no categories'}.</p></figure>`;
  }
  if (chart.kind === 'bar_skews') {
    const labels = (chart.bars || []).map(bar => escHtml(bar.label)).join(', ');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
      <p style="font-size:13px;color:#334155">Bars with skew for ${labels || 'no categories'}.</p></figure>`;
  }
  if (chart.kind === 'bean') {
    const labels = (chart.groups || []).map(group => escHtml(group.label)).join(', ');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
      <p style="font-size:13px;color:#334155">Bean plot groups: ${labels || 'none'}.</p></figure>`;
  }
  if (chart.kind === 'histogram_2d') {
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
      <p style="font-size:13px;color:#334155">2D histogram of ${escHtml(chart.x_label || 'X')} × ${escHtml(chart.y_label || 'Y')}.</p></figure>`;
  }
  if (chart.kind === 'categorised_histogram') {
    const panels = (chart.panels || []).map(panel => escHtml(panel.label)).join(', ');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
      <p style="font-size:13px;color:#334155">Categorised histograms: ${panels || 'none'}.</p></figure>`;
  }
  if (chart.kind === 'bar_crosstab') {
    const cats = (chart.categories || []).map(cat => escHtml(cat)).join(', ');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
      <p style="font-size:13px;color:#334155">Bar crosstab for ${cats || 'no categories'}.</p></figure>`;
  }
  if (chart.kind === 'scatter') {
    const labels = (chart.points || [])
      .map(point => escHtml(String(point.label || '')))
      .filter(Boolean)
      .join(', ');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
      <p style="font-size:13px;color:#334155">Labelled points: ${labels || 'none'}.</p></figure>`;
  }
  if (chart.kind === 'bar_race') {
    const frames = (chart.frames || []).map(frame => escHtml(frame.period)).join(', ');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
      <p style="font-size:13px;color:#334155">Bar race frames: ${frames || 'none'}.</p></figure>`;
  }
  if (chart.kind === 'funnel') {
    const max = Math.max(...chart.values.map(v => Math.max(0, Number(v) || 0)), 1);
    const rows = chart.stages
      .map((stage, i) => {
        const v = Math.max(0, Number(chart.values[i] ?? 0));
        const w = Math.max(4, Math.round((v / max) * 100));
        const pct = Math.abs(v - Math.round(v)) < 0.05 ? `${Math.round(v)}%` : `${v.toFixed(1)}%`;
        return `<div style="display:flex;align-items:center;gap:8px;margin:4px 0">
          <span style="width:110px;text-align:right;font-size:12px;color:#64748b">${escHtml(stage)}</span>
          <div style="flex:1;display:flex;justify-content:center"><div style="height:16px;width:${w}%;background:#2563eb;opacity:${Math.max(0.35, 1 - i * 0.15)};border-radius:2px"></div></div>
          <span style="width:48px;font-size:12px;color:#52525b">${pct}</span>
        </div>`;
      })
      .join('');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600;margin-bottom:0.5rem">${title}</figcaption>
      <div>${rows}</div></figure>`;
  }
  if (chart.kind === 'heatmap') {
    const flat = chart.values.flat();
    const lo = Math.min(...flat, 0);
    const hi = Math.max(...flat, 1);
    const span = hi - lo || 1;
    const head = chart.columns
      .map(col => `<th style="font-size:12px;color:#64748b;padding:4px 8px">${escHtml(col)}</th>`)
      .join('');
    const body = chart.rows
      .map((row, ri) => {
        const cells = chart.columns
          .map((_, ci) => {
            const v = Number(chart.values[ri]?.[ci] ?? 0);
            const t = (v - lo) / span;
            const letter = String(chart.letters?.[ri]?.[ci] || '').trim();
            const significant = Boolean(letter);
            const pct =
              Math.abs(v - Math.round(v)) < 0.05 ? `${Math.round(v)}%` : `${v.toFixed(1)}%`;
            const ink = t > 0.55 ? '#fff' : significant ? '#1E6B58' : '#18181b';
            const border = significant ? 'border:2px solid #1E6B58;' : '';
            return `<td style="text-align:center;padding:6px 8px;font-size:12px;background:rgba(37,99,235,${(0.08 + 0.87 * t).toFixed(2)});color:${ink};${border}">${pct}${letter ? ` ${escHtml(letter)}` : ''}</td>`;
          })
          .join('');
        return `<tr><th style="text-align:right;font-size:12px;color:#64748b;padding:4px 8px">${escHtml(row)}</th>${cells}</tr>`;
      })
      .join('');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600;margin-bottom:0.5rem">${title}</figcaption>
      <table style="border-collapse:collapse"><thead><tr><th></th>${head}</tr></thead><tbody>${body}</tbody></table></figure>`;
  }
  if (chart.kind === 'word_cloud') {
    const values = chart.words.map(word => Math.abs(Number(word.value) || 0));
    const lo = values.length ? Math.min(...values) : 0;
    const hi = values.length ? Math.max(...values) : 1;
    const span = hi - lo || 1;
    const spans = chart.words
      .map(word => {
        const v = Math.abs(Number(word.value) || 0);
        const t = (v - lo) / span;
        const size = Math.round(12 + t * 28);
        const pct = Math.abs(v - Math.round(v)) < 0.05 ? `${Math.round(v)}%` : `${v.toFixed(1)}%`;
        return `<span style="display:inline-block;margin:4px 8px;font-size:${size}px;font-weight:${t > 0.55 ? 700 : 500};color:#1E6B58" title="${escHtml(word.label)}: ${pct}">${escHtml(word.label)}</span>`;
      })
      .join('');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600;margin-bottom:0.5rem">${title}</figcaption>
      <div style="text-align:center;line-height:1.6">${spans}</div></figure>`;
  }
  if (chart.kind === 'number_tile' || chart.kind === 'gauge') {
    const format = chart.format || 'plain';
    const cards = chart.tiles
      .map(tile => {
        const raw = Number(tile.value);
        const body =
          format === 'percent'
            ? `${Math.round(raw)}%`
            : format === 'signed'
              ? `${raw > 0 ? '+' : ''}${Math.round(raw)}`
              : String(Math.round(raw));
        const n =
          typeof tile.n === 'number' && Number.isFinite(tile.n)
            ? `<div style="font-size:12px;color:#71717a">n ${Math.round(tile.n)}</div>`
            : '';
        return `<div style="display:inline-block;min-width:140px;margin:8px;padding:20px 24px;border:1px solid #e4e4e7;border-radius:12px;text-align:center;background:#fafafa"><div style="font-size:36px;font-weight:700;color:#18181b">${escHtml(body)}</div><div style="font-size:13px;font-weight:500;color:#18181b;margin-top:6px">${escHtml(tile.label)}</div>${n}</div>`;
      })
      .join('');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600;margin-bottom:0.5rem">${title}</figcaption>
      <div style="text-align:center">${cards}</div></figure>`;
  }
  if (chart.kind === 'map') {
    const format = chart.format || 'plain';
    const rows = chart.regions
      .map(region => {
        const raw = Number(region.value);
        const body =
          format === 'percent'
            ? `${Math.round(raw)}%`
            : format === 'signed'
              ? `${raw > 0 ? '+' : ''}${Math.round(raw)}`
              : String(Math.round(raw));
        const where = region.region_id ? 'UK region' : 'Custom place';
        return `<tr><td style="padding:6px 10px"><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${escHtml(region.fill)};margin-right:8px"></span>${escHtml(region.label)}</td><td style="padding:6px 10px;text-align:right;font-weight:600">${escHtml(body)}</td><td style="padding:6px 10px;color:#71717a;font-size:12px">${escHtml(where)}</td></tr>`;
      })
      .join('');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600;margin-bottom:0.5rem">${title}</figcaption>
      <table style="border-collapse:collapse"><tbody>${rows}</tbody></table></figure>`;
  }
  if (
    chart.kind === 'bar_grouped' ||
    chart.kind === 'bar_stacked' ||
    chart.kind === 'bar_stacked_100' ||
    chart.kind === 'bar_horizontal' ||
    chart.kind === 'bar_diverging' ||
    chart.kind === 'bar' ||
    chart.kind === 'line' ||
    chart.kind === 'area' ||
    chart.kind === 'area_stacked' ||
    chart.kind === 'area_stacked_100'
  ) {
    const series = chart.series?.[0];
    const values = series?.values ?? [];
    const max = Math.max(...values.map(v => Math.abs(Number(v) || 0)), 1);
    if (
      (chart.kind === 'line' ||
        chart.kind === 'area' ||
        chart.kind === 'area_stacked' ||
        chart.kind === 'area_stacked_100') &&
      chart.categories?.length
    ) {
      const pts = chart.categories
        .map((cat, i) => {
          const v = Number(values[i] ?? 0);
          const x = ((i + 0.5) / chart.categories!.length) * 100;
          const y = 100 - Math.max(2, (Math.abs(v) / max) * 90);
          return `${x},${y}`;
        })
        .join(' ');
      return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600;margin-bottom:0.5rem">${title}</figcaption>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" style="width:100%;height:140px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px">
          <polyline fill="none" stroke="#2563eb" stroke-width="1.5" points="${pts}" />
        </svg>
        <p style="font-size:12px;color:#64748b;margin-top:0.35rem">${escHtml(chart.x_label)} → ${escHtml(chart.y_label)}</p>
        ${errorBarFootnote(chart) ? `<p style="font-size:12px;color:#64748b">${escHtml(errorBarFootnote(chart) || '')}</p>` : ''}
        </figure>`;
    }
    if (chart.kind === 'bar_horizontal' && chart.category_fills?.length) {
      const fills = chart.category_fills;
      const rows = (chart.categories ?? [])
        .map((cat, i) => {
          const v = Number(values[i] ?? 0);
          const w = Math.max(4, Math.round((Math.abs(v) / max) * 100));
          const fill = fills[i] || '#CFCFCB';
          const label = escHtml(cat);
          const pct =
            Math.abs(v - Math.round(v)) < 0.05 ? `${Math.round(v)}%` : `${Number(v).toFixed(1)}%`;
          return `<div style="display:flex;align-items:center;gap:8px;margin:4px 0">
            <span style="width:110px;text-align:right;font-size:12px;color:${
              cat === chart.highlight_category ? fill : '#64748b'
            };font-weight:${cat === chart.highlight_category ? 600 : 450}">${label}</span>
            <div style="height:14px;width:${w}%;max-width:320px;background:${fill};border-radius:2px" title="${escHtml(String(v))}"></div>
            <span style="font-size:12px;color:${
              cat === chart.highlight_category ? fill : '#52525b'
            };font-weight:${cat === chart.highlight_category ? 600 : 450}">${pct}</span>
          </div>`;
        })
        .join('');
      return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600;margin-bottom:0.5rem">${title}</figcaption>
        <div>${rows}</div>
        <p style="font-size:12px;color:#64748b;margin-top:0.35rem">${escHtml(chart.x_label || 'Percent')}</p>
        ${errorBarFootnote(chart) ? `<p style="font-size:12px;color:#64748b">${escHtml(errorBarFootnote(chart) || '')}</p>` : ''}
        </figure>`;
    }
    const bars = (chart.categories ?? [])
      .map((cat, i) => {
        const v = Number(values[i] ?? 0);
        const h = Math.max(4, Math.round((Math.abs(v) / max) * 120));
        return `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;flex:1;min-width:28px">
          <div style="height:${h}px;width:100%;background:#2563eb;border-radius:3px 3px 0 0" title="${escHtml(String(v))}"></div>
          <span style="font-size:10px;color:#64748b;text-align:center;max-width:64px;overflow:hidden;text-overflow:ellipsis">${escHtml(cat)}</span>
        </div>`;
      })
      .join('');
    return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600;margin-bottom:0.5rem">${title}</figcaption>
      <div style="display:flex;align-items:flex-end;gap:6px;height:140px;border-bottom:1px solid #e2e8f0;padding:0 4px">${bars}</div>
      <p style="font-size:12px;color:#64748b;margin-top:0.35rem">${escHtml(chart.x_label)} → ${escHtml(chart.y_label)}</p>
      ${errorBarFootnote(chart) ? `<p style="font-size:12px;color:#64748b">${escHtml(errorBarFootnote(chart) || '')}</p>` : ''}
      </figure>`;
  }
  return `<figure style="margin:1.25rem 0"><figcaption style="font-weight:600">${title}</figcaption>
    <p style="color:#64748b;font-size:13px">Chart available in the Tensr app (export PNG/SVG from the report view).</p></figure>`;
}

function simpleMarkdownToHtml(md: string): string {
  const escaped = escHtml(md);
  const withHeadings = escaped
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/(?:<li>.*<\/li>\n?)+/g, m => `<ul>${m}</ul>`)
    .replace(/\n\n/g, '</p><p>')
    .replace(/\n/g, '<br/>');
  return `<div class="narrative"><p>${withHeadings}</p></div>`;
}

/** Self-contained HTML report. Pass narrativeMarkdown from synthesize-report for LAMBDA-style prose. */
export function reportToHtml(
  report: AnalysisReport,
  options?: { narrativeMarkdown?: string | null; identity?: ReportExportIdentity | null }
): string {
  const charts = report.charts?.length ? report.charts : report.chart ? [report.chart] : [];
  const tables = [...(report.spss_blocks ?? []), ...report.tables];
  const generated = new Date(report.meta.generated_at).toLocaleString();
  const narrative = options?.narrativeMarkdown?.trim();

  const metricLis = report.metrics
    .map(
      m =>
        `<li><strong>${escHtml(m.label)}:</strong> ${escHtml(m.value)}${m.hint ? ` <span style="color:#64748b">(${escHtml(m.hint)})</span>` : ''}</li>`
    )
    .join('\n');

  const tableHtml = tables
    .map(t => {
      const head = t.columns.map(c => `<th>${escHtml(c)}</th>`).join('');
      const body = t.rows
        .map(row => `<tr>${row.map(c => `<td>${escHtml(String(c ?? ''))}</td>`).join('')}</tr>`)
        .join('\n');
      return `<section style="margin:1.75rem 0">
        <h2 style="font-size:1.1rem;margin:0 0 0.75rem">${escHtml(t.title)}</h2>
        <table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
        ${t.interpretation ? `<p style="margin-top:0.75rem;color:#334155">${escHtml(t.interpretation)}</p>` : ''}
      </section>`;
    })
    .join('\n');

  const methodBits: string[] = [];
  methodBits.push(
    `Analysis: <strong>${escHtml(report.meta.analysis_key)}</strong>${
      report.meta.spss_procedure ? ` (${escHtml(report.meta.spss_procedure)})` : ''
    }.`
  );
  if (report.case_exclusion_note) methodBits.push(escHtml(report.case_exclusion_note));
  for (const line of exclusionCopy(report.exclusion_summary)) methodBits.push(escHtml(line));
  if (report.analysis_log) {
    methodBits.push(
      `<pre style="white-space:pre-wrap;font-size:12px;margin:0.5rem 0 0">${escHtml(report.analysis_log.slice(0, 2500))}</pre>`
    );
  }
  for (const n of report.trust?.notes ?? []) methodBits.push(escHtml(n));
  for (const w of report.trust?.warnings ?? []) methodBits.push(`Warning: ${escHtml(w)}`);
  for (const a of report.assumption_checks?.interpretations ?? []) {
    if (a) methodBits.push(escHtml(String(a)));
  }

  const bodyMain = narrative
    ? `${simpleMarkdownToHtml(narrative)}
       ${charts.map(c => (c ? chartToHtmlSnippet(c) : '')).join('\n')}
       ${tableHtml}`
    : `${
        report.summary
          ? `<div class="answer"><strong>Answer</strong><p style="margin:0.4rem 0 0">${escHtml(report.summary)}</p></div>`
          : ''
      }
      ${metricLis ? `<h2>Key results</h2><ul>${metricLis}</ul>` : ''}
      ${charts.map(c => (c ? chartToHtmlSnippet(c) : '')).join('\n')}
      ${tableHtml}
      <section class="methods">
        <h2 style="margin-top:0;font-size:1.1rem">Methodology</h2>
        <ul>${methodBits.map(b => `<li>${b}</li>`).join('')}</ul>
      </section>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escHtml(report.meta.title)}</title>
<style>
  body { font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; color: #0f172a; max-width: 820px; margin: 2rem auto; padding: 0 1.25rem 3rem; line-height: 1.55; }
  h1 { font-size: 1.75rem; margin: 0 0 0.35rem; }
  h2 { font-size: 1.2rem; margin: 1.5rem 0 0.6rem; }
  h3 { font-size: 1.05rem; margin: 1.1rem 0 0.45rem; }
  .sub { color: #64748b; margin: 0 0 1.25rem; }
  .answer { background: #f8fafc; border-left: 4px solid #2563eb; padding: 0.9rem 1rem; margin: 1.25rem 0; }
  .narrative { margin: 1rem 0 1.5rem; }
  table { width: 100%; border-collapse: collapse; font-size: 0.92rem; }
  th, td { border: 1px solid #e2e8f0; padding: 0.4rem 0.55rem; text-align: left; }
  th { background: #f1f5f9; }
  .meta { font-size: 0.85rem; color: #64748b; }
  .methods { background: #fffbeb; border: 1px solid #fde68a; padding: 0.9rem 1rem; margin-top: 2rem; }
  ul { padding-left: 1.2rem; }
</style>
</head>
<body>
  <p class="meta">Generated by Tensr · ${escHtml(generated)}</p>
  <h1>${escHtml(report.meta.title)}</h1>
  ${report.meta.subtitle ? `<p class="sub">${escHtml(report.meta.subtitle)}</p>` : ''}
  ${identityHtmlBlock(options?.identity)}
  ${bodyMain}
</body>
</html>`;
}

export async function downloadReportXlsx(
  report: AnalysisReport,
  options: {
    provenance?: Record<string, unknown> | null;
    datasetId?: string;
    raw?: Record<string, unknown> | null;
  } = {}
): Promise<void> {
  const { tensrApiUrl } = await import('@/lib/tensr-api-url');
  const { getStytchBearerForTensrApi } = await import('@/utils/auth');
  const token = getStytchBearerForTensrApi();
  const res = await fetch(tensrApiUrl('/reports/export.xlsx'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      report,
      provenance: options.provenance ?? null,
      dataset_id: options.datasetId ?? null,
      raw: options.raw ?? null,
    }),
  });
  if (!res.ok) {
    throw new Error(`Excel export failed (${res.status})`);
  }
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const named = disposition.match(/filename="([^"]+)"/);
  const slug = report.meta.title.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'report';
  const filename = named?.[1] || `${slug}.xlsx`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function pipelineExportRequest(args: {
  runId?: string;
  relatedRunIds?: string[];
  toolTrace?: Array<Record<string, unknown>>;
  style?: string;
  decimals?: number | null;
  /** Single-result academic exports omit Methods / How to read / R script (TEN-251 C4). */
  includeMethods?: boolean;
}): Record<string, unknown> {
  const ids = [args.runId, ...(args.relatedRunIds ?? [])].filter((id): id is string => Boolean(id));
  const unique = [...new Set(ids)];
  const body: Record<string, unknown> = {};
  if (unique.length > 1) body.run_ids = unique;
  else if (unique.length === 1) body.run_id = unique[0];
  else if (args.toolTrace?.length) body.tool_trace = args.toolTrace;
  else throw new Error('Nothing saved to export');
  if (args.style) body.style = args.style;
  // One result → compact academic Word/PDF by default (no Survey report wrapper).
  if (unique.length <= 1) {
    body.include_methods = args.includeMethods === true;
  } else if (args.includeMethods != null) {
    body.include_methods = args.includeMethods;
  }
  if (typeof args.decimals === 'number' && Number.isFinite(args.decimals)) {
    body.decimals = Math.max(0, Math.min(6, Math.round(args.decimals)));
  }
  return body;
}

/** One saved step so a report that was never stored as a run can still be exported. */
export function toolTraceFromReport(report: AnalysisReport): Array<Record<string, unknown>> {
  const tables = report.tables.map(table =>
    [table.title, table.columns.join('\t'), ...table.rows.map(row => row.join('\t'))]
      .filter(Boolean)
      .join('\n')
  );
  const markdown = [report.summary, ...tables].filter(Boolean).join('\n\n');
  return [
    {
      name: 'run_analysis',
      args: {
        analysis_type: report.meta.analysis_key,
        why_this_test: report.meta.title,
        request_body: {},
      },
      result: { answer_markdown: markdown || report.meta.title },
    },
  ];
}

export function bannerSpecId(
  report: AnalysisReport,
  raw?: Record<string, unknown> | null
): string | null {
  if (report.meta.analysis_key !== 'banner_table') return null;
  const piles: unknown[] = [raw, raw?.result, raw?.spec];
  for (const pile of piles) {
    if (!pile || typeof pile !== 'object') continue;
    const specId = (pile as { spec_id?: unknown }).spec_id;
    if (typeof specId === 'string' && specId) return specId;
  }
  return null;
}

export async function downloadPipelineReport(
  format: 'docx' | 'pdf' | 'html',
  body: Record<string, unknown>
): Promise<void> {
  const { tensrApiUrl } = await import('@/lib/tensr-api-url');
  const { getStytchBearerForTensrApi } = await import('@/utils/auth');
  const token = getStytchBearerForTensrApi();
  const res = await fetch(tensrApiUrl(`/datasets/reports/pipeline/export?format=${format}`), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Report export failed (${res.status})`);
  }
  const blob = await res.blob();
  const filename =
    format === 'pdf' ? 'report.pdf' : format === 'html' ? 'report.html' : 'report.docx';
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadTextFile(
  content: string,
  filename: string,
  mime = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
