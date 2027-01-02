/** TEN-154 C7: the update route returns a finished file, and the web downloads that file. */

import { applyDeckUpdate } from '@/lib/deck-update';

const flowJson = jest.fn();
const downloadExport = jest.fn(async () => undefined);

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
  flowFetch: jest.fn(),
}));

jest.mock('@/components/flow/survey-screens', () => ({
  downloadExport: (...args: unknown[]) => downloadExport(...args),
}));

/** Reply recorded from POST /datasets/{id}/export/deck/update after a real update. */
const UPDATE_REPLY = {
  ok: true,
  export_id: 'pptx-updated-1',
  filename: 'deck.pptx',
  backup_filename: 'deck (before update).pptx',
  kind: 'pptx',
  review: { ok: true },
  deck_spec_id: 'spec-9',
  note: 'Updated in place. Keep a "(before update)" backup of the original.',
};

it('downloads the finished update instead of waiting for a job id', async () => {
  flowJson.mockResolvedValue(UPDATE_REPLY);
  const file = new File([new Uint8Array([80, 75, 3, 4])], 'deck.pptx');
  const result = await applyDeckUpdate({
    datasetId: 'ds-1',
    file,
    freshBase64: 'RlJFU0g=',
    saveBackup: false,
  });
  expect(result.filename).toBe('deck.pptx');
  expect(downloadExport).toHaveBeenCalledWith('/exports/pptx-updated-1', 'deck.pptx');
});
