'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  blankFieldDraft,
  fieldLabelValue,
  loadProjectFields,
  parsePastedOptions,
  projectMatchesFieldFilter,
  saveProjectFields,
  SUGGESTED_PROJECT_FIELDS,
  type ProjectFieldDefinition,
  type ProjectFieldValues,
} from './project-fields';
import './project-fields-panel.css';

export type FieldFilter = { field: string; value: string };

/** J1 · Tags · Project fields manager. */
export function ProjectFieldsManagerDialog({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (fields: ProjectFieldDefinition[]) => void;
}) {
  const [rows, setRows] = useState<ProjectFieldDefinition[]>([]);
  const [suggested, setSuggested] = useState<string[]>([...SUGGESTED_PROJECT_FIELDS]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  /** One network load per open session — remounts while open reuse the shared cache. */
  const loadedForOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      loadedForOpenRef.current = false;
      return;
    }
    if (loadedForOpenRef.current) return;
    loadedForOpenRef.current = true;
    let live = true;
    setError('');
    void loadProjectFields()
      .then(page => {
        if (!live) return;
        setRows(page.fields?.length ? page.fields.map(cloneField) : []);
        if (page.suggested?.length) setSuggested(page.suggested);
      })
      .catch(err => {
        if (!live) return;
        setError(err instanceof Error ? err.message : 'Could not load project fields.');
      });
    return () => {
      live = false;
    };
  }, [open]);

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const payload = rows.map(row => ({
        id: row.id.startsWith('draft-') ? undefined : row.id,
        name: row.name.trim(),
        choice: row.choice,
        required: row.required,
        options: row.options.length
          ? row.options
          : parsePastedOptions((row as { optionsText?: string }).optionsText || ''),
        options_text: (row as { optionsText?: string }).optionsText || undefined,
      }));
      const page = await saveProjectFields(payload);
      const saved = page.fields || [];
      setRows(saved.map(cloneField));
      onSaved?.(saved);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save project fields.');
    } finally {
      setBusy(false);
    }
  };

  const unusedSuggested = suggested.filter(
    name => !rows.some(row => row.name.toLowerCase() === name.toLowerCase())
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flow-modal project-fields-dialog"
        aria-describedby="project-fields-help"
      >
        <DialogTitle>Project fields</DialogTitle>
        <DialogDescription id="project-fields-help">
          Optional labels such as Client, Brand, Market or Method. Single or multiple choice,
          required or optional. Paste options from a spreadsheet.
        </DialogDescription>
        {unusedSuggested.length ? (
          <div className="project-fields-suggested" aria-label="Suggested fields">
            {unusedSuggested.map(name => (
              <Button
                key={name}
                type="button"
                onClick={() => setRows(current => [...current, blankFieldDraft(name)])}
              >
                + {name}
              </Button>
            ))}
          </div>
        ) : null}
        <div>
          {rows.map((row, index) => (
            <div className="project-field-row" key={row.id}>
              <label>
                Name
                <Input
                  value={row.name}
                  aria-label={`Field ${index + 1} name`}
                  onChange={event =>
                    setRows(current =>
                      current.map((item, i) =>
                        i === index ? { ...item, name: event.target.value } : item
                      )
                    )
                  }
                />
              </label>
              <label>
                Choice
                <ChoiceSelect
                  aria-label={`Field ${index + 1} choice`}
                  value={row.choice}
                  onValueChange={value =>
                    setRows(current =>
                      current.map((item, i) =>
                        i === index
                          ? { ...item, choice: value === 'multiple' ? 'multiple' : 'single' }
                          : item
                      )
                    )
                  }
                  options={[
                    { value: 'single', label: 'Single' },
                    { value: 'multiple', label: 'Multiple' },
                  ]}
                />
              </label>
              <label>
                Required
                <ChoiceSelect
                  aria-label={`Field ${index + 1} required`}
                  value={row.required ? 'yes' : 'no'}
                  onValueChange={value =>
                    setRows(current =>
                      current.map((item, i) =>
                        i === index ? { ...item, required: value === 'yes' } : item
                      )
                    )
                  }
                  options={[
                    { value: 'no', label: 'Optional' },
                    { value: 'yes', label: 'Required' },
                  ]}
                />
              </label>
              <label>
                Options (paste from spreadsheet)
                <Textarea
                  aria-label={`Field ${index + 1} options`}
                  value={(row as { optionsText?: string }).optionsText ?? row.options.join('\n')}
                  onChange={event =>
                    setRows(current =>
                      current.map((item, i) =>
                        i === index
                          ? {
                              ...item,
                              optionsText: event.target.value,
                              options: parsePastedOptions(event.target.value),
                            }
                          : item
                      )
                    )
                  }
                  placeholder={'One option per line, or tab / comma separated'}
                />
              </label>
              <Button
                className="flow-btn"
                type="button"
                variant="ghost"
                aria-label={`Remove field ${row.name || index + 1}`}
                onClick={() => setRows(current => current.filter((_, i) => i !== index))}
              >
                Remove
              </Button>
            </div>
          ))}
        </div>
        <div className="project-fields-toolbar">
          <Button
            className="flow-btn"
            type="button"
            onClick={() => setRows(current => [...current, blankFieldDraft()])}
          >
            + Add field
          </Button>
          <span className="home-filters-gap" />
          <Button className="flow-btn" type="button" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button className="flow-btn" type="button" disabled={busy} onClick={() => void save()}>
            {busy ? 'Saving…' : 'Save fields'}
          </Button>
        </div>
        {error ? <p className="flow-error">{error}</p> : null}
        <p className="project-fields-note">
          Admins get an email when a project is created, with its Client field. Settings ›
          Notifications
        </p>
      </DialogContent>
    </Dialog>
  );
}

/** Filter chips + + Filter for the Projects home (J1). */
export function ProjectFieldsFilterBar({
  definitions,
  filters,
  onChange,
}: {
  definitions: ProjectFieldDefinition[];
  filters: FieldFilter[];
  onChange: (next: FieldFilter[]) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [pickField, setPickField] = useState('');
  const [pickValue, setPickValue] = useState('');

  if (!definitions.length) return null;

  const addFilter = () => {
    if (!pickField || !pickValue) return;
    const next = filters.filter(row => row.field !== pickField);
    onChange([...next, { field: pickField, value: pickValue }]);
    setPickField('');
    setPickValue('');
    setMenuOpen(false);
  };

  const optionsFor = definitions.find(row => row.name === pickField)?.options || [];

  return (
    <div className="project-fields-filter-row" aria-label="Project field filters">
      {filters.map(chip => (
        <span className="project-fields-chip" key={`${chip.field}:${chip.value}`}>
          <span className="project-fields-chip-label">{chip.field}</span>
          <span className="project-fields-chip-value">{chip.value}</span>
          <Button
            type="button"
            className="project-fields-chip-clear"
            aria-label={`Clear ${chip.field} filter`}
            onClick={() => onChange(filters.filter(row => row !== chip))}
          >
            ×
          </Button>
        </span>
      ))}
      <div className="project-fields-filter-wrap">
        <Button
          type="button"
          className="project-fields-add-filter"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(open => !open)}
        >
          + Filter
        </Button>
        {menuOpen ? (
          <div
            className="project-fields-filter-menu"
            role="dialog"
            aria-label="Add field filter"
            style={{ zIndex: 220 }}
          >
            <ChoiceSelect
              aria-label="Filter field"
              value={pickField}
              onValueChange={value => {
                setPickField(value);
                setPickValue('');
              }}
              options={[
                { value: '', label: 'Choose field' },
                ...definitions.map(row => ({ value: row.name, label: row.name })),
              ]}
            />
            <ChoiceSelect
              aria-label="Filter value"
              value={pickValue}
              onValueChange={setPickValue}
              options={[
                { value: '', label: 'Choose value' },
                ...optionsFor.map(opt => ({ value: opt, label: opt })),
              ]}
            />
            <Button
              className="flow-btn"
              type="button"
              disabled={!pickField || !pickValue}
              onClick={addFilter}
            >
              Apply filter
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Value editors for New project / project settings. */
export function ProjectFieldValueEditors({
  definitions,
  values,
  onChange,
}: {
  definitions: ProjectFieldDefinition[];
  values: ProjectFieldValues;
  onChange: (next: ProjectFieldValues) => void;
}) {
  if (!definitions.length) return null;
  return (
    <div className="project-fields-values" aria-label="Project field values">
      {definitions.map(field => {
        const current = values[field.id];
        if (field.choice === 'multiple') {
          const selected = new Set(
            Array.isArray(current) ? current : current ? [String(current)] : []
          );
          return (
            <div key={field.id}>
              <div>
                {field.name}
                {field.required ? ' *' : ''}
              </div>
              <div className="project-fields-multi">
                {field.options.map(option => (
                  <label key={option}>
                    <Checkbox
                      checked={selected.has(option)}
                      onCheckedChange={checked => {
                        const next = new Set(selected);
                        if (checked === true) next.add(option);
                        else next.delete(option);
                        onChange({ ...values, [field.id]: [...next] });
                      }}
                      aria-label={option}
                    />
                    {option}
                  </label>
                ))}
              </div>
            </div>
          );
        }
        return (
          <label key={field.id}>
            {field.name}
            {field.required ? ' *' : ''}
            <ChoiceSelect
              aria-label={field.name}
              value={typeof current === 'string' ? current : ''}
              onValueChange={value => onChange({ ...values, [field.id]: value })}
              options={[
                { value: '', label: field.required ? 'Choose…' : 'Not set' },
                ...field.options.map(opt => ({ value: opt, label: opt })),
              ]}
            />
          </label>
        );
      })}
    </div>
  );
}

export function useProjectFieldDefinitions() {
  const [definitions, setDefinitions] = useState<ProjectFieldDefinition[]>([]);
  const reload = useCallback(async () => {
    const page = await loadProjectFields();
    setDefinitions(page.fields || []);
    return page.fields || [];
  }, []);
  useEffect(() => {
    void reload().catch(() => setDefinitions([]));
  }, [reload]);
  return { definitions, setDefinitions, reload };
}

export function applyProjectFieldFilters<
  T extends { fields?: Record<string, string | string[]>; field_values?: ProjectFieldValues },
>(projects: T[], definitions: ProjectFieldDefinition[], filters: FieldFilter[]): T[] {
  if (!filters.length) return projects;
  return projects.filter(project =>
    filters.every(filter =>
      projectMatchesFieldFilter(project, definitions, filter.field, filter.value)
    )
  );
}

export function clientColumnLabel(
  project: { fields?: Record<string, string | string[]> },
  definitions: ProjectFieldDefinition[]
): string {
  const client = definitions.find(row => row.name.toLowerCase() === 'client');
  if (client) return fieldLabelValue(project.fields, client.name) || '—';
  const first = definitions[0];
  if (!first) return '—';
  return fieldLabelValue(project.fields, first.name) || '—';
}

export function primaryFieldColumnName(definitions: ProjectFieldDefinition[]): string {
  const client = definitions.find(row => row.name.toLowerCase() === 'client');
  return client?.name || definitions[0]?.name || 'Client';
}

function cloneField(
  row: ProjectFieldDefinition
): ProjectFieldDefinition & { optionsText?: string } {
  return {
    ...row,
    options: [...(row.options || [])],
    optionsText: (row.options || []).join('\n'),
  };
}

export function ProjectsFieldsHomeControls({
  onDefinitionsChange,
}: {
  onDefinitionsChange: (fields: ProjectFieldDefinition[]) => void;
}) {
  const [managerOpen, setManagerOpen] = useState(false);
  return (
    <>
      <div className="project-fields-toolbar">
        <Button
          className="flow-btn"
          type="button"
          aria-label="Tags and project fields"
          onClick={() => setManagerOpen(true)}
        >
          ⋯ Tags · Project fields
        </Button>
      </div>
      <ProjectFieldsManagerDialog
        open={managerOpen}
        onOpenChange={setManagerOpen}
        onSaved={onDefinitionsChange}
      />
    </>
  );
}

export function useFilteredProjects<
  T extends {
    fields?: Record<string, string | string[]>;
    field_values?: ProjectFieldValues;
    name?: string;
  },
>(projects: T[], definitions: ProjectFieldDefinition[], filters: FieldFilter[], query: string) {
  return useMemo(() => {
    const byFields = applyProjectFieldFilters(projects, definitions, filters);
    const q = query.trim().toLowerCase();
    if (!q) return byFields;
    return byFields.filter(project =>
      String(project.name || '')
        .toLowerCase()
        .includes(q)
    );
  }, [projects, definitions, filters, query]);
}
