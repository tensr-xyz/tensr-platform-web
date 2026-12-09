'use client';

import { ChoiceSelect } from '@/components/ui/select';
import { useProjectDetail } from '@/hooks/api/use-project-data';
import { useOutputStyle } from '@/hooks/use-output-style';
import {
  OUTPUT_STYLES,
  OUTPUT_STYLE_ORDER,
  resolveOutputStyleId,
  type OutputStyleId,
} from '@/lib/output-styles';
import './project-output-style.css';

/** TEN-251 · Details side column: the academic style for every result on this project. */
export function ProjectOutputStylePanel({
  projectId,
  readOnly,
}: {
  projectId: string;
  /** Askers and viewers see the setting but cannot change it. */
  readOnly?: boolean;
}) {
  const detailQuery = useProjectDetail(projectId);
  const serverStyle = detailQuery.data?.project?.output_style;
  const [style, choose] = useOutputStyle(projectId, serverStyle);
  const loading = !detailQuery.data && !detailQuery.isError;
  const locked = Boolean(readOnly) || loading;

  const pick = (value: string) => {
    if (locked) return;
    const id = resolveOutputStyleId(value) as OutputStyleId | null;
    if (id) choose(id);
  };

  return (
    <div className="project-output-style">
      <div className="project-output-style-head">
        <span className="flow-muted details-label">Style</span>
        <span className="flow-muted">Used by: results, copy, export</span>
      </div>
      <label className="project-output-style-field">
        <span>How results are written</span>
        <ChoiceSelect
          aria-label="Project output style"
          className="flow-input"
          value={style}
          disabled={locked}
          noun="style"
          options={OUTPUT_STYLE_ORDER.map(id => ({
            value: id,
            label: OUTPUT_STYLES[id].label,
          }))}
          onValueChange={pick}
        />
      </label>
      <p className="flow-muted project-output-style-note">
        APA 7, Harvard, MLA, Chicago or SPSS-style. Sets tables, p values and the written result for
        every card and export on this project.
      </p>
    </div>
  );
}
