/**
 * TEN-303 C8 QA 13 Dec 06:15: Tables File picker opens on the project's in-use
 * version, not the newest interview-code prepare.
 */
import { currentVersionId } from '@/lib/current-version';
import { projectTableRows } from '@/components/flow/project-tables';

describe('Tables File picker stays on in-use (TEN-303 C8)', () => {
  it.each([
    {
      label: 'raked in use, newer interview codes prepare',
      active: 'ds-raked',
      files: [
        {
          dataset_id: 'ds-interview-codes',
          parent_dataset_id: 'ds-raked',
          created_at: '2026-12-13T06:02:00Z',
        },
        {
          dataset_id: 'ds-raked',
          parent_dataset_id: 'ds-root',
          created_at: '2026-12-10T12:00:00Z',
        },
        { dataset_id: 'ds-root', created_at: '2026-12-01T09:00:00Z' },
      ],
      expected: 'ds-raked',
    },
    {
      label: 'weighted in use, newer prepare first in list',
      active: 'ds-weighted',
      files: [
        {
          dataset_id: 'ds-codes',
          parent_dataset_id: 'ds-weighted',
          created_at: '2026-12-13T22:42:00Z',
        },
        {
          dataset_id: 'ds-weighted',
          parent_dataset_id: 'ds-upload',
          created_at: '2026-12-11T08:00:00Z',
        },
      ],
      expected: 'ds-weighted',
    },
    {
      label: 'active set even when missing from files list yet',
      active: 'ds-raked-region',
      files: [
        {
          dataset_id: 'ds-interview-codes',
          parent_dataset_id: 'ds-raked-region',
          created_at: '2026-12-13T06:02:00Z',
        },
      ],
      expected: 'ds-raked-region',
    },
  ])('$label → File value is in-use', ({ active, files, expected }) => {
    expect(currentVersionId(active, files)).toBe(expected);
  });

  it('rail tables attribute to in-use so opening them does not adopt the prepare', () => {
    const listed = projectTableRows(
      [
        { spec_id: 'nps-x-region', dataset_id: 'ds-interview-codes', label: 'NPS' },
        { spec_id: 'nps-x-region', dataset_id: 'ds-raked', label: 'NPS' },
        { spec_id: 'brand-x-age', dataset_id: 'ds-interview-codes', label: 'Brand' },
        { spec_id: 'brand-x-age', dataset_id: 'ds-raked', label: 'Brand' },
      ],
      '',
      'ds-raked'
    );
    expect(listed.every(table => table.datasetId === 'ds-raked')).toBe(true);
  });
});
