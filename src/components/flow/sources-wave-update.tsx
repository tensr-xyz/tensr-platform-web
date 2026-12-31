'use client';

import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/rest';
import {
  WaveRefresh,
  type WaveRefreshBuildRequest,
  type WaveRefreshBuildResult,
} from '@/components/flow/overview-deck';
import { isInternalColumn } from '@/lib/flow-columns';
import { flowJson } from '@/lib/flow-api';
import { isAcceptedUploadExtension } from '@/lib/accepted-upload-types';
import {
  rememberedDatasetId,
  uploadDatasetFile,
  type RememberedUpload,
} from '@/lib/upload-dataset';
import { getStytchBearerForTensrApi } from '@/utils/auth';
import { moveDatasetToProject } from '@/components/flow/move-dataset';
import { waveRefreshCanBuild } from '@/lib/wave-refresh-build';
import { efficiencyPercent } from '@/lib/flow-survey';
import { runWaveDeckRefresh } from '@/lib/wave-refresh-job';
import type { WaveColumn, WaveDifference } from '@/lib/wave-match';
import type { WaveMover } from '@/lib/wave-movers';
import {
  waveUpdateOfferCopy,
  waveUpdateOfferFromColumns,
  type WaveUpdateOffer,
} from '@/lib/wave-update-offer';
import './sources-wave-update.css';

async function loadWaveColumns(datasetId: string): Promise<WaveColumn[]> {
  const meta = await flowJson<{
    columns?: { name?: string; label?: string | null; producing_operation?: string | null }[];
  }>(`/datasets/${datasetId}/metadata`);
  return (meta.columns || [])
    .filter(column => {
      const name = String(column.name || '').trim();
      return Boolean(name) && !isInternalColumn(name, column);
    })
    .map(column => ({
      name: String(column.name || '').trim(),
      label: String(column.label || column.name || '').trim(),
    }));
}

async function listSavedSpecIds(datasetId: string): Promise<string[]> {
  const page = await flowJson<{
    tables?: { id?: string; spec_id?: string }[];
    specs?: { id?: string; spec_id?: string }[];
  }>(`/datasets/${datasetId}/tables`).catch(() => null);
  const tables = page?.tables || page?.specs || [];
  if (!Array.isArray(tables)) return [];
  return tables.map(row => String(row.id || row.spec_id || '').trim()).filter(Boolean);
}

async function countSavedOutputs(datasetId: string): Promise<number> {
  return (await listSavedSpecIds(datasetId)).length;
}

export function SourcesWaveUpdateMenuItem({ onSelect }: { onSelect: () => void }) {
  return (
    <DropdownMenuItem className="sources-wave-update-item" onSelect={onSelect}>
      Update with a new wave…
      <span className="sources-wave-update-hint">Swap in new data, keep every output</span>
    </DropdownMenuItem>
  );
}

export function SourcesWaveOfferBanner({
  offer,
  onKeepSeparate,
  onUpdateAsWave,
}: {
  offer: WaveUpdateOffer;
  onKeepSeparate: () => void;
  onUpdateAsWave: () => void;
}) {
  const copy = waveUpdateOfferCopy(offer);
  return (
    <div className="sources-wave-offer" role="status" data-testid="sources-wave-offer">
      <div className="sources-wave-offer-copy">
        <strong>{copy.headline}</strong>
        <p>{copy.detail}</p>
      </div>
      <div className="sources-wave-offer-actions">
        <Button type="button" className="flow-btn" onClick={onKeepSeparate}>
          Keep as a separate file
        </Button>
        <Button type="button" className="sources-ink" onClick={onUpdateAsWave}>
          Update as new wave
        </Button>
      </div>
    </div>
  );
}

type Session = {
  parentId: string;
  parentName: string;
  previous: WaveColumn[];
  next: WaveColumn[];
  nextId: string;
  nextName: string;
  outputCount: number;
};

/** What Sources needs after adopt so Report/Tables drop cached wave-1 books. */
export type SourcesWaveBuiltInfo = {
  parentId: string;
  childId: string;
};

/** Sources → Update with a new wave (Paper TEN-150). */
export function SourcesWaveUpdateDialog({
  projectId,
  session,
  onClose,
  onBuilt,
}: {
  projectId: string;
  session: Session;
  onClose: () => void;
  onBuilt: (info: SourcesWaveBuiltInfo) => void;
}) {
  const [previous] = useState(session.previous);
  const [next, setNext] = useState(session.next);
  const [fileName, setFileName] = useState(session.nextName);
  const [waveId, setWaveId] = useState(session.nextId);
  const [choosing, setChoosing] = useState(false);
  const [movers, setMovers] = useState<WaveMover[]>([]);
  const [difference, setDifference] = useState<WaveDifference | null>(null);
  const [error, setError] = useState('');
  const rememberedWave = useRef<RememberedUpload | null>(
    session.nextId && session.nextName
      ? {
          name: session.nextName,
          size: 0,
          lastModified: 0,
          datasetId: session.nextId,
        }
      : null
  );
  const resumeJobId = useRef('');
  const contextLine = `Sources · ${session.parentName}`;

  return (
    <>
      <WaveRefresh
        variant="sources"
        contextLine={contextLine}
        outputCount={session.outputCount}
        previous={previous}
        next={next}
        fileName={fileName || undefined}
        deckLabel={session.outputCount ? `Saved outputs (${session.outputCount})` : undefined}
        movers={movers}
        difference={difference}
        choosingFile={choosing}
        onPickFile={async file => {
          if (!isAcceptedUploadExtension(file.name)) {
            setError('That file type is not supported for a second wave.');
            throw new Error('unsupported');
          }
          const token = getStytchBearerForTensrApi();
          if (!token) {
            setError('Sign in again to upload a second wave.');
            throw new Error('auth');
          }
          setChoosing(true);
          setError('');
          try {
            const reused = rememberedDatasetId(rememberedWave.current, file);
            let nextDatasetId = reused || '';
            if (!nextDatasetId) {
              const uploaded = await uploadDatasetFile(file, token, 'workspace');
              nextDatasetId = uploaded.dataset_id;
              rememberedWave.current = {
                name: file.name,
                size: file.size,
                lastModified: file.lastModified,
                datasetId: nextDatasetId,
              };
              await moveDatasetToProject(projectId, nextDatasetId);
            }
            const columns = await loadWaveColumns(nextDatasetId);
            setNext(columns);
            setFileName(file.name);
            setWaveId(nextDatasetId);
            setMovers([]);
            setDifference(null);
            resumeJobId.current = '';
            const preview = await flowJson<{
              movers?: WaveMover[];
              difference?: WaveDifference | null;
            }>(`/datasets/${session.parentId}/export/deck/movers-preview`, {
              method: 'POST',
              body: JSON.stringify({ wave_dataset_id: nextDatasetId }),
            }).catch(() => null);
            if (preview && Array.isArray(preview.movers)) setMovers(preview.movers);
            if (preview?.difference) setDifference(preview.difference);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not read that second-wave file.');
            throw err;
          } finally {
            setChoosing(false);
          }
        }}
        onBuild={async (
          request: WaveRefreshBuildRequest,
          helpers
        ): Promise<WaveRefreshBuildResult> => {
          if (!waveId) throw new Error('Choose a second-wave file before updating.');
          const { columnMap, excludePrevious, variables: wanted } = request.plan;
          const specIds = await listSavedSpecIds(session.parentId);
          if (!waveRefreshCanBuild({ deckId: '', specIds }) && specIds.length === 0) {
            // Still adopt the tip when there are no saved tables yet.
          }
          try {
            const refreshed = await runWaveDeckRefresh(
              session.parentId,
              {
                spec_ids: specIds.length ? specIds : undefined,
                variables: wanted,
                wave_dataset_id: waveId,
                column_map: columnMap,
                exclude_previous: excludePrevious,
              },
              {
                onProgress: helpers.onProgress,
                resumeJobId: resumeJobId.current || undefined,
              }
            );
            resumeJobId.current = String(refreshed.job_id || resumeJobId.current || '');
            const childId = String(refreshed.dataset_id || '').trim();
            if (childId && projectId) {
              await flowJson(`/api/projects/${projectId}`, {
                method: 'PATCH',
                body: JSON.stringify({ active_dataset_id: childId }),
              });
            }
            const nextMovers = Array.isArray(refreshed.movers)
              ? (refreshed.movers as WaveMover[])
              : movers;
            setMovers(nextMovers);
            // Keep the dialog open for step 3; tell Sources which tips to invalidate.
            onBuilt({
              parentId: session.parentId,
              childId: childId || waveId || session.parentId,
            });
            const efficiency = efficiencyPercent(refreshed.weight?.efficiency);
            return {
              movers: nextMovers,
              reviewMoved: true,
              weightNote: efficiency ? `New weight efficiency ${efficiency}` : '',
            };
          } catch (err) {
            const failed = err as Error & { jobId?: string };
            if (failed.jobId) resumeJobId.current = failed.jobId;
            throw err;
          }
        }}
        onClose={onClose}
      />
      {error ? <p className="flow-error">{error}</p> : null}
    </>
  );
}

export async function openSourcesWaveUpdate(args: {
  projectId: string;
  parentId: string;
  parentName: string;
  nextId?: string;
  nextName?: string;
}): Promise<Session> {
  const previous = await loadWaveColumns(args.parentId);
  const outputCount = await countSavedOutputs(args.parentId);
  let next: WaveColumn[] = [];
  let nextId = args.nextId || '';
  let nextName = args.nextName || '';
  if (nextId) {
    next = await loadWaveColumns(nextId);
  }
  return {
    parentId: args.parentId,
    parentName: args.parentName,
    previous,
    next,
    nextId,
    nextName,
    outputCount,
  };
}

export async function maybeWaveOfferAfterUpload(args: {
  previousId: string;
  previousName: string;
  nextId: string;
  nextName: string;
}): Promise<WaveUpdateOffer | null> {
  if (!args.previousId || args.previousId === args.nextId) return null;
  const [previous, next, outputCount] = await Promise.all([
    loadWaveColumns(args.previousId),
    loadWaveColumns(args.nextId),
    countSavedOutputs(args.previousId),
  ]);
  return waveUpdateOfferFromColumns({
    previousId: args.previousId,
    previousName: args.previousName,
    previous,
    nextId: args.nextId,
    nextName: args.nextName,
    next,
    outputCount,
  });
}

export type { WaveUpdateOffer, Session as SourcesWaveSession };
