'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import './interview-summary-panel.css';

export type SummaryQaPair = {
  question?: string;
  answer?: string;
  passage_ids?: string[];
  timestamps?: string[];
  citation?: string;
};

export type SummarySection = {
  id: string;
  number?: number;
  title: string;
  summary?: string;
  asked?: boolean;
  passage_ids?: string[];
  passage_count?: number;
  passage_link_label?: string;
  qa_pairs?: SummaryQaPair[];
};

export type InterviewSummary = {
  label?: string;
  eyebrow?: string;
  lead?: string;
  sections?: SummarySection[];
  section_count?: number;
  guide_section_count?: number;
  asked_count?: number;
  skipped_count?: number;
  qa_pair_count?: number;
  model_call?: { status?: string; error?: string | null; raw_bytes?: number } | null;
};

export function isModelCallFailureText(text: string | null | undefined): boolean {
  return String(text || '')
    .trim()
    .toLowerCase()
    .startsWith('model call failed:');
}

type SideTab = 'summary' | 'qa' | 'codes';

export type GuideSectionInput = {
  index?: number;
  title?: string;
  blurb?: string;
  questions?: string[];
  objectives?: string[];
};

/** Turn a stored discussion-guide payload into pasteable markdown for summaries. */
export function guideMarkdownFromSections(
  sections: GuideSectionInput[] | undefined | null
): string {
  const rows = sections || [];
  if (!rows.length) return '';
  const lines = ['# Discussion guide', ''];
  rows.forEach((section, i) => {
    const index = Number(section.index) > 0 ? Number(section.index) : i + 1;
    const title = String(section.title || `Section ${index}`).trim() || `Section ${index}`;
    lines.push(`## Section ${index}: ${title}`);
    const blurb = String(section.blurb || '').trim();
    if (blurb) lines.push(blurb);
    const objectives = (section.objectives || []).map(o => String(o).trim()).filter(Boolean);
    if (objectives.length) {
      lines.push('Objectives:');
      objectives.forEach(o => lines.push(`- ${o}`));
    }
    const questions = (section.questions || []).map(q => String(q).trim()).filter(Boolean);
    if (questions.length) {
      lines.push('Questions:');
      questions.forEach(q => lines.push(`- ${q}`));
    }
    lines.push('');
  });
  return `${lines.join('\n').trim()}\n`;
}

type Props = {
  summary: InterviewSummary | null;
  loading?: boolean;
  error?: string | null;
  /** True when the project already has an uploaded discussion guide (Details). */
  hasGuide?: boolean;
  guideText?: string;
  onGuideTextChange?: (value: string) => void;
  codesPanel: ReactNode;
  onJumpToPassages?: (passageIds: string[]) => void;
  onRetrySummary?: () => void;
};

/** Pick the active side tab label the way I2 names them. */
export function sideTabLabel(tab: SideTab): string {
  if (tab === 'qa') return 'Q&A by guide';
  if (tab === 'codes') return 'Codes';
  return 'Summary';
}

/** Format a section heading as "1 · Warm-up". */
export function sectionHeading(section: SummarySection): string {
  const number = section.number != null ? `${section.number} · ` : '';
  return `${number}${section.title}`.trim();
}

export function InterviewSummaryPanel({
  summary,
  loading = false,
  error = null,
  hasGuide = false,
  guideText = '',
  onGuideTextChange,
  codesPanel,
  onJumpToPassages,
  onRetrySummary,
}: Props) {
  const [tab, setTab] = useState<SideTab>('summary');
  const sections = summary?.sections || [];
  const modelFailed =
    isModelCallFailureText(summary?.lead) ||
    sections.some(section => section.asked && isModelCallFailureText(section.summary));

  return (
    <div className="interview-summary-panel" data-testid="interview-summary-panel">
      <div className="interview-summary-tabs" role="tablist" aria-label="Interview panel">
        {(['summary', 'qa', 'codes'] as SideTab[]).map(item => (
          <Button
            key={item}
            type="button"
            role="tab"
            className="interview-summary-tab"
            data-active={tab === item || undefined}
            aria-selected={tab === item}
            data-testid={`interview-summary-tab-${item}`}
            onClick={() => setTab(item)}
          >
            {sideTabLabel(item)}
          </Button>
        ))}
      </div>

      {tab === 'codes' ? (
        <div className="interview-summary-codes">{codesPanel}</div>
      ) : loading ? (
        <p className="flow-muted interview-summary-empty">Building summary…</p>
      ) : error ? (
        <div className="interview-summary-empty" data-testid="interview-summary-error">
          <p className="flow-error">{error}</p>
          {onRetrySummary ? (
            <Button type="button" className="flow-btn" onClick={onRetrySummary}>
              Retry
            </Button>
          ) : null}
        </div>
      ) : !summary ? (
        <div className="interview-summary-empty">
          {hasGuide ? (
            <p className="flow-muted" data-testid="interview-summary-waiting">
              Building summary from the project discussion guide…
            </p>
          ) : (
            <>
              <p className="flow-muted">
                Paste the discussion guide to summarise this interview by section.
              </p>
              {onGuideTextChange ? (
                <Textarea
                  className="interview-summary-guide"
                  aria-label="Discussion guide"
                  data-testid="interview-summary-guide"
                  placeholder={'## 1 Warm-up\nDaily habits.\n\n## 2 Drivers\nWhat they choose.'}
                  value={guideText}
                  onChange={event => onGuideTextChange(event.target.value)}
                  rows={8}
                />
              ) : null}
            </>
          )}
        </div>
      ) : tab === 'summary' ? (
        <div className="interview-summary-body" data-testid="interview-summary-sections">
          <p className="interview-summary-eyebrow">
            {summary.eyebrow || `${summary.label || 'Interview'} · by guide section`}
          </p>
          {modelFailed && onRetrySummary ? (
            <div
              className="interview-summary-model-error"
              data-testid="interview-summary-model-error"
            >
              <p className="flow-error">{summary.lead}</p>
              <Button type="button" className="flow-btn" onClick={onRetrySummary}>
                Retry
              </Button>
            </div>
          ) : null}
          {sections.map(section => (
            <div
              key={section.id}
              className="interview-summary-section"
              data-asked={section.asked ? 'true' : 'false'}
              data-testid={`interview-summary-section-${section.number ?? section.id}`}
            >
              <div className="interview-summary-section-title">{sectionHeading(section)}</div>
              <p
                className={
                  section.asked ? 'interview-summary-blurb' : 'interview-summary-blurb muted'
                }
              >
                {section.summary}
              </p>
              {section.asked && section.passage_link_label ? (
                <Button
                  type="button"
                  className="interview-summary-passages"
                  onClick={() => onJumpToPassages?.(section.passage_ids || [])}
                >
                  {section.passage_link_label}
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <div className="interview-summary-body" data-testid="interview-summary-qa">
          <p className="interview-summary-eyebrow">Q&A pairs by guide section</p>
          {sections.map(section => (
            <div key={section.id} className="interview-summary-section">
              <div className="interview-summary-section-title">{sectionHeading(section)}</div>
              {!section.asked || !(section.qa_pairs || []).length ? (
                <p className="interview-summary-blurb muted">
                  {section.asked
                    ? 'No question-and-answer pairs captured in this section.'
                    : section.summary}
                </p>
              ) : (
                (section.qa_pairs || []).map((pair, index) => (
                  <div
                    key={`${section.id}-${index}`}
                    className="interview-summary-qa-pair"
                    data-testid="interview-summary-qa-pair"
                  >
                    <p className="interview-summary-q">{pair.question}</p>
                    <p className="interview-summary-a">{pair.answer}</p>
                    {pair.citation ? (
                      <Button
                        type="button"
                        className="interview-summary-passages"
                        onClick={() => onJumpToPassages?.(pair.passage_ids || [])}
                      >
                        {pair.citation}
                      </Button>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Lead card under the transcript (I2 "Agent summary of this interview"). */
export function InterviewSummaryLead({
  lead,
  hasGuide = false,
  loading = false,
  onRetry,
}: {
  lead?: string | null;
  /** When true, never ask the user to add a guide (Details already has one). */
  hasGuide?: boolean;
  loading?: boolean;
  onRetry?: () => void;
}) {
  if (lead) {
    const failed = isModelCallFailureText(lead);
    return (
      <div className="interviews-summary" data-testid="interview-summary-lead">
        <span className="interviews-summary-label">
          <i /> Agent summary of this interview
        </span>
        <p>{lead}</p>
        {failed && onRetry ? (
          <Button
            type="button"
            className="flow-btn"
            onClick={onRetry}
            data-testid="interview-summary-lead-retry"
          >
            Retry
          </Button>
        ) : null}
      </div>
    );
  }
  if (loading || hasGuide) {
    return (
      <div className="interviews-summary" data-testid="interview-summary-lead-waiting">
        <span className="interviews-summary-label">
          <i /> Agent summary of this interview
        </span>
        <p>Building summary from the project discussion guide…</p>
      </div>
    );
  }
  return (
    <div className="interviews-summary" data-soon data-testid="interview-summary-lead-empty">
      <span className="interviews-summary-label">
        <i /> Agent summary of this interview
      </span>
      <p>Add a discussion guide to summarise this interview.</p>
    </div>
  );
}
