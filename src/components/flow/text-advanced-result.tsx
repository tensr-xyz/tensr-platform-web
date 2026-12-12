'use client';

import { Button } from '@/components/ui/button';
import type { TextAdvancedKind } from '@/lib/text-advanced';
import './text-advanced-result.css';

type TreeNode = {
  label?: string;
  n?: number;
  weight?: number;
  positive_share?: number;
  children?: TreeNode[];
};

/** On-screen map / tree / matrix result for Advanced text tools. */
export function TextAdvancedResult({
  kind,
  result,
}: {
  kind: TextAdvancedKind;
  result: Record<string, unknown>;
}) {
  if (kind === 'co_occurrence') {
    const nodes = (result.nodes as { id?: string; label?: string; weight?: number }[]) || [];
    const edges = (result.edges as { label?: string; weight?: number }[]) || [];
    if (!nodes.length && !edges.length) return <p>No co-occurring word pairs found.</p>;
    return (
      <div className="text-adv-result" data-testid="text-adv-map">
        <p className="text-adv-result-kicker">Word map · linked pairs</p>
        <ul className="text-adv-map-edges">
          {edges.slice(0, 24).map(edge => (
            <li key={`${edge.label}-${edge.weight}`}>
              <span className="text-adv-map-pair">{edge.label}</span>
              <span className="text-adv-map-n">{Math.round(Number(edge.weight || 0))}</span>
            </li>
          ))}
        </ul>
        <div className="text-adv-map-nodes" aria-label="Words">
          {nodes.slice(0, 20).map(node => (
            <span key={node.id || node.label} className="text-adv-map-node">
              {node.label}
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (kind === 'word_tree') {
    const tree = result.tree as TreeNode | undefined;
    if (!tree?.label) return <p>No word tree.</p>;
    return (
      <div className="text-adv-result" data-testid="text-adv-tree">
        <p className="text-adv-result-kicker">
          Predictive tree
          {result.positive_label
            ? ` · ${String(result.positive_label)} vs ${String(result.negative_label)}`
            : ''}
        </p>
        <TreeBlock node={tree} depth={0} />
      </div>
    );
  }

  if (kind === 'text_pca') {
    const components =
      (result.components as {
        label?: string;
        terms?: { label?: string }[];
        variance_share?: number;
      }[]) || [];
    return (
      <div className="text-adv-result" data-testid="text-adv-pca">
        <p className="text-adv-result-kicker">
          Text PCA
          {result.derived_dataset_id ? ' · scores saved as variables' : ''}
        </p>
        <ul className="text-adv-pca-list">
          {components.map(comp => (
            <li key={comp.label}>
              <strong>{comp.label}</strong>
              {comp.variance_share != null ? (
                <span className="text-adv-map-n">
                  {Math.round(Number(comp.variance_share) * 100)}%
                </span>
              ) : null}
              <span>
                {(comp.terms || [])
                  .slice(0, 6)
                  .map(term => term.label)
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (kind === 'term_document') {
    const terms = (result.terms as { label?: string; total?: number }[]) || [];
    const csv = String(result.download_csv || '');
    const filename = String(result.download_filename || 'term-document.csv');
    return (
      <div className="text-adv-result" data-testid="text-adv-tdm">
        <p className="text-adv-result-kicker">Term–document matrix</p>
        <p>
          {terms
            .slice(0, 8)
            .map(term => `${term.label} (${term.total})`)
            .join(' · ')}
        </p>
        {csv ? (
          <Button
            type="button"
            className="flow-btn text-adv-download"
            onClick={() => downloadCsv(csv, filename)}
          >
            Download CSV
          </Button>
        ) : null}
      </div>
    );
  }

  if (kind === 'tidied_text') {
    const preview = (result.preview as string[]) || [];
    return (
      <div className="text-adv-result" data-testid="text-adv-tidied">
        <p className="text-adv-result-kicker">{String(result.label || 'Tidied text')}</p>
        <p>{preview.slice(0, 3).join(' · ') || 'Saved.'}</p>
      </div>
    );
  }

  const samples = (result.samples as { original?: string; tidied?: string }[]) || [];
  return (
    <div className="text-adv-result" data-testid="text-adv-setup">
      <p className="text-adv-result-kicker">Text setup preview</p>
      <ul className="text-adv-setup-list">
        {samples.slice(0, 5).map((sample, index) => (
          <li key={`${sample.tidied}-${index}`}>
            <span>{sample.original}</span>
            <strong>{sample.tidied}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TreeBlock({ node, depth }: { node: TreeNode; depth: number }) {
  const n = Number(node.n ?? node.weight ?? 0);
  return (
    <div className="text-adv-tree-node" style={{ marginLeft: depth * 12 }}>
      <div className="text-adv-tree-row">
        <strong>{node.label}</strong>
        <span className="text-adv-map-n">n={n}</span>
        {node.positive_share != null ? (
          <span className="text-adv-map-n">{Math.round(Number(node.positive_share) * 100)}% +</span>
        ) : null}
      </div>
      {(node.children || []).map((child, index) => (
        <TreeBlock key={`${child.label}-${index}`} node={child} depth={depth + 1} />
      ))}
    </div>
  );
}

function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
