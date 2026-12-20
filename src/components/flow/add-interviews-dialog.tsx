'use client';

import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { flowFetch } from '@/lib/flow-api';
import {
  ConversationImportPanel,
  isConversationExportName,
  readyConversationSheets,
  type ConversationPreview,
} from '@/components/flow/conversation-import-panel';
import {
  SpeakerCheckDialog,
  type SpeakerCheckInterview,
} from '@/components/flow/speaker-check-dialog';
import {
  InterviewEdgeFailures,
  noSurveyMatchEdge,
  parseInterviewUploadError,
  unmatchedParticipantCount,
  unsupportedFileEdge,
  type InterviewEdgeFailure,
} from '@/components/flow/interview-edge-states';
import './add-interviews-dialog.css';

export type InterviewUploadRow = {
  id: string;
  filename: string;
  display_label?: string;
  pseudonym?: string;
  speakers_found?: string;
  status?: string;
  status_label?: string;
  language?: string;
  speakers?: Array<{
    name?: string;
    role?: string;
    flag?: string;
    survey_label?: string;
    match_method?: string;
    respondent_id?: string | number;
    segments?: Record<string, string>;
  }>;
  passage_count?: number;
  quotable_turn_count?: number;
  survey_summary?: string;
  segments_summary?: string;
  matched_count?: number;
  hand_set_count?: number;
  label_style?: string;
  label_style_label?: string;
  read_status?: string;
  read_status_tone?: string;
  counts_unreliable?: boolean;
  media_kind?: string;
  error?: string;
  duplicate?: boolean;
  pendingFile?: File;
};

export function interviewSurveyCell(row: InterviewUploadRow): { primary: string; action: string } {
  if (row.error) return { primary: '—', action: '' };
  if (row.survey_summary && row.survey_summary !== 'Not matched') {
    return { primary: row.survey_summary, action: 'Edit link →' };
  }
  return { primary: 'Not matched', action: 'Pick respondents →' };
}

export function interviewSegmentsCell(row: InterviewUploadRow): string {
  if (row.error) return '—';
  return row.segments_summary || 'Add segments';
}

const ACCEPT =
  '.docx,.txt,.vtt,.srt,.xlsx,.xlsm,.xls,.csv,.tsv,.mp3,.wav,.m4a,.aac,.flac,.ogg,.mp4,.mov,.webm,.mkv,.avi,text/plain,text/csv,audio/*,video/*,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function isInterviewTranscriptName(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    lower.endsWith('.txt') ||
    lower.endsWith('.vtt') ||
    lower.endsWith('.srt') ||
    lower.endsWith('.docx')
  );
}

export function isInterviewMediaName(name: string): boolean {
  return /\.(mp3|wav|m4a|aac|flac|ogg|wma|aiff|aif|mp4|mov|webm|mkv|avi|m4v|mpeg|mpg)$/i.test(name);
}

export function isInterviewUploadName(name: string): boolean {
  return (
    isInterviewTranscriptName(name) || isInterviewMediaName(name) || isConversationExportName(name)
  );
}

export { isConversationExportName };

export function interviewRowStatusLabel(row: InterviewUploadRow): string {
  if (row.duplicate) return 'Already imported';
  if (row.error) return 'Failed';
  if (row.status_label) return row.status_label;
  if (row.status === 'check_speakers') return 'Check speakers';
  if (row.status === 'ready') return 'Ready';
  return 'Uploading…';
}

export function parseDuplicateUploadDetail(
  status: number,
  text: string
): { filename: string; existing_id?: string } | null {
  if (status !== 409) return null;
  try {
    const payload = JSON.parse(text) as {
      detail?: { kind?: string; filename?: string; existing_id?: string; message?: string };
    };
    const detail = payload.detail;
    if (detail && typeof detail === 'object' && detail.kind === 'duplicate_filename') {
      return {
        filename: String(detail.filename || ''),
        existing_id: detail.existing_id ? String(detail.existing_id) : undefined,
      };
    }
  } catch {
    /* plain text */
  }
  return null;
}

export function interviewFooterSummary(rows: InterviewUploadRow[]): string {
  const ok = rows.filter(row => !row.error);
  const matchedHint = ok.filter(row => row.status === 'ready').length;
  const check = ok.filter(row => row.status === 'check_speakers').length;
  const parts = [`${rows.length} file${rows.length === 1 ? '' : 's'}`];
  if (matchedHint) parts.push(`${matchedHint} ready`);
  if (check) parts.push(`${check} need${check === 1 ? 's' : ''} a speaker check`);
  return parts.join(' · ');
}

/** Paper Q1 · Sources · Add interviews — upload table with speakers found + status. */
export function AddInterviewsDialog({
  projectId,
  open,
  onOpenChange,
  onAdded,
}: {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdded?: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const sheetInput = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<InterviewUploadRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheetMessage, setSheetMessage] = useState<string | null>(null);
  const [codeFrames, setCodeFrames] = useState(true);
  const [redact, setRedact] = useState(true);
  const [speakerCheck, setSpeakerCheck] = useState<SpeakerCheckInterview | null>(null);
  const [conversationPreview, setConversationPreview] = useState<ConversationPreview | null>(null);
  const [conversationFile, setConversationFile] = useState<File | null>(null);
  const [selectedSheets, setSelectedSheets] = useState<Set<string>>(new Set());
  const [edgeFailures, setEdgeFailures] = useState<InterviewEdgeFailure[]>([]);
  const [dismissMatchWarn, setDismissMatchWarn] = useState(false);

  const reset = () => {
    setRows([]);
    setError(null);
    setSheetMessage(null);
    setBusy(false);
    setConversationPreview(null);
    setConversationFile(null);
    setSelectedSheets(new Set());
    setEdgeFailures([]);
    setDismissMatchWarn(false);
    setSpeakerCheck(null);
  };

  const pushEdgeFailure = (failure: InterviewEdgeFailure) => {
    setEdgeFailures(current => {
      const without = current.filter(
        row => !(row.kind === failure.kind && row.title === failure.title)
      );
      return [...without, failure];
    });
  };

  const close = (next: boolean) => {
    // Nested Check speakers must not dismiss Add interviews (drafts + links stay).
    if (!next && speakerCheck) return;
    if (!next) reset();
    onOpenChange(next);
  };

  const uploadOneFile = async (file: File, onDuplicate: 'ask' | 'skip' | 'replace' = 'ask') => {
    const body = new FormData();
    body.append('upload', file);
    if (onDuplicate !== 'ask') body.append('on_duplicate', onDuplicate);
    const response = await flowFetch(`/api/projects/${projectId}/interviews`, {
      method: 'POST',
      body,
    });
    if (!response.ok) {
      const text = await response.text();
      const duplicate = parseDuplicateUploadDetail(response.status, text);
      if (duplicate) {
        return {
          kind: 'duplicate' as const,
          row: {
            id: `dup-${file.name}`,
            filename: file.name,
            duplicate: true,
            pendingFile: file,
            speakers_found: 'Already in this project',
            status: 'duplicate',
            status_label: 'Already imported',
          } satisfies InterviewUploadRow,
        };
      }
      const edge = parseInterviewUploadError(response.status, text, file.name);
      if (edge) {
        pushEdgeFailure(edge);
        return {
          kind: 'error' as const,
          row: {
            id: `err-${file.name}`,
            filename: file.name,
            error: edge.title,
          } satisfies InterviewUploadRow,
        };
      }
      throw new Error(text || 'Upload failed');
    }
    const payload = (await response.json()) as {
      interview?: InterviewUploadRow;
      interviews?: InterviewUploadRow[];
      duplicate_action?: string;
    };
    if (payload.interviews?.length) {
      return {
        kind: 'ok' as const,
        rows: payload.interviews.map(interview => rowFromInterview(interview, file.name)),
      };
    }
    const interview = payload.interview;
    if (!interview) throw new Error('No interview returned');
    return { kind: 'ok' as const, rows: [rowFromInterview(interview, file.name)] };
  };

  const resolveDuplicate = async (row: InterviewUploadRow, action: 'skip' | 'replace') => {
    if (!row.pendingFile) return;
    setBusy(true);
    setError(null);
    try {
      if (action === 'skip') {
        setRows(current =>
          current.map(item =>
            item.id === row.id
              ? {
                  ...item,
                  duplicate: false,
                  pendingFile: undefined,
                  status: 'ready',
                  status_label: 'Skipped (already imported)',
                  speakers_found: 'Kept the copy already in the project',
                }
              : item
          )
        );
        return;
      }
      const result = await uploadOneFile(row.pendingFile, 'replace');
      if (result.kind === 'ok') {
        setRows(current => current.flatMap(item => (item.id === row.id ? result.rows : [item])));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not replace interview');
    } finally {
      setBusy(false);
    }
  };

  const uploadSurveyLinkSheet = async (file: File) => {
    setBusy(true);
    setError(null);
    setSheetMessage(null);
    const body = new FormData();
    body.append('upload', file);
    try {
      const response = await flowFetch(
        `/api/projects/${projectId}/interviews/survey-link-from-sheet`,
        { method: 'POST', body }
      );
      if (!response.ok) {
        throw new Error((await response.text()) || 'Could not link from sheet');
      }
      const payload = (await response.json()) as {
        linked_count?: number;
        message?: string;
      };
      setSheetMessage(payload.message || `Linked ${payload.linked_count ?? 0} participants.`);
      // Refresh rows from the server list so matched cells update.
      const listed = await flowFetch(`/api/projects/${projectId}/interviews`);
      if (listed.ok) {
        const bodyList = (await listed.json()) as { interviews?: InterviewUploadRow[] };
        if (bodyList.interviews?.length) {
          setRows(current => {
            if (!current.length) {
              return bodyList.interviews!.map(row => rowFromInterview(row, row.filename));
            }
            const byName = new Map(
              bodyList.interviews!.map(row => [String(row.filename || '').toLowerCase(), row])
            );
            return current.map(row => {
              const key = row.filename.toLowerCase();
              const fresh = byName.get(key);
              return fresh ? rowFromInterview(fresh, row.filename) : row;
            });
          });
        }
      }
      onAdded?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not link from sheet');
    } finally {
      setBusy(false);
    }
  };

  const rowFromInterview = (
    interview: InterviewUploadRow,
    fallbackName: string
  ): InterviewUploadRow => ({
    id: String(interview.id || fallbackName),
    filename: String(interview.filename || fallbackName),
    display_label: interview.display_label,
    pseudonym: interview.pseudonym,
    speakers_found: interview.speakers_found,
    status: interview.status,
    status_label: interview.status_label,
    language: interview.language,
    speakers: interview.speakers,
    passage_count: interview.passage_count,
    quotable_turn_count: interview.quotable_turn_count,
    survey_summary: interview.survey_summary,
    segments_summary: interview.segments_summary,
    matched_count: interview.matched_count,
    hand_set_count: interview.hand_set_count,
    label_style: interview.label_style,
    label_style_label: interview.label_style_label,
    read_status: interview.read_status,
    read_status_tone: interview.read_status_tone,
    counts_unreliable: interview.counts_unreliable,
    media_kind: interview.media_kind,
  });

  const previewConversation = async (file: File) => {
    const body = new FormData();
    body.append('upload', file);
    const response = await flowFetch(`/api/projects/${projectId}/interviews/conversation-preview`, {
      method: 'POST',
      body,
    });
    if (!response.ok) {
      throw new Error((await response.text()) || 'Could not read conversation file');
    }
    const payload = (await response.json()) as { preview?: ConversationPreview };
    const preview = payload.preview;
    if (!preview) throw new Error('No conversation preview returned');
    setConversationFile(file);
    setConversationPreview(preview);
    setSelectedSheets(new Set(readyConversationSheets(preview.sheets).map(sheet => sheet.name)));
  };

  const importConversation = async () => {
    if (!conversationFile) return;
    setBusy(true);
    setError(null);
    const body = new FormData();
    body.append('upload', conversationFile);
    if (selectedSheets.size) {
      body.append('sheet_names', Array.from(selectedSheets).join(','));
    }
    try {
      const response = await flowFetch(`/api/projects/${projectId}/interviews`, {
        method: 'POST',
        body,
      });
      if (!response.ok) {
        throw new Error((await response.text()) || 'Import failed');
      }
      const payload = (await response.json()) as {
        interviews?: InterviewUploadRow[];
        conversation?: {
          imported_count?: number;
          skipped_count?: number;
          filename?: string;
        };
      };
      const interviews = payload.interviews || [];
      const nextRows = interviews.map(interview =>
        rowFromInterview(interview, conversationFile.name)
      );
      if (!nextRows.length) {
        const skipped = Number(payload.conversation?.skipped_count || 0);
        nextRows.push({
          id: `skip-${conversationFile.name}`,
          filename: conversationFile.name,
          speakers_found: skipped ? `${skipped} already in project` : 'No new people',
          status: 'ready',
          status_label: skipped ? 'Skipped (already imported)' : 'Nothing to import',
          label_style_label: 'Conversation spreadsheet',
          read_status: 're-import adds only new people',
        });
      }
      setRows(current => [...current, ...nextRows]);
      setConversationPreview(null);
      setConversationFile(null);
      setSelectedSheets(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setBusy(false);
    }
  };

  const uploadFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (!list.length) return;
    setBusy(true);
    setError(null);
    const nextRows: InterviewUploadRow[] = [];
    for (const file of list) {
      if (!isInterviewUploadName(file.name)) {
        const edge = unsupportedFileEdge(file.name);
        pushEdgeFailure(edge);
        nextRows.push({
          id: `err-${file.name}`,
          filename: file.name,
          error: edge.title,
        });
        continue;
      }
      if (isConversationExportName(file.name)) {
        try {
          await previewConversation(file);
        } catch (err) {
          nextRows.push({
            id: `err-${file.name}-${nextRows.length}`,
            filename: file.name,
            error: err instanceof Error ? err.message : 'Could not read conversation file',
          });
        }
        continue;
      }
      try {
        const result = await uploadOneFile(file, 'ask');
        if (result.kind === 'duplicate' || result.kind === 'error') {
          nextRows.push(result.row);
          continue;
        }
        nextRows.push(...result.rows);
      } catch (err) {
        nextRows.push({
          id: `err-${file.name}-${nextRows.length}`,
          filename: file.name,
          error: err instanceof Error ? err.message : 'Upload failed',
        });
      }
    }
    setRows(current => [...current, ...nextRows]);
    setBusy(false);
  };

  const readyCount = rows.filter(row => !row.error && !row.duplicate).length;
  const unmatched = rows
    .filter(row => !row.error)
    .reduce((sum, row) => sum + unmatchedParticipantCount(row.speakers || []), 0);
  const matchEdge = dismissMatchWarn ? null : noSurveyMatchEdge(unmatched);
  const shownFailures = [
    ...edgeFailures.filter(row => row.kind !== 'no_survey_match'),
    ...(matchEdge ? [matchEdge] : []),
  ];

  return (
    <>
      <Dialog open={open} onOpenChange={close}>
        <DialogContent
          className="add-interviews-dialog"
          aria-describedby="add-interviews-copy"
          onPointerDownOutside={event => {
            if (speakerCheck) event.preventDefault();
          }}
          onInteractOutside={event => {
            if (speakerCheck) event.preventDefault();
          }}
          onEscapeKeyDown={event => {
            if (speakerCheck) event.preventDefault();
          }}
        >
          <div className="add-interviews-head">
            <div>
              <DialogTitle className="add-interviews-title">Add interviews</DialogTitle>
              <DialogDescription id="add-interviews-copy" className="add-interviews-lede">
                Transcripts, recordings or a platform export. Each person becomes a participant you
                can count, filter and link to the survey.
              </DialogDescription>
            </div>
          </div>

          <div
            className="add-interviews-drop"
            data-testid="add-interviews-drop"
            onDragEnter={event => {
              event.preventDefault();
              event.stopPropagation();
            }}
            onDragOver={event => {
              event.preventDefault();
              event.stopPropagation();
            }}
            onDrop={event => {
              event.preventDefault();
              event.stopPropagation();
              const files = Array.from(event.dataTransfer?.files ?? []);
              if (files.length) void uploadFiles(files);
            }}
          >
            <div>
              <strong>Drop files or choose from your computer</strong>
              <p className="flow-muted">
                .docx .txt .vtt .srt · conversation .xlsx/.csv · audio ≤5 GB · video ≤8 GB · Otter
                and Rev
              </p>
            </div>
            <Button
              type="button"
              className="flow-btn"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              Choose files
            </Button>
            <Input
              ref={input}
              className="add-interviews-file"
              type="file"
              multiple
              accept={ACCEPT}
              aria-label="Choose interview files"
              onChange={event => {
                // Copy before clearing: input.value = '' empties the live FileList.
                const files = Array.from(event.target.files ?? []);
                event.target.value = '';
                if (files.length) void uploadFiles(files);
              }}
            />
          </div>

          {conversationPreview ? (
            <ConversationImportPanel
              preview={conversationPreview}
              selected={selectedSheets}
              busy={busy}
              onToggleSheet={name => {
                setSelectedSheets(current => {
                  const next = new Set(current);
                  if (next.has(name)) next.delete(name);
                  else next.add(name);
                  return next;
                });
              }}
              onImport={() => {
                void importConversation();
              }}
            />
          ) : null}

          {shownFailures.length ? (
            <div className="add-interviews-edge-wrap">
              <InterviewEdgeFailures
                failures={shownFailures}
                onAction={(failure, actionId) => {
                  if (actionId === 'leave_unlinked') {
                    if (failure.kind === 'no_survey_match') setDismissMatchWarn(true);
                    else {
                      setEdgeFailures(current => current.filter(row => row.kind !== failure.kind));
                    }
                    return;
                  }
                  if (actionId === 'upload_sheet') {
                    sheetInput.current?.click();
                    return;
                  }
                  if (actionId === 'link_by_hand') {
                    const first = rows.find(row => !row.error && !row.duplicate);
                    if (first) {
                      setSpeakerCheck({
                        id: first.id,
                        filename: first.filename,
                        display_label: first.display_label,
                        pseudonym: first.pseudonym,
                        speakers: first.speakers,
                        speakers_found: first.speakers_found,
                        status: first.status,
                        status_label: first.status_label,
                        language: first.language,
                        passage_count: first.passage_count,
                        survey_summary: first.survey_summary,
                        segments_summary: first.segments_summary,
                      });
                    }
                  }
                }}
              />
              <Input
                ref={sheetInput}
                className="add-interviews-file"
                type="file"
                accept=".csv,.tsv,.xlsx,.xlsm,.xls,text/csv"
                aria-label="Upload name to respondent ID sheet"
                data-testid="survey-link-sheet-input"
                onChange={event => {
                  const files = Array.from(event.target.files ?? []);
                  event.target.value = '';
                  const file = files[0];
                  if (file) void uploadSurveyLinkSheet(file);
                }}
              />
            </div>
          ) : null}

          {rows.length ? (
            <div className="add-interviews-table" role="table" aria-label="Interview upload status">
              <div className="add-interviews-table-head" role="row">
                <span role="columnheader">File</span>
                <span role="columnheader">Speakers found</span>
                <span role="columnheader">Matched survey respondent</span>
                <span role="columnheader">Segments</span>
                <span role="columnheader">Status</span>
              </div>
              {rows.map(row => {
                const unnamed = (row.speakers || []).find(speaker => speaker.flag === 'unnamed');
                const turns = row.passage_count
                  ? `${row.speakers?.length || 0} speakers, ${row.passage_count} turns`
                  : null;
                return (
                  <div key={row.id} className="add-interviews-table-row" role="row">
                    <span role="cell">
                      <strong>{row.display_label || row.pseudonym || row.filename}</strong>
                      <span className="flow-muted">
                        {row.language === 'fr'
                          ? 'French'
                          : row.language === 'en'
                            ? 'English'
                            : '\u00a0'}
                      </span>
                    </span>
                    <span role="cell">
                      <strong>{row.speakers_found || (row.error ? '—' : '…')}</strong>
                      <span
                        className={
                          unnamed || row.counts_unreliable ? 'add-interviews-warn' : 'flow-muted'
                        }
                      >
                        {unnamed
                          ? `${unnamed.name} unnamed`
                          : row.label_style_label
                            ? `${row.label_style_label}${row.read_status ? ` · ${row.read_status}` : ''}`
                            : turns}
                      </span>
                    </span>
                    <span role="cell">
                      <span className="flow-muted">{interviewSurveyCell(row).primary}</span>
                      {!row.error && !row.duplicate ? (
                        <Button
                          type="button"
                          className="add-interviews-link"
                          onClick={() =>
                            setSpeakerCheck({
                              id: row.id,
                              filename: row.filename,
                              display_label: row.display_label,
                              pseudonym: row.pseudonym,
                              speakers: row.speakers,
                              speakers_found: row.speakers_found,
                              status: row.status,
                              status_label: row.status_label,
                              language: row.language,
                              passage_count: row.passage_count,
                              survey_summary: row.survey_summary,
                              segments_summary: row.segments_summary,
                            })
                          }
                        >
                          {interviewSurveyCell(row).action}
                        </Button>
                      ) : null}
                    </span>
                    <span role="cell" className="flow-muted">
                      {interviewSegmentsCell(row)}
                    </span>
                    <span role="cell" className="add-interviews-status-cell">
                      {row.duplicate ? (
                        <span className="add-interviews-dup-actions">
                          <span className="add-interviews-badge warn">
                            {interviewRowStatusLabel(row)}
                          </span>
                          <Button
                            type="button"
                            className="flow-btn"
                            disabled={busy}
                            onClick={() => void resolveDuplicate(row, 'skip')}
                          >
                            Skip
                          </Button>
                          <Button
                            type="button"
                            className="flow-btn"
                            disabled={busy}
                            onClick={() => void resolveDuplicate(row, 'replace')}
                          >
                            Replace
                          </Button>
                        </span>
                      ) : row.status === 'check_speakers' && !row.error ? (
                        <Button
                          type="button"
                          className="add-interviews-badge warn add-interviews-check-btn"
                          onClick={() =>
                            setSpeakerCheck({
                              id: row.id,
                              filename: row.filename,
                              display_label: row.display_label,
                              pseudonym: row.pseudonym,
                              speakers: row.speakers,
                              speakers_found: row.speakers_found,
                              status: row.status,
                              status_label: row.status_label,
                              language: row.language,
                              passage_count: row.passage_count,
                              survey_summary: row.survey_summary,
                              segments_summary: row.segments_summary,
                            })
                          }
                        >
                          {interviewRowStatusLabel(row)}
                        </Button>
                      ) : (
                        <span
                          className={
                            row.error ? 'add-interviews-badge warn' : 'add-interviews-badge ready'
                          }
                        >
                          {interviewRowStatusLabel(row)}
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : null}

          <div className="add-interviews-options">
            <label className="add-interviews-option">
              <span>
                <strong>Code with the project&apos;s frames</strong>
                <span className="flow-muted">
                  Discussion guide sections. Passages become codes you can count.
                </span>
              </span>
              <Checkbox
                checked={codeFrames}
                onCheckedChange={checked => setCodeFrames(checked === true)}
                aria-label="Code with the project's frames"
              />
            </label>
            <label className="add-interviews-option">
              <span>
                <strong>Redact names and contact details</strong>
                <span className="flow-muted">
                  Before anything is sent to the model. Interviewer turns are context only, never
                  quoted.
                </span>
              </span>
              <Checkbox
                checked={redact}
                onCheckedChange={checked => setRedact(checked === true)}
                aria-label="Redact names and contact details"
              />
            </label>
          </div>

          {sheetMessage ? <p className="flow-muted">{sheetMessage}</p> : null}
          {error ? <p className="flow-error">{error}</p> : null}

          <div className="add-interviews-foot">
            <span className="flow-muted">
              {rows.length ? interviewFooterSummary(rows) : 'Choose transcript files to begin.'}
            </span>
            <span className="add-interviews-actions">
              <Button
                type="button"
                className="flow-btn"
                disabled={busy}
                onClick={() => close(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="sources-ink"
                disabled={busy || !readyCount}
                onClick={() => {
                  onAdded?.();
                  close(false);
                }}
              >
                {readyCount
                  ? `Add ${readyCount} interview${readyCount === 1 ? '' : 's'}`
                  : 'Add interviews'}
              </Button>
            </span>
          </div>
        </DialogContent>
      </Dialog>

      <SpeakerCheckDialog
        projectId={projectId}
        interview={speakerCheck}
        open={Boolean(speakerCheck)}
        onOpenChange={next => {
          if (!next) setSpeakerCheck(null);
        }}
        onSaved={saved => {
          setRows(current =>
            current.map(row =>
              row.id === saved.id
                ? {
                    ...row,
                    speakers: saved.speakers,
                    speakers_found: saved.speakers_found,
                    status: saved.status,
                    status_label: saved.status_label,
                    survey_summary: saved.survey_summary,
                    segments_summary: saved.segments_summary,
                  }
                : row
            )
          );
          setSpeakerCheck(null);
        }}
      />
    </>
  );
}
