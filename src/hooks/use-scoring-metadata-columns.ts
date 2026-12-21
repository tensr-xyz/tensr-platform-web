'use client';

import { useEffect, useState } from 'react';
import { flowJson } from '@/lib/flow-api';
import type { ScoringColumn } from '@/lib/score-answers-open-ends';

type MetadataColumn = ScoringColumn & { name?: string };

/**
 * Column list for Sentiment / Classifier / Advanced text pickers.
 * Same GET /metadata Themes uses — stored type + provenance, not /schema.
 */
export function useScoringMetadataColumns(datasetId: string | null | undefined) {
  const [columns, setColumns] = useState<ScoringColumn[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!datasetId) {
      setColumns(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setColumns(null);
    void flowJson<{ columns?: MetadataColumn[] }>(`/datasets/${datasetId}/metadata`)
      .then(meta => {
        if (cancelled) return;
        setColumns(
          (meta.columns || [])
            .map(column => ({
              name: column.name || '',
              label: column.label || column.name || '',
              type: column.type,
              measure: column.measure,
              value_labels: column.value_labels,
              n_unique: column.n_unique,
              n_rows: column.n_rows,
              source_text_column: column.source_text_column,
              first_theme_of: column.first_theme_of,
              coded_multi: column.coded_multi,
              multi_response: column.multi_response,
              producing_operation: column.producing_operation,
              codeframe: column.codeframe,
              sentiment_frame: column.sentiment_frame,
              classifier_frame: column.classifier_frame,
              storage_type: column.storage_type,
              open_end: column.open_end,
              treat_as_wave: column.treat_as_wave,
            }))
            .filter(column => column.name)
        );
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setColumns([]);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [datasetId]);

  return { columns, loading };
}
