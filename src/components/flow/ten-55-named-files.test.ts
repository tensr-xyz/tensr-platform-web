import { namedProjectFileKey } from '@/lib/project-named-files';
import { projectTablesPath } from '@/components/flow/project-tables';

function overviewPath(projectId: string, fileKey: string): string {
  return `/api/projects/${projectId}/overview${
    fileKey ? `?dataset_ids=${encodeURIComponent(fileKey)}` : ''
  }`;
}

/**
 * TEN-55: Tables / Report / Responses must not hit the owner-scan list while
 * project files are still unknown. These cases mirror the screens' gate.
 */
describe('TEN-55 named-file gates on Tables, Report, Responses', () => {
  it.each([
    {
      screen: 'Tables',
      ids: [] as string[],
      settled: false,
      fetch: false,
    },
    {
      screen: 'Report',
      ids: ['wave-a', 'wave-b'],
      settled: false,
      fetch: true,
      pathIncludes: 'dataset_ids=wave-a%2Cwave-b',
    },
    {
      screen: 'Responses',
      ids: ['only'],
      settled: true,
      fetch: true,
      pathIncludes: 'dataset_ids=only',
    },
    {
      screen: 'Tables empty project',
      ids: [] as string[],
      settled: true,
      fetch: true,
      pathIncludes: null as string | null,
    },
  ])(
    '$screen: settled=$settled ids=$ids → fetch=$fetch',
    ({ ids, settled, fetch, pathIncludes }) => {
      const key = namedProjectFileKey(ids, settled);
      expect(key !== null).toBe(fetch);
      if (!fetch || key === null) return;
      const tablesPath = projectTablesPath('proj', key ? key.split(',') : []);
      if (pathIncludes) {
        expect(tablesPath).toContain(pathIncludes);
        expect(overviewPath('proj', key)).toContain(pathIncludes);
      } else {
        expect(tablesPath).toBe('/api/projects/proj/tables');
        expect(overviewPath('proj', key)).toBe('/api/projects/proj/overview');
      }
    }
  );
});
