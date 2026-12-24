'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  buildExplainThisPanel,
  explainThisChatPrompt,
  seedChatDraft,
  sendExplainToChat,
} from '@/lib/explain-this';
import {
  chatPromptForWarnings,
  explainWarnings,
  warningCountLabel,
  warningLines,
} from '@/lib/explain-warnings';
import { getStytchBearerForTensrApi } from '@/utils/auth';

type WarningCard = { phase: 'busy' | 'done' | 'error'; text: string };

/** Paper 10g · table toolbar → Explain this; TEN-174 · Warnings as cards. */
export function ExplainThisPanel({
  title,
  lead,
  footnote,
  checks,
  baseNote,
  projectId,
  datasetId,
  checkItems,
}: {
  title?: string;
  lead?: string;
  footnote?: string;
  checks?: string[];
  baseNote?: string;
  projectId?: string;
  datasetId?: string;
  /** Structured chips when available (warn preferred for Explain all). */
  checkItems?: Array<{ label: string; warn?: boolean }>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [cards, setCards] = useState<Record<string, WarningCard>>({});

  const local = useMemo(
    () =>
      buildExplainThisPanel({
        title,
        lead,
        footnote,
        checks: checks || (checkItems || []).map(item => item.label).filter(Boolean),
        baseNote,
      }),
    [title, lead, footnote, checks, checkItems, baseNote]
  );
  const lines = useMemo(() => warningLines({ checkItems, checks }), [checkItems, checks]);

  const care = lines.length
    ? lines
    : local.sections.find(section => section.label === 'Read with care')?.body;

  const sendExplain = (warning?: string) => {
    if (!projectId) return;
    const prompt = explainThisChatPrompt({
      title,
      lead,
      footnote,
      checks: warning
        ? [warning, ...lines.filter(line => line !== warning)]
        : lines.length
          ? lines
          : checks,
      baseNote,
      warning: warning || (typeof care === 'string' && !lines.length ? care : undefined),
    });
    const href = sendExplainToChat(projectId, prompt);
    if (href) router.push(href);
  };

  /** One warning per call, so each card carries its own explanation. */
  const explainLines = async (picked: string[]) => {
    const token = getStytchBearerForTensrApi();
    setOpen(true);
    if (!token) {
      setCards(current => ({
        ...current,
        ...Object.fromEntries(
          picked.map(line => [line, { phase: 'error', text: 'Sign in to explain warnings.' }])
        ),
      }));
      return;
    }
    setCards(current => ({
      ...current,
      ...Object.fromEntries(picked.map(line => [line, { phase: 'busy', text: '' }])),
    }));
    await Promise.all(
      picked.map(async line => {
        try {
          const result = await explainWarnings(
            { warnings: [{ message: line, source: 'output' }], scope: 'one', datasetId, projectId },
            token
          );
          const text = (result.markdown || '').trim();
          setCards(current => ({
            ...current,
            [line]: text
              ? { phase: 'done', text }
              : { phase: 'error', text: 'No explanation came back.' },
          }));
        } catch (err) {
          setCards(current => ({
            ...current,
            [line]: {
              phase: 'error',
              text: err instanceof Error ? err.message : 'Could not explain this warning.',
            },
          }));
        }
      })
    );
  };

  const explained = lines.filter(line => cards[line]?.phase === 'done');
  const panel = {
    ...local,
    reportNotePrompt: explained.length
      ? `${local.reportNotePrompt}\n\nWarnings explained:\n${explained
          .map(line => `- ${line}: ${cards[line]?.text}`)
          .join('\n')}`
      : local.reportNotePrompt,
  };
  const busy = lines.some(line => cards[line]?.phase === 'busy');

  const goChat = (prompt: string) => {
    if (!projectId) return;
    const href = seedChatDraft(projectId, prompt);
    if (href) router.push(href);
  };

  const askAboutAll = () => goChat(chatPromptForWarnings(lines, 'all'));

  return (
    <div className="explain-this">
      {!open ? (
        <div className="explain-this-toolbar">
          <Button
            type="button"
            className="explain-this-btn"
            disabled={!projectId}
            onClick={() => {
              if (lines.length > 1 && projectId) {
                const prompt = [
                  chatPromptForWarnings(lines, 'all'),
                  title || '',
                  lead || '',
                  footnote || '',
                  baseNote || '',
                ]
                  .filter(Boolean)
                  .join('\n');
                const href = sendExplainToChat(projectId, prompt);
                if (href) router.push(href);
                return;
              }
              sendExplain(lines.length === 1 ? lines[0] : undefined);
            }}
          >
            Explain this
          </Button>
          {lines.length ? (
            <Button
              type="button"
              className="explain-this-link"
              disabled={busy}
              onClick={() => (lines.length > 1 ? void explainLines(lines) : sendExplain(lines[0]))}
            >
              {lines.length > 1 ? 'Explain all warnings' : 'Explain this warning'}
            </Button>
          ) : null}
        </div>
      ) : null}

      {open ? (
        <div className="explain-this-card" role="region" aria-label="Explain this">
          <div className="explain-this-card-head">
            <div className="explain-this-title">{panel.title}</div>
            <Button type="button" className="explain-this-btn" onClick={() => setOpen(false)}>
              Close
            </Button>
          </div>
          <div className="explain-this-body">
            {panel.sections.map(section => (
              <p key={section.label} className="explain-this-section">
                <span className="explain-this-label">{section.label}:</span> {section.body}
              </p>
            ))}
            <p className="explain-this-based">{panel.basedOn}</p>
          </div>
          {lines.length ? (
            <div className="explain-warnings" role="group" aria-label="Warnings on this output">
              <div className="explain-warnings-head">
                <span className="explain-warnings-count">{warningCountLabel(lines.length)}</span>
                {lines.length > 1 ? (
                  <Button
                    type="button"
                    className="explain-this-btn"
                    disabled={busy}
                    onClick={() => void explainLines(lines)}
                  >
                    Explain all warnings
                  </Button>
                ) : null}
              </div>
              {lines.map(line => {
                const card = cards[line];
                return (
                  <div
                    key={line}
                    className="explain-warning-card"
                    data-phase={card?.phase || 'idle'}
                  >
                    <div className="explain-warning-row">
                      <span className="explain-warning-dot" aria-hidden />
                      <span className="explain-warning-text">{line}</span>
                      {card?.phase === 'busy' ? (
                        <span className="explain-warning-status">Writing the explanation…</span>
                      ) : (
                        <Button
                          type="button"
                          className="explain-this-btn"
                          aria-label={`Explain this warning: ${line}`}
                          onClick={() => sendExplain(line)}
                        >
                          Explain this
                        </Button>
                      )}
                    </div>
                    {card?.phase === 'error' ? <p className="flow-error">{card.text}</p> : null}
                    {card?.phase === 'done' ? (
                      <div className="explain-warning-answer">
                        <p className="explain-this-section">{card.text}</p>
                        <div className="explain-this-actions">
                          <Button
                            type="button"
                            className="explain-this-action"
                            disabled={!projectId}
                            onClick={() => goChat(chatPromptForWarnings([line], 'one'))}
                          >
                            Ask a follow-up in chat
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
          <div className="explain-this-actions">
            <Button
              type="button"
              className="explain-this-action"
              disabled={!projectId || busy}
              onClick={() => goChat(panel.reportNotePrompt)}
            >
              Add to report as a note
            </Button>
            {lines.length > 1 ? (
              <Button
                type="button"
                className="explain-this-action"
                disabled={!projectId || busy}
                onClick={askAboutAll}
              >
                Ask about all warnings in chat
              </Button>
            ) : null}
            <Button
              type="button"
              className="explain-this-action"
              disabled={!projectId || busy}
              onClick={() => goChat(panel.chatPrompt)}
            >
              Ask a follow-up in chat
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
