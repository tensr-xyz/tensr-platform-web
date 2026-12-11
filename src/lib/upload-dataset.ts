import { tensrApiUrl } from '@/lib/tensr-api-url';
import { handleUnauthorizedResponse } from '@/lib/session-expired';
import { PERSONAL_ACCOUNT_KEY } from '@/lib/active-organisation';
import { ApiRequestError, formatApiErrorMessage } from '@/lib/api-error';
import {
  forgetMultipart,
  putPartWithXhr,
  recallMultipart,
  rememberMultipart,
  uploadParts,
  type MultipartPlan,
  type PartUrl,
  type PutPart,
} from '@/lib/multipart-upload';
import { clientFileTooLargeMessage, uploadCapFromEntitlements } from '@/lib/data-sources';

export type UploadScope = 'personal' | 'team' | 'workspace';

/** Team scope and org header for the workspace the user has open. */
export function resolveUploadTarget(
  scope: UploadScope,
  savedOrgId: string | null
): { scope: 'personal' | 'team'; orgId: string | null } {
  const orgId = savedOrgId && savedOrgId !== PERSONAL_ACCOUNT_KEY ? savedOrgId : null;
  if (scope === 'workspace') {
    return orgId ? { scope: 'team', orgId } : { scope: 'personal', orgId: null };
  }
  return { scope, orgId };
}

function activeOrgIdFromStorage(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('activeOrganizationId');
}

/** Pending keep/skip proposal for Sources. Retries while finish is still writing it. */
export async function pendingUploadPrep(
  datasetId: string,
  token: string,
  attempts = 8,
  delayMs = 750
): Promise<Record<string, unknown> | null> {
  const orgId = activeOrgIdFromStorage();
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (orgId && orgId !== PERSONAL_ACCOUNT_KEY) headers['X-Organization-Id'] = orgId;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const response = await fetch(tensrApiUrl(`/datasets/${datasetId}/upload-status`), { headers });
    if (!response.ok) return null;
    const body = (await response.json()) as {
      status?: string;
      prep?: Record<string, unknown>;
    };
    if (body.prep && typeof body.prep === 'object') return body.prep;
    // Commit can land before finalize stores the proposal; keep asking briefly.
    if (body.status === 'running' && attempt + 1 < attempts) {
      if (delayMs) await new Promise(resolve => setTimeout(resolve, delayMs));
      continue;
    }
    return null;
  }
  return null;
}

export async function skipUploadPrep(datasetId: string, token: string): Promise<void> {
  const orgId = activeOrgIdFromStorage();
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (orgId && orgId !== PERSONAL_ACCOUNT_KEY) headers['X-Organization-Id'] = orgId;
  await fetch(tensrApiUrl(`/datasets/${datasetId}/prep/skip`), { method: 'POST', headers });
}

export async function applyUploadPrep(
  datasetId: string,
  token: string,
  body: Record<string, boolean>
): Promise<{ dataset_id: string }> {
  const orgId = activeOrgIdFromStorage();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
  if (orgId && orgId !== PERSONAL_ACCOUNT_KEY) headers['X-Organization-Id'] = orgId;
  const response = await fetch(tensrApiUrl(`/datasets/${datasetId}/prep/apply`), {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(
      formatApiErrorMessage(new ApiRequestError(response.status, await response.text()))
    );
  }
  const saved = (await response.json()) as { dataset_id?: string };
  if (!saved.dataset_id) throw new Error('The prepared file was not saved.');
  return { dataset_id: saved.dataset_id };
}

/** The plan's size limit refused the file. Carries the server's words for the limit card. */
export class UploadTooLargeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UploadTooLargeError';
  }
}

/** The error an upload failure should throw: the limit card for a size refusal, plain otherwise. */
export function uploadFailure(status: number, bodyText: string): Error {
  const error = new ApiRequestError(status, bodyText);
  const message = formatApiErrorMessage(error);
  return status === 413 && /file_too_large/.test(bodyText)
    ? new UploadTooLargeError(message)
    : new Error(message);
}

export type DatasetUploadResult = {
  dataset_id: string;
  [key: string]: unknown;
};

export type RememberedUpload = {
  name: string;
  size: number;
  lastModified: number;
  datasetId: string;
};

/** A retry of the same file keeps the dataset the first upload created. */
export function rememberedDatasetId(
  remembered: RememberedUpload | null,
  file: { name: string; size: number; lastModified: number }
): string | null {
  if (
    !remembered ||
    remembered.name !== file.name ||
    remembered.size !== file.size ||
    remembered.lastModified !== file.lastModified
  ) {
    return null;
  }
  return remembered.datasetId;
}

/** Same Content-Type must be signed on the presign and sent on the S3 PUT. */
export function contentTypeForDatasetUpload(fileType?: string | null): string {
  const trimmed = (fileType || '').trim();
  return trimmed || 'application/octet-stream';
}

const GATEWAY_TIMEOUT = new Set([500, 502, 503, 504]);

/** Poll only the finish status. Opening the dataset is a different route. */
export async function waitForFinishedUpload(
  datasetId: string,
  token: string,
  orgHeader: Record<string, string>,
  onProgress?: (pct: number) => void,
  attempts = 40,
  delayMs = 2000
): Promise<DatasetUploadResult | null> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (delayMs) await new Promise(resolve => setTimeout(resolve, delayMs));
    onProgress?.(Math.min(99, 92 + attempt));
    const statusRes = await fetch(tensrApiUrl(`/datasets/${datasetId}/upload-status`), {
      headers: { Authorization: `Bearer ${token}`, ...orgHeader },
    }).catch(() => null);
    if (!statusRes?.ok) continue;
    const job = (await statusRes.json().catch(() => null)) as {
      status?: string;
      message?: string;
      prep?: Record<string, unknown>;
      import_note?: Record<string, unknown>;
    } | null;
    if (job?.status === 'failed') {
      throw new Error(job.message || 'The file could not be prepared.');
    }
    if (job?.status === 'ready') {
      onProgress?.(100);
      return {
        dataset_id: datasetId,
        ...(job.prep ? { prep: job.prep } : {}),
        ...(job.import_note ? { import_note: job.import_note } : {}),
      };
    }
  }
  return null;
}

type ResumeResponse = {
  dataset_id: string;
  upload_id: string;
  s3_key: string;
  part_size: number;
  part_count: number;
  uploaded: { part_number: number; size: number }[];
  parts: PartUrl[];
};

/**
 * Ask which parts storage already holds for an upload that was started and
 * interrupted. Null when it is gone, so the caller starts the file again.
 */
export async function resumeMultipartPlan(
  remembered: { dataset_id: string; upload_id: string; s3_key: string },
  file: { name: string; size: number },
  scope: string,
  token: string,
  orgHeader: Record<string, string>
): Promise<MultipartPlan | null> {
  const response = await fetch(
    tensrApiUrl(`/datasets/${remembered.dataset_id}/multipart/resume?scope=${scope}`),
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...orgHeader,
      },
      body: JSON.stringify({
        s3_key: remembered.s3_key,
        upload_id: remembered.upload_id,
        filename: file.name,
        size: file.size,
      }),
    }
  ).catch(() => null);
  if (!response || !response.ok) return null;
  const body = (await response.json().catch(() => null)) as ResumeResponse | null;
  if (!body || !body.upload_id) return null;
  return {
    dataset_id: body.dataset_id,
    s3_key: body.s3_key,
    upload_id: body.upload_id,
    part_size: body.part_size,
    part_count: body.part_count,
    parts: body.parts,
    uploaded: body.uploaded,
  };
}

export type UploadProgressInfo = {
  /** Share of the file storage already held when a dropped upload was picked up, 0-1. */
  resumedFraction?: number;
  /** True while no bytes have moved and we are waiting for online / Retry. */
  stalled?: boolean;
  /** Call to resume after a stall without waiting for the online event. */
  onRetry?: () => void;
};

type UploadEntitlements = { max_upload_bytes?: number; plan_code?: string } | null;

/** Presigned S3 upload when bucket is configured; direct POST for local dev only. */
export async function uploadDatasetFile(
  file: File,
  token: string,
  requestedScope: UploadScope,
  onProgress?: (pct: number, info?: UploadProgressInfo) => void,
  sheet?: string,
  /** Encoding name, or a putPart stub (tests pass putPart in this slot). */
  encodingOrPut?: string | PutPart,
  putPartOrEntitlements?: PutPart | UploadEntitlements,
  maybeEntitlements?: UploadEntitlements
): Promise<DatasetUploadResult> {
  let encoding: string | undefined;
  let putPart: PutPart = putPartWithXhr;
  let entitlements: UploadEntitlements = null;
  if (typeof encodingOrPut === 'function') {
    putPart = encodingOrPut;
    if (putPartOrEntitlements && typeof putPartOrEntitlements === 'object') {
      entitlements = putPartOrEntitlements;
    }
  } else {
    encoding = encodingOrPut;
    if (typeof putPartOrEntitlements === 'function') {
      putPart = putPartOrEntitlements;
      entitlements = maybeEntitlements ?? null;
    } else {
      entitlements = (putPartOrEntitlements as UploadEntitlements) ?? maybeEntitlements ?? null;
    }
  }

  const fileName = file.name;
  const contentType = contentTypeForDatasetUpload(file.type);
  const { scope, orgId } = resolveUploadTarget(requestedScope, activeOrgIdFromStorage());
  const orgHeader: Record<string, string> = orgId ? { 'X-Organization-Id': orgId } : {};

  // Refuse before any byte leaves the browser (TEN-160 C8). Server upload-url also checks.
  if (entitlements) {
    const cap = uploadCapFromEntitlements(entitlements);
    if (file.size > cap) {
      throw new UploadTooLargeError(
        clientFileTooLargeMessage({
          filename: fileName,
          nbytes: file.size,
          cap,
          planCode: entitlements.plan_code,
        })
      );
    }
  }

  onProgress?.(5);

  // A big upload that dropped picks up from the parts storage already holds.
  let resumed: MultipartPlan | null = null;
  const remembered = recallMultipart(file, scope);
  if (remembered) {
    resumed = await resumeMultipartPlan(remembered, file, scope, token, orgHeader);
    if (!resumed) forgetMultipart(file, scope);
  }

  let presign: {
    mode?: string;
    dataset_id?: string;
    upload_url?: string;
    s3_key?: string;
  } & Partial<MultipartPlan> = resumed ? { mode: 's3_multipart', ...resumed } : {};

  if (!resumed) {
    const uploadUrlRes = await fetch(tensrApiUrl(`/datasets/upload-url?scope=${scope}`), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...orgHeader,
      },
      body: JSON.stringify({
        filename: fileName,
        content_type: contentType,
        // The plan limit applies before any byte is sent; big files go up in parts.
        size: file.size,
      }),
    }).catch(() => {
      throw new Error(
        'Could not reach Tensr to start the upload. Check your connection, then try again.'
      );
    });
    if (handleUnauthorizedResponse(uploadUrlRes)) {
      throw new Error('Session expired');
    }
    if (!uploadUrlRes.ok) {
      throw uploadFailure(uploadUrlRes.status, await uploadUrlRes.text());
    }
    presign = (await uploadUrlRes.json()) as typeof presign;
  }

  const inParts =
    presign.mode === 's3_multipart' &&
    !!presign.upload_id &&
    !!presign.dataset_id &&
    !!presign.s3_key &&
    !!presign.part_size &&
    !!presign.part_count;

  if (
    inParts ||
    (presign.mode === 's3' && presign.upload_url && presign.dataset_id && presign.s3_key)
  ) {
    if (inParts) {
      const plan = presign as MultipartPlan;
      rememberMultipart(file, scope, plan);
      const heldBytes = (plan.uploaded || []).reduce((sum, part) => sum + part.size, 0);
      const resumedFraction =
        heldBytes > 0 && file.size > 0 ? Math.min(1, heldBytes / file.size) : undefined;
      let retryTrigger: (() => void) | null = null;
      const emit = (fraction: number, stalled: boolean) => {
        const info: UploadProgressInfo = {
          ...(resumedFraction != null ? { resumedFraction } : {}),
          stalled,
          onRetry: () => retryTrigger?.(),
        };
        onProgress?.(5 + Math.round(fraction * 85), info);
      };
      let lastFraction = heldBytes > 0 && file.size > 0 ? heldBytes / file.size : 0;
      await uploadParts({
        file,
        plan,
        put: putPart,
        refresh: async () => {
          const next = await resumeMultipartPlan(plan, file, scope, token, orgHeader);
          if (!next) throw new Error('The upload is no longer available.');
          return next;
        },
        onProgress: fraction => {
          lastFraction = fraction;
          emit(fraction, false);
        },
        onStall: stalled => emit(lastFraction, stalled),
        waitForReconnect: () =>
          new Promise<void>(resolve => {
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              retryTrigger = null;
              if (typeof window !== 'undefined') {
                window.removeEventListener('online', finish);
              }
              resolve();
            };
            retryTrigger = finish;
            if (typeof window !== 'undefined') {
              window.addEventListener('online', finish);
            }
          }),
      });
    } else {
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.upload.addEventListener('progress', event => {
          if (event.lengthComputable && onProgress) {
            onProgress(5 + Math.round((event.loaded / event.total) * 85));
          }
        });
        xhr.addEventListener('load', () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error(`S3 upload failed (${xhr.status})`));
        });
        xhr.addEventListener('error', () =>
          reject(
            new Error(
              'Could not reach storage to finish the upload. Check your connection and try again.'
            )
          )
        );
        xhr.open('PUT', presign.upload_url!);
        xhr.setRequestHeader('Content-Type', contentType);
        xhr.send(file);
      });
    }

    onProgress?.(92);
    const sheetQuery = sheet ? `&sheet=${encodeURIComponent(sheet)}` : '';
    const encodingQuery = encoding ? `&encoding=${encodeURIComponent(encoding)}` : '';
    const completeRes = await fetch(
      tensrApiUrl(
        `/datasets/${presign.dataset_id}/complete-upload?scope=${scope}${sheetQuery}${encodingQuery}`
      ),
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          ...orgHeader,
        },
        body: JSON.stringify({
          s3_key: presign.s3_key,
          filename: fileName,
          ...(inParts ? { upload_id: presign.upload_id, part_count: presign.part_count } : {}),
        }),
      }
    );
    if (handleUnauthorizedResponse(completeRes)) {
      throw new Error('Session expired');
    }
    // The parts are joined once the finish call has been accepted; a resume has nothing left to resume.
    if (inParts && (completeRes.ok || completeRes.status === 202)) {
      forgetMultipart(file, scope);
    }
    if (inParts && completeRes.status === 413) forgetMultipart(file, scope);
    if (completeRes.status === 202 || !completeRes.ok) {
      const bodyText = completeRes.status === 202 ? '' : await completeRes.text();
      if (completeRes.status === 202 || GATEWAY_TIMEOUT.has(completeRes.status)) {
        const stored = await waitForFinishedUpload(
          presign.dataset_id as string,
          token,
          orgHeader,
          onProgress
        );
        if (stored) return stored;
      }
      if (completeRes.status === 202) {
        throw new Error('The file is still being prepared. Try again in a moment.');
      }
      throw uploadFailure(completeRes.status, bodyText);
    }
    const body = (await completeRes.json()) as DatasetUploadResult;
    if (!body.dataset_id) {
      throw new Error('Upload succeeded but no dataset id returned');
    }
    onProgress?.(100);
    return body;
  }

  // Local dev without DATASET_BUCKET
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('file', file);
    const xhr = new XMLHttpRequest();
    xhr.upload.addEventListener('progress', event => {
      if (event.lengthComputable && onProgress) {
        onProgress(5 + Math.round((event.loaded / event.total) * 90));
      }
    });
    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const body = JSON.parse(xhr.responseText || '{}') as DatasetUploadResult;
          if (!body.dataset_id) {
            reject(new Error('Upload succeeded but no dataset id returned'));
            return;
          }
          onProgress?.(100);
          resolve(body);
        } catch {
          reject(new Error('Invalid response from server'));
        }
      } else {
        reject(uploadFailure(xhr.status, xhr.responseText || ''));
      }
    });
    xhr.addEventListener('error', () =>
      reject(
        new Error('Could not reach Tensr to upload the file. Check your connection and try again.')
      )
    );
    const sheetQuery = sheet ? `&sheet=${encodeURIComponent(sheet)}` : '';
    const encodingQuery = encoding ? `&encoding=${encodeURIComponent(encoding)}` : '';
    xhr.open('POST', tensrApiUrl(`/datasets/upload?scope=${scope}${sheetQuery}${encodingQuery}`));
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    if (orgId) xhr.setRequestHeader('X-Organization-Id', orgId);
    xhr.send(formData);
  });
}
