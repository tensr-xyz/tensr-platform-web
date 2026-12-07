'use client';

import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  ANSWERS_FILE_ACCEPT,
  attachAnswersToDataset,
  fileToBase64,
  isAnswersFileName,
  type AttachAnswersResult,
} from '@/lib/attach-answers';
import { getStytchBearerForTensrApi } from '@/utils/auth';
import './attach-answers-dialog.css';

type Props = {
  open: boolean;
  datasetId: string;
  structureFileName: string;
  questionCount?: number | null;
  onClose: () => void;
  onAttached: (result: AttachAnswersResult) => void;
};

/** Sources → Add data → Attach the answers (Paper: TEN-158 · Sources · attach Triple-S answers). */
export function AttachAnswersDialog({
  open,
  datasetId,
  structureFileName,
  questionCount,
  onClose,
  onAttached,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setFile(null);
    setBusy(false);
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const pick = (list: FileList | null) => {
    const next = list?.[0] || null;
    if (!next) return;
    if (!isAnswersFileName(next.name)) {
      setError('Drop the answers as .asc, .dat, .csv, .tsv or .txt.');
      setFile(null);
      return;
    }
    setError(null);
    setFile(next);
  };

  const attach = () => {
    if (!file || busy) return;
    const token = getStytchBearerForTensrApi();
    if (!token) {
      setError('Sign in again to attach the answers.');
      return;
    }
    setBusy(true);
    setError(null);
    void fileToBase64(file)
      .then(content => attachAnswersToDataset(datasetId, file, content, token))
      .then(result => {
        reset();
        onAttached(result);
      })
      .catch(err => {
        setError(err instanceof Error ? err.message : 'Could not attach those answers.');
        setBusy(false);
      });
  };

  const questions =
    typeof questionCount === 'number' && questionCount > 0
      ? `${questionCount.toLocaleString()} question${questionCount === 1 ? '' : 's'} · category labels kept`
      : 'Questions and labels from the .sss';

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next) {
          reset();
          onClose();
        }
      }}
    >
      <DialogContent className="attach-answers-dialog" aria-describedby="attach-answers-desc">
        <DialogHeader>
          <p className="attach-answers-eyebrow">Sources → Add data → Attach the answers</p>
          <DialogTitle>Your Triple-S file needs the answers</DialogTitle>
          <DialogDescription id="attach-answers-desc">
            The .sss holds the questions and labels. Drop the matching .asc (or .dat / .csv) so
            there is something to tabulate.
          </DialogDescription>
        </DialogHeader>

        <div className="attach-answers-structure">
          <div>
            <strong>{structureFileName} · Triple-S</strong>
            <p className="flow-muted">{questions}</p>
          </div>
          <span className="flow-muted">Structure only</span>
        </div>

        {file ? (
          <div className="attach-answers-ready">
            <div>
              <strong>{file.name}</strong>
              <p className="flow-muted">Will use the labels from the .sss</p>
            </div>
            <span className="attach-answers-ready-tag">Ready</span>
          </div>
        ) : (
          <Button
            type="button"
            className="attach-answers-drop"
            onClick={() => inputRef.current?.click()}
            onDragOver={event => {
              event.preventDefault();
              event.dataTransfer.dropEffect = 'copy';
            }}
            onDrop={event => {
              event.preventDefault();
              pick(event.dataTransfer.files);
            }}
          >
            <strong>Drop the answers file or browse</strong>
            <span className="flow-muted">
              .asc .dat .csv .tsv .txt · same stem as the .sss when you can
            </span>
          </Button>
        )}

        <Input
          ref={inputRef}
          className="attach-answers-file-input"
          type="file"
          accept={ANSWERS_FILE_ACCEPT}
          aria-label="Answers file"
          onChange={event => {
            pick(event.target.files);
            event.target.value = '';
          }}
        />

        <p className="flow-muted attach-answers-hint">
          Or zip the .sss with its answers file and drop that on Add data — Tensr pairs them
          automatically.
        </p>

        {error ? (
          <p className="attach-answers-error" role="alert">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button
            className="flow-btn"
            type="button"
            disabled={busy}
            onClick={() => {
              reset();
              onClose();
            }}
          >
            Cancel
          </Button>
          <Button
            className="flow-btn-primary"
            type="button"
            disabled={!file || busy}
            onClick={attach}
          >
            {busy ? 'Attaching…' : 'Attach answers'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
