'use client';

import { ReportChart } from '@/components/molecules/report-chart';
import { Table } from '@/components/ui/table';
import { clientOutputView } from '@/lib/client-output';

/**
 * An Output widget as a client reads it: the titled table or chart, the base and a short
 * note. The analyst's report (provenance, plan, checks) stays in Outputs.
 */
export function ClientOutput({ run, label }: { run: Record<string, unknown>; label: string }) {
  const view = clientOutputView(run, label);
  if (!view) {
    return <p className="capp-missing">There is nothing to show for this output yet.</p>;
  }
  return (
    <figure className="capp-output">
      {view.title ? <h3 className="capp-output-title">{view.title}</h3> : null}
      {view.table ? (
        <div className="capp-output-scroll">
          <Table className="capp-output-table">
            <thead>
              <tr>
                {view.table.columns.map((column, index) => (
                  <th key={`${index}-${column}`}>{column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {view.table.rows.map((row, rowIndex) => (
                <tr key={`${rowIndex}-${row[0] ?? ''}`}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      ) : null}
      {view.chart ? <ReportChart chart={view.chart} density="inline" /> : null}
      {view.base ? <p className="capp-output-base">{view.base}</p> : null}
      {view.note ? <p className="capp-output-note">{view.note}</p> : null}
    </figure>
  );
}
