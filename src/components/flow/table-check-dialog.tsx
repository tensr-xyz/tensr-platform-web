'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/rest';
import { checkDatasetTables, type TableCheckReport } from '@/lib/dataset-data-ops';
import {
  TABLE_CHECK_ACCEPT,
  TABLE_CHECK_FILE_HELP,
  canUseCorrected,
  checkTitleLine,
  downloadTextFile,
  fileStem,
  fixAllLabel,
  formatGridValue,
  tableCauseExplanation,
  tableCauseHeadline,
  tableCheckCards,
  tableCheckGrid,
  tableCheckReportCsv,
  tableHeading,
  tableListLine,
  tablesNeedingALook,
} from '@/lib/table-check-panel';
import { downloadCorrectedTablesXlsx } from '@/lib/table-check-xlsx';

const COMMENTARY_ENTRY = -1;

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result || '');
      const comma = value.indexOf(',');
      resolve(comma >= 0 ? value.slice(comma + 1) : value);
    };
    reader.onerror = () => reader.error && reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Paper 10b · the check report: summary cards, tables with differences, and one table's numbers side by side. */
export function TableCheckReportView({
  report,
  datasetName,
  projectName,
}: {
  report: TableCheckReport;
  datasetName?: string;
  projectName?: string;
}) {
  const needing = useMemo(() => tablesNeedingALook(report), [report]);
  const [intended, setIntended] = useState<Set<number>>(() => new Set());
  const [showTheirs, setShowTheirs] = useState(false);
  const [selected, setSelected] = useState<number>(needing[0] ?? COMMENTARY_ENTRY);
  const flagged = (report.commentary || []).filter(item => item.status !== 'matched');
  const open = needing.filter(index => !intended.has(index));
  const fixable = open.filter(index => canUseCorrected(report.tables[index]));
  const cards = tableCheckCards(report);
  const stem = fileStem(report.filename);

  const table = selected >= 0 ? report.tables[selected] : undefined;
  const grid = table ? tableCheckGrid(table) : null;

  return (
    <div className="table-check">
      <div className="table-check-head">
        <div>
          <div className="table-check-eyebrow">
            {projectName ? `${projectName} · ` : ''}Check tables
          </div>
          <div className="table-check-title">{checkTitleLine(report.filename, datasetName)}</div>
        </div>
        <div className="table-check-head-actions">
          <Button
            type="button"
            className="table-check-secondary"
            onClick={() =>
              downloadTextFile(`${stem}-check-report.csv`, tableCheckReportCsv(report))
            }
          >
            Download check report
          </Button>
          <Button
            type="button"
            className="table-check-primary"
            disabled={fixable.length === 0}
            onClick={() => {
              void downloadCorrectedTablesXlsx(
                `${stem}-corrected.xlsx`,
                fixable.map(index => report.tables[index])
              );
            }}
          >
            {fixAllLabel(fixable.length)}
          </Button>
        </div>
      </div>

      <div className="table-check-cards" role="list">
        {cards.map(card => (
          <div key={card.key} className="table-check-card" role="listitem">
            <div className={`table-check-card-value ${card.tone}`}>{card.value}</div>
            <div className="table-check-card-label">{card.label}</div>
          </div>
        ))}
      </div>

      {report.ok ? (
        <p className="table-check-allclear">Every number in this file matches the data.</p>
      ) : (
        <div className="table-check-body">
          <nav className="table-check-rail" aria-label="Tables with differences">
            <div className="table-check-rail-label">Tables with differences</div>
            {needing.map(index => {
              const item = report.tables[index];
              const done = intended.has(index);
              return (
                <Button
                  key={`${item.title}-${index}`}
                  type="button"
                  className={`table-check-item${selected === index ? ' active' : ''}${
                    done ? ' done' : ''
                  }`}
                  aria-current={selected === index}
                  onClick={() => {
                    setSelected(index);
                    setShowTheirs(false);
                  }}
                >
                  <span className="table-check-item-title">{tableHeading(item)}</span>
                  <span className="table-check-item-line">
                    {done ? 'Marked as intended' : tableListLine(item)}
                  </span>
                </Button>
              );
            })}
            {flagged.length ? (
              <Button
                type="button"
                className={`table-check-item${selected === COMMENTARY_ENTRY ? ' active' : ''}`}
                aria-current={selected === COMMENTARY_ENTRY}
                onClick={() => setSelected(COMMENTARY_ENTRY)}
              >
                <span className="table-check-item-title">Numbers in the text</span>
                <span className="table-check-item-line">
                  {flagged.length === 1 ? '1 number' : `${flagged.length} numbers`} · not backed by
                  a table
                </span>
              </Button>
            ) : null}
          </nav>

          <section className="table-check-detail" aria-live="polite">
            {table && grid ? (
              <>
                <h3 className="table-check-detail-title">{tableHeading(table)}</h3>
                {grid.rows.length ? (
                  <div className="table-check-grid" role="table" aria-label={table.title}>
                    <div className="table-check-grid-row head" role="row">
                      <span role="columnheader" className="table-check-grid-stub" />
                      {grid.banners.map(banner => (
                        <span role="columnheader" key={banner}>
                          {showTheirs ? banner : `${banner} (theirs → ours)`}
                        </span>
                      ))}
                    </div>
                    {grid.rows.map(row => (
                      <div className="table-check-grid-row" role="row" key={row.label}>
                        <span role="rowheader" className="table-check-grid-stub">
                          {row.label}
                        </span>
                        {row.cells.map((cell, position) => {
                          if (!cell) return <span role="cell" key={position} />;
                          const theirs =
                            cell.raw.trim() || formatGridValue(cell.theirs, row.statistic);
                          const ours = formatGridValue(cell.ours, row.statistic);
                          if (
                            showTheirs ||
                            cell.status === 'matched' ||
                            cell.status === 'rounding'
                          ) {
                            return (
                              <span role="cell" key={position}>
                                {showTheirs ? theirs : ours}
                                {!showTheirs ? <span className="table-check-tick"> ✓</span> : null}
                              </span>
                            );
                          }
                          if (cell.status === 'cant_tell') {
                            return (
                              <span role="cell" key={position} className="unclear">
                                {theirs} · can&apos;t tell
                              </span>
                            );
                          }
                          return (
                            <span role="cell" key={position}>
                              <s className="table-check-theirs">{theirs}</s>{' '}
                              <strong className="table-check-ours">{ours}</strong>
                            </span>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                ) : null}
                <div className="table-check-cause">
                  <strong>Likely cause: {tableCauseHeadline(table)}</strong>
                  <span>{tableCauseExplanation(table, report)}</span>
                </div>
                <div className="table-check-detail-actions">
                  <Button
                    type="button"
                    className="table-check-secondary"
                    onClick={() => setShowTheirs(current => !current)}
                  >
                    {showTheirs ? 'Show differences' : 'Show their table'}
                  </Button>
                  <Button
                    type="button"
                    className="table-check-secondary"
                    disabled={intended.has(selected)}
                    onClick={() => setIntended(current => new Set(current).add(selected))}
                  >
                    Mark as intended
                  </Button>
                  <Button
                    type="button"
                    className="table-check-primary"
                    disabled={!canUseCorrected(table)}
                    onClick={() => {
                      void downloadCorrectedTablesXlsx(
                        `${stem}-${(table.location || table.title).replace(/[^\w]+/g, '-')}-corrected.xlsx`,
                        [table]
                      );
                    }}
                  >
                    Use corrected table
                  </Button>
                </div>
              </>
            ) : (
              <>
                <h3 className="table-check-detail-title">Numbers in the text</h3>
                <ul className="table-check-quotes">
                  {flagged.map((item, position) => (
                    <li key={`${item.location}-${item.raw}-${position}`}>
                      <span className="table-check-quote-where">{item.location}</span>
                      <span className="table-check-quote-text">{item.text || item.raw}</span>
                      <span className="table-check-quote-why">
                        {item.cause_label}
                        {item.nearest !== undefined && item.nearest !== null
                          ? `. Closest number in the tables: ${formatGridValue(item.nearest, 'percent')}`
                          : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

/**
 * Paper 10b · Tables → Check someone else's tables. Pick a workbook, deck or report,
 * or open the report a chat turn already produced.
 */
export function TableCheckDialog({
  datasetId,
  datasetName,
  open,
  onOpenChange,
  initialReports,
  projectName,
}: {
  datasetId?: string;
  datasetName?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Reports already produced (a chat turn that checked attached files). */
  initialReports?: TableCheckReport[];
  projectName?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  // Always POST to the live open-project id (TEN-155 C1): a stale closure after a
  // project switch without reload used to hit the previous project's dataset.
  const datasetIdRef = useRef(datasetId);
  datasetIdRef.current = datasetId;
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [reports, setReports] = useState<TableCheckReport[]>([]);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (open && initialReports?.length) {
      setReports(initialReports);
      setCurrent(0);
      setError('');
    }
  }, [open, initialReports]);

  async function onFile(file: File | undefined) {
    const liveDatasetId = String(datasetIdRef.current || '').trim();
    if (!file || !liveDatasetId) return;
    setBusy(true);
    setProgress('Checking tables');
    setError('');
    try {
      const next = await checkDatasetTables(
        liveDatasetId,
        { filename: file.name, content_base64: await fileToBase64(file) },
        null,
        { onProgress: setProgress }
      );
      setReports([{ ...next, filename: next.filename || file.name }]);
      setCurrent(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check that file');
    } finally {
      setBusy(false);
      setProgress('');
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  const report = reports[current];

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next) {
          setReports([]);
          setError('');
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="table-check-dialog flow-modal" aria-describedby="table-check-help">
        {!report ? (
          <div className="flow-modal-head">
            <DialogTitle className="tab-spec-eyebrow">
              Tables → Check someone else&apos;s tables
            </DialogTitle>
            <div className="tab-spec-title">Check tables against {datasetName || 'this data'}</div>
          </div>
        ) : (
          <DialogTitle className="sr-only">Check tables</DialogTitle>
        )}
        <Input
          ref={fileRef}
          type="file"
          accept={TABLE_CHECK_ACCEPT}
          className="hidden"
          disabled={busy}
          onChange={event => void onFile(event.target.files?.[0])}
        />
        {!report && !busy ? (
          <div className="flow-modal-body">
            <p id="table-check-help" className="table-check-help">
              {TABLE_CHECK_FILE_HELP} Tensr recomputes every number from this file and says which
              ones differ, and why.
            </p>
            <div className="tab-spec-file">
              <span>Choose the tables to check</span>
              <Button
                type="button"
                className="tab-spec-choose"
                disabled={!datasetId}
                onClick={() => fileRef.current?.click()}
              >
                Choose file
              </Button>
            </div>
          </div>
        ) : null}
        {busy ? (
          <div className="tab-spec-list" aria-busy="true">
            {progress ? <p>{progress}</p> : null}
            <Skeleton className="tab-spec-skeleton" />
            <Skeleton className="tab-spec-skeleton" />
            <Skeleton className="tab-spec-skeleton short" />
          </div>
        ) : null}
        {!busy && error ? <p className="flow-error">{error}</p> : null}
        {!busy && report ? (
          <>
            {reports.length > 1 ? (
              <div className="table-check-files" role="tablist" aria-label="Checked files">
                {reports.map((item, index) => (
                  <Button
                    key={`${item.filename}-${index}`}
                    type="button"
                    role="tab"
                    aria-selected={index === current}
                    className={`table-check-file${index === current ? ' active' : ''}`}
                    onClick={() => setCurrent(index)}
                  >
                    {item.filename || `File ${index + 1}`}
                  </Button>
                ))}
              </div>
            ) : null}
            <TableCheckReportView
              key={`${report.filename}-${current}`}
              report={report}
              datasetName={datasetName}
              projectName={projectName}
            />
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
