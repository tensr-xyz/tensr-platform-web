'use client';

import { Button } from '@/components/ui/button';
import { SidePanel } from '@/components/flow/side-panel';
import type { ProvenanceInspector } from '@/lib/number-trace';
import './provenance-inspector-panel.css';

const META_ROWS: { key: keyof ProvenanceInspector; label: string }[] = [
  { key: 'question', label: 'Question' },
  { key: 'countsAs', label: 'Counts as' },
  { key: 'group', label: 'Group' },
  { key: 'filter', label: 'Filter' },
  { key: 'weight', label: 'Weight' },
  { key: 'people', label: 'People' },
];

export type SetupAudit = {
  label: string;
  original_label: string;
  codes: { code: string; label: string; original_label: string }[];
  flags: string[];
};

/** Paper TEN-100 · Output · Provenance inspector — side panel for a clicked cell. */
export function ProvenanceInspectorPanel({
  inspector,
  setup,
  onClose,
  onShowRespondents,
  onComment,
  onCopyR,
  onRestoreQuestion,
}: {
  inspector: ProvenanceInspector;
  setup?: SetupAudit | null;
  onClose: () => void;
  onShowRespondents?: () => void;
  onComment?: () => void;
  onCopyR?: () => void;
  onRestoreQuestion?: () => void;
}) {
  return (
    <SidePanel id="tables-provenance" defaultWidth={400} className="tables-provenance">
      <div className="provenance-inspector" data-testid="provenance-inspector-panel">
        <div className="provenance-inspector-head">
          <div>
            <p className="provenance-inspector-kicker">Where this number came from</p>
            <p className="provenance-inspector-value">{inspector.value}</p>
            <p className="provenance-inspector-context">{inspector.context}</p>
          </div>
          <Button
            className="flow-btn provenance-inspector-close"
            type="button"
            aria-label="Close provenance"
            onClick={onClose}
          >
            ×
          </Button>
        </div>
        <div className="provenance-inspector-meta">
          {META_ROWS.map(row => (
            <div key={row.key} className="provenance-inspector-row">
              <span className="provenance-inspector-label">{row.label}</span>
              <span className="provenance-inspector-detail">{inspector[row.key]}</span>
            </div>
          ))}
        </div>
        {setup ? (
          <div className="provenance-inspector-block" data-testid="setup-audit">
            <strong>Set-up</strong>
            <p>
              {setup.label}
              {setup.original_label && setup.original_label !== setup.label
                ? ` · original ${setup.original_label}`
                : ''}
            </p>
            {setup.flags.length ? <p>{setup.flags.join(', ')}</p> : null}
            <ul>
              {setup.codes.map(row => (
                <li key={row.code}>
                  {row.code}: {row.label || '—'}
                  {row.original_label && row.original_label !== row.label
                    ? ` · original ${row.original_label}`
                    : ''}
                </li>
              ))}
            </ul>
            {onRestoreQuestion ? (
              <Button className="flow-btn" type="button" onClick={onRestoreQuestion}>
                Restore question
              </Button>
            ) : null}
          </div>
        ) : null}
        <div className="provenance-inspector-block">
          <strong>Test</strong>
          <p>{inspector.test}</p>
        </div>
        <div className="provenance-inspector-block">
          <strong>Run</strong>
          <p>
            {inspector.rChecked ? (
              <>
                {inspector.run.replace(/\s*·\s*Checked in R\s*$/, '')}
                {inspector.run.includes('Checked in R') ? ' · ' : ''}
                <span className="provenance-inspector-r">Checked in R ✓</span>
              </>
            ) : (
              inspector.run
            )}
          </p>
        </div>
        <div className="provenance-inspector-actions">
          {onShowRespondents ? (
            <Button className="flow-btn primary" type="button" onClick={onShowRespondents}>
              {inspector.showRespondentsLabel}
            </Button>
          ) : null}
          {onComment ? (
            <Button className="flow-btn" type="button" onClick={onComment}>
              Comment
            </Button>
          ) : null}
          {onCopyR ? (
            <Button className="flow-btn" type="button" onClick={onCopyR}>
              Copy R code
            </Button>
          ) : null}
        </div>
      </div>
    </SidePanel>
  );
}
