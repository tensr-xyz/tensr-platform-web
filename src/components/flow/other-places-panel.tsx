'use client';

import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { getStytchBearerForTensrApi } from '@/utils/auth';
import {
  driveProviderFor,
  enteredTableProblem,
  importEnteredTable,
  importFromLink,
  importPastedData,
  importScope,
  linkProblem,
  pasteProblem,
  pastedSummary,
  type OtherPlaceId,
} from '@/lib/data-import';
import { DatabaseSourcePanel } from '@/components/flow/database-source-panel';
import type { PlatformPullResult } from '@/lib/survey-connectors';
import './other-places-panel.css';

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.readAsDataURL(file);
  });
}

/** The form under "Other places" in Add data (Paper 10c / TEN-160). */
export function OtherPlacesPanel({
  place,
  onImported,
  onCancel,
}: {
  place: OtherPlaceId;
  onImported: (result: PlatformPullResult) => void | Promise<void>;
  onCancel: () => void;
}) {
  const [link, setLink] = useState('');
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [excelName, setExcelName] = useState('');
  const [excelBase64, setExcelBase64] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  if (place === 'database') {
    return <DatabaseSourcePanel onImported={onImported} onCancel={onCancel} />;
  }

  const provider = place === 'paste' || place === 'entered_table' ? '' : driveProviderFor(link);

  const run = async () => {
    const token = getStytchBearerForTensrApi();
    if (!token) {
      setError('Sign in again to add data.');
      return;
    }
    if (place === 'entered_table') {
      const problem = enteredTableProblem(text, Boolean(excelBase64));
      if (problem) {
        setError(problem);
        return;
      }
    } else {
      const problem = place === 'paste' ? pasteProblem(text) : linkProblem(link);
      if (problem) {
        setError(problem);
        return;
      }
    }
    setBusy(true);
    setError('');
    try {
      let result: PlatformPullResult;
      if (place === 'entered_table') {
        result = await importEnteredTable(token, {
          text: excelBase64 ? undefined : text,
          name,
          filename: excelName || undefined,
          contentBase64: excelBase64 || undefined,
          scope: importScope(),
        });
      } else if (place === 'paste') {
        result = await importPastedData(token, { text, name, scope: importScope() });
      } else {
        result = await importFromLink(token, { url: link, scope: importScope() });
      }
      await onImported(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The data did not come in.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sources-surveys sources-other-panel">
      {place === 'entered_table' ? (
        <>
          <strong>Paste or enter a table</strong>
          <span className="flow-muted">
            Already counted numbers — a crosstab, a topline, or a small grid. This becomes a table
            in Tables, not a file of respondent rows. Paste from Excel, or choose an .xlsx / .xls
            file.
          </span>
          <Input
            value={name}
            onChange={event => setName(event.target.value)}
            aria-label="Name for this table"
            placeholder="Name (optional)"
          />
          <Textarea
            value={text}
            onChange={event => {
              setText(event.target.value);
              if (event.target.value.trim()) {
                setExcelName('');
                setExcelBase64('');
              }
            }}
            aria-label="Pasted table"
            placeholder={'Brand\tTotal\tNorth\nAlpha\t40%\t42%\nBeta\t60%\t58%'}
            rows={7}
            disabled={Boolean(excelBase64)}
          />
          {pastedSummary(text) && !excelBase64 ? (
            <span className="flow-muted">{pastedSummary(text)}</span>
          ) : null}
          <div className="other-places-excel-row">
            <Input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              className="other-places-excel-input"
              aria-label="Excel file that is already a table"
              onChange={event => {
                const file = event.target.files?.[0];
                if (!file) return;
                void fileToBase64(file)
                  .then(encoded => {
                    setExcelName(file.name);
                    setExcelBase64(encoded);
                    setText('');
                    setError('');
                  })
                  .catch(err => {
                    setError(err instanceof Error ? err.message : 'Could not read that file.');
                  });
              }}
            />
            <Button className="flow-btn" type="button" onClick={() => fileRef.current?.click()}>
              Choose Excel…
            </Button>
            {excelName ? (
              <span className="flow-muted other-places-excel-name" title={excelName}>
                {excelName}
              </span>
            ) : (
              <span className="flow-muted">.xlsx or .xls with the finished numbers</span>
            )}
            {excelName ? (
              <Button
                className="flow-btn"
                type="button"
                onClick={() => {
                  setExcelName('');
                  setExcelBase64('');
                  if (fileRef.current) fileRef.current.value = '';
                }}
              >
                Clear file
              </Button>
            ) : null}
          </div>
        </>
      ) : place === 'paste' ? (
        <>
          <strong>Paste or type data</strong>
          <span className="flow-muted">
            One row per respondent, the first row is the column names. Copy straight from Excel or
            type it in. For a finished crosstab, use Paste or enter a table instead.
          </span>
          <Input
            value={name}
            onChange={event => setName(event.target.value)}
            aria-label="Name for this data"
            placeholder="Name (optional)"
          />
          <Textarea
            value={text}
            onChange={event => setText(event.target.value)}
            aria-label="Pasted data"
            placeholder={'Brand\tShare\nA\t40\nB\t60'}
            rows={7}
          />
          {pastedSummary(text) ? <span className="flow-muted">{pastedSummary(text)}</span> : null}
        </>
      ) : (
        <>
          <strong>{place === 'drive' ? 'From a cloud drive' : 'From a link'}</strong>
          <span className="flow-muted">
            {place === 'drive'
              ? 'Share the file with anyone who has the link, then paste that link. Google Drive, OneDrive, Dropbox and Box links work.'
              : 'A direct link to a data file. The link has to open without signing in.'}
          </span>
          <Input
            value={link}
            onChange={event => setLink(event.target.value)}
            aria-label={place === 'drive' ? 'Share link' : 'Link to a data file'}
            placeholder="https://"
            autoComplete="off"
          />
          {provider ? <span className="flow-muted">{provider} link</span> : null}
          <span className="flow-muted">
            Refresh brings in the latest copy later. Your tables, coding and weights stay with the
            same rows when the file has an ID column.
          </span>
        </>
      )}
      <div className="flow-row sources-connect-actions">
        <Button className="flow-btn" type="button" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          className="flow-btn primary"
          type="button"
          disabled={busy}
          onClick={() => void run()}
        >
          {busy
            ? 'Adding…'
            : place === 'entered_table'
              ? 'Add table'
              : place === 'paste'
                ? 'Add data'
                : 'Import file'}
        </Button>
      </div>
      {error ? (
        <p className="flow-muted" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
