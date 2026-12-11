'use client';

import { Button } from '@/components/ui/button';
import './conversation-import-panel.css';

export type ConversationSheetCard = {
  name: string;
  kind?: string;
  ready?: boolean;
  status?: string;
  status_tone?: string;
  mapping?: string;
};

export type ConversationPreview = {
  filename?: string;
  format?: string;
  sheets?: ConversationSheetCard[];
  preview?: { respondent_id?: string; lines?: string[] };
  also_imports?: string[];
};

export function isConversationExportName(name: string): boolean {
  return /\.(xlsx|xlsm|xls|csv|tsv)$/i.test(name);
}

export function conversationImportLabel(selectedReady: number): string {
  if (selectedReady <= 0) return 'Import sheets';
  return `Import ${selectedReady} sheet${selectedReady === 1 ? '' : 's'}`;
}

export function readyConversationSheets(
  sheets: ConversationSheetCard[] | undefined
): ConversationSheetCard[] {
  return (sheets || []).filter(sheet => sheet.ready);
}

/** Paper L8 · Conversation import — sheet cards, Remesh note, preview, Import. */
export function ConversationImportPanel({
  preview,
  selected,
  onToggleSheet,
  onImport,
  busy,
}: {
  preview: ConversationPreview;
  selected: Set<string>;
  onToggleSheet: (name: string) => void;
  onImport: () => void;
  busy?: boolean;
}) {
  const sheets = preview.sheets || [];
  const selectedReady = sheets.filter(sheet => sheet.ready && selected.has(sheet.name)).length;
  const previewLines = preview.preview?.lines || [];
  const previewId = preview.preview?.respondent_id || '';

  return (
    <section className="conversation-import-panel" aria-label="Conversation import">
      <div className="conversation-import-head">
        <h3 className="conversation-import-title">
          Conversation data · {preview.filename || 'export'}
        </h3>
        <p className="conversation-import-lede">
          AI-moderated interviews, chatbot or text conversations
        </p>
      </div>

      <div className="conversation-import-sheets">
        {sheets.map(sheet => {
          const tone = sheet.status_tone || (sheet.ready ? 'ok' : 'warn');
          const canSelect = Boolean(sheet.ready);
          const isOn = selected.has(sheet.name);
          return (
            <Button
              key={sheet.name}
              type="button"
              className={`conversation-import-sheet${isOn && canSelect ? ' is-selected' : ''}`}
              disabled={!canSelect || busy}
              aria-pressed={canSelect ? isOn : undefined}
              onClick={() => canSelect && onToggleSheet(sheet.name)}
            >
              <div className="conversation-import-sheet-top">
                <span className="conversation-import-sheet-name">Sheet · {sheet.name}</span>
                <span
                  className={`conversation-import-sheet-status${
                    tone === 'warn' ? ' warn' : tone === 'muted' ? ' muted' : ''
                  }`}
                >
                  {sheet.status || (sheet.ready ? '✓ ready' : 'Needs fix')}
                </span>
              </div>
              <p className="conversation-import-sheet-map">{sheet.mapping || ''}</p>
            </Button>
          );
        })}
      </div>

      <div className="conversation-import-foot">
        <div className="conversation-import-also">
          <strong>Also imports</strong>
          <div className="conversation-import-also-row">
            <span>Remesh CSV · poll answers become segments</span>
            <span>re-import adds only new people</span>
          </div>
        </div>
        <div className="conversation-import-preview">
          <strong>{previewId ? `Preview · ${previewId}` : 'Preview'}</strong>
          {previewLines.slice(0, 2).map((line, index) => (
            <p
              key={`${index}-${line.slice(0, 24)}`}
              className={`conversation-import-preview-line${index === 1 ? ' is-answer' : ''}`}
            >
              {line}
            </p>
          ))}
        </div>
        <div className="conversation-import-actions">
          <Button
            type="button"
            className="sources-ink"
            disabled={busy || selectedReady === 0}
            onClick={onImport}
          >
            {conversationImportLabel(selectedReady)}
          </Button>
        </div>
      </div>
    </section>
  );
}
