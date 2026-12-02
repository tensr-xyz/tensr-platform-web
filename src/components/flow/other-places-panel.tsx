'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { getStytchBearerForTensrApi } from '@/utils/auth';
import {
  driveProviderFor,
  importFromLink,
  importPastedData,
  importScope,
  linkProblem,
  pasteProblem,
  pastedSummary,
  type OtherPlaceId,
} from '@/lib/data-import';
import type { PlatformPullResult } from '@/lib/survey-connectors';

/** The form under "Other places" in Add data (Paper 10c): a link, a cloud drive, or pasted rows. */
export function OtherPlacesPanel({
  place,
  onImported,
  onCancel,
}: {
  place: Exclude<OtherPlaceId, 'database'>;
  onImported: (result: PlatformPullResult) => void | Promise<void>;
  onCancel: () => void;
}) {
  const [link, setLink] = useState('');
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const provider = place === 'paste' ? '' : driveProviderFor(link);

  const run = async () => {
    const token = getStytchBearerForTensrApi();
    if (!token) {
      setError('Sign in again to add data.');
      return;
    }
    const problem = place === 'paste' ? pasteProblem(text) : linkProblem(link);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result =
        place === 'paste'
          ? await importPastedData(token, { text, name, scope: importScope() })
          : await importFromLink(token, { url: link, scope: importScope() });
      await onImported(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The data did not come in.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sources-surveys sources-other-panel">
      {place === 'paste' ? (
        <>
          <strong>Paste or type data</strong>
          <span className="flow-muted">
            One row per line, the first row is the column names. Copy straight from Excel or type it
            in.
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
          {busy ? 'Adding…' : place === 'paste' ? 'Add data' : 'Import file'}
        </Button>
      </div>
      {error ? <p className="flow-error">{error}</p> : null}
    </div>
  );
}
