'use client';
import { Loader } from '@/components/molecules/loading';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { flowJson } from '@/lib/flow-api';
import {
  ConceptScorecardScreen,
  type ConceptScorecardConcept,
  type ConceptScorecardInterview,
} from '@/components/flow/concept-scorecard-screen';

type Config = {
  concepts: ConceptScorecardConcept[];
  interviews: ConceptScorecardInterview[];
  liking_columns?: Record<string, string>;
  preference_column?: string | null;
  weight_column?: string | null;
  value_labels?: Record<string, Record<string, string>>;
  concept_section_label?: string;
};

/** Host for Q5: loads saved scorecard config, lets you add concepts, then renders the card. */
export function ConceptScorecardHost({ projectId }: { projectId: string }) {
  const [config, setConfig] = useState<Config | null>(null);
  const [error, setError] = useState('');
  const [draftLabel, setDraftLabel] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [slideNote, setSlideNote] = useState('');

  const reload = useCallback(() => {
    void flowJson<Config>(`/api/projects/${projectId}/concept-scorecard/config`)
      .then(page => {
        setConfig({
          concepts: page.concepts || [],
          interviews: page.interviews || [],
          liking_columns: page.liking_columns || {},
          preference_column: page.preference_column,
          weight_column: page.weight_column,
          value_labels: page.value_labels || {},
          concept_section_label: page.concept_section_label || 'the concept section',
        });
        setError('');
      })
      .catch(err => {
        setError(err instanceof Error ? err.message : 'Could not load scorecard config');
        setConfig({ concepts: [], interviews: [] });
      });
  }, [projectId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const save = async (next: Config) => {
    const saved = await flowJson<Config>(`/api/projects/${projectId}/concept-scorecard/config`, {
      method: 'PUT',
      body: JSON.stringify({
        concepts: next.concepts,
        interviews: next.interviews,
        liking_columns: next.liking_columns || {},
        preference_column: next.preference_column || null,
        weight_column: next.weight_column || null,
        value_labels: next.value_labels || {},
        concept_section_label: next.concept_section_label || 'the concept section',
      }),
    });
    setConfig({
      concepts: saved.concepts || [],
      interviews: saved.interviews || [],
      liking_columns: saved.liking_columns || {},
      preference_column: saved.preference_column,
      weight_column: saved.weight_column,
      value_labels: saved.value_labels || {},
      concept_section_label: saved.concept_section_label || 'the concept section',
    });
  };

  const addConcept = async () => {
    const label = draftLabel.trim();
    if (!label || !config) return;
    const letter = String.fromCharCode(65 + config.concepts.length);
    const next: Config = {
      ...config,
      concepts: [
        ...config.concepts,
        {
          id: `concept_${Date.now().toString(36)}`,
          label,
          description: draftDescription.trim(),
          letter,
        },
      ],
    };
    setDraftLabel('');
    setDraftDescription('');
    await save(next);
  };

  if (error && !config) {
    return <p className="concept-scorecard-error">{error}</p>;
  }
  if (!config) {
    return <Loader centered size="sm" message="Loading scorecard" />;
  }

  return (
    <div data-testid="concept-scorecard-host">
      {!config.concepts.length ? (
        <div
          className="concept-scorecard-empty"
          style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <p>
            Add each concept by name (and optional short definition). Interview preferences and
            survey columns come from the saved scorecard config.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Input
              aria-label="Concept name"
              placeholder="Concept name"
              value={draftLabel}
              onChange={event => setDraftLabel(event.target.value)}
              data-testid="concept-scorecard-new-name"
            />
            <Input
              aria-label="Concept definition"
              placeholder="Short definition"
              value={draftDescription}
              onChange={event => setDraftDescription(event.target.value)}
              data-testid="concept-scorecard-new-definition"
            />
            <Button
              type="button"
              onClick={() => void addConcept()}
              data-testid="concept-scorecard-add-concept"
            >
              Add concept
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div style={{ padding: '12px 40px 0', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Input
              aria-label="Concept name"
              placeholder="Add another concept"
              value={draftLabel}
              onChange={event => setDraftLabel(event.target.value)}
              data-testid="concept-scorecard-new-name"
            />
            <Button
              type="button"
              onClick={() => void addConcept()}
              data-testid="concept-scorecard-add-concept"
            >
              Add concept
            </Button>
          </div>
          <ConceptScorecardScreen
            projectId={projectId}
            concepts={config.concepts}
            interviews={config.interviews}
            likingColumns={config.liking_columns}
            preferenceColumn={config.preference_column}
            weightColumn={config.weight_column}
            valueLabels={config.value_labels}
            conceptSectionLabel={config.concept_section_label}
            onSlideAdded={slide => {
              setSlideNote(
                typeof slide.lead === 'string'
                  ? 'Scorecard slide ready on Report → Slides.'
                  : 'Scorecard slide ready.'
              );
            }}
          />
          {slideNote ? (
            <p className="concept-scorecard-note" style={{ padding: '0 40px' }}>
              {slideNote}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
