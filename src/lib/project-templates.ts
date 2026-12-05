/** TEN-196 / Paper 10e — start a project from a blank, a copied setup, or a team template. */

export type ProjectStartKind = 'blank' | 'project' | 'template';

export type ProjectStartOption = {
  id?: string;
  kind: ProjectStartKind;
  title: string;
  blurb: string;
  name?: string;
  recipe_count?: number;
  has_report_layout?: boolean;
  updated_at?: string | null;
};

export type ProjectStartOptions = {
  blank: ProjectStartOption;
  projects: ProjectStartOption[];
  templates: ProjectStartOption[];
  then_note: string;
  /** Which projects the copy list holds, and why others are left out. */
  projects_note?: string;
};

export const DEFAULT_THEN_NOTE =
  "Upload the new wave. Tensr matches questions by name and label and shows anything it couldn't match before running.";

export const BLANK_START_OPTION: ProjectStartOption = {
  kind: 'blank',
  title: 'Blank project',
  blurb: 'Upload data and start from scratch',
};

export function flattenStartOptions(
  page: Partial<ProjectStartOptions> | null | undefined
): ProjectStartOption[] {
  const blank = page?.blank || BLANK_START_OPTION;
  const projects = Array.isArray(page?.projects) ? page!.projects! : [];
  const templates = Array.isArray(page?.templates) ? page!.templates! : [];
  return [blank, ...projects, ...templates];
}

/** Split start options so the UI can keep Blank first and collapse copy-setup. */
export function partitionStartOptions(rows: ProjectStartOption[]): {
  blank: ProjectStartOption;
  projects: ProjectStartOption[];
  templates: ProjectStartOption[];
} {
  const blank = rows.find(row => row.kind === 'blank') || BLANK_START_OPTION;
  return {
    blank,
    projects: rows.filter(row => row.kind === 'project'),
    templates: rows.filter(row => row.kind === 'template'),
  };
}

/** The line under the copy list. Falls back to nothing when the server sent none. */
export function copyListNote(note: string | null | undefined): string {
  return (note || '').trim();
}

export function copySetupDisclosureLabel(count: number, open: boolean): string {
  const n = Math.max(0, count);
  const noun = n === 1 ? 'project' : 'projects';
  return `${n} ${noun} · ${open ? '▴' : '▾'}`;
}

export function startSelectionKey(option: ProjectStartOption): string {
  if (option.kind === 'blank') return 'blank';
  return `${option.kind}:${option.id || ''}`;
}

export function parseStartSelection(key: string): {
  source_kind: ProjectStartKind;
  source_id: string | null;
} {
  if (!key || key === 'blank') return { source_kind: 'blank', source_id: null };
  const cut = key.indexOf(':');
  if (cut <= 0) return { source_kind: 'blank', source_id: null };
  const kind = key.slice(0, cut);
  const id = key.slice(cut + 1).trim();
  if (kind === 'project' || kind === 'template') {
    return { source_kind: kind, source_id: id || null };
  }
  return { source_kind: 'blank', source_id: null };
}

export function thenNoteForSelection(key: string, note: string | null | undefined): string | null {
  const { source_kind } = parseStartSelection(key);
  if (source_kind === 'blank') return null;
  return (note || DEFAULT_THEN_NOTE).trim() || DEFAULT_THEN_NOTE;
}

export function defaultTemplateName(projectName: string | null | undefined): string {
  const base = (projectName || '').trim() || 'Project';
  return `${base} template`;
}

/** One thing a template can keep, as the save dialog lists it. */
export type TemplatePart = {
  key: string;
  label: string;
  count: number;
  available: boolean;
  /** Tensr could not read this part just now. It is not the same as empty. */
  unreadable?: boolean;
  /** One plain line saying what the count is counting. */
  detail?: string;
};

export type TemplateContents = {
  project_name?: string;
  parts: TemplatePart[];
};

/** Everything that exists is ticked to begin with. Parts with nothing in them stay off. */
export function defaultKeepKeys(parts: TemplatePart[] | null | undefined): string[] {
  return (parts || []).filter(part => part.available).map(part => part.key);
}

export function toggleKeepKey(current: string[], key: string, on: boolean): string[] {
  const without = current.filter(item => item !== key);
  return on ? [...without, key] : without;
}

/** Right-hand note on each row of the save dialog. Labels only. */
export function partCountLabel(part: TemplatePart): string {
  if (part.unreadable) return 'Could not read';
  if (!part.available) return 'Nothing here yet';
  if (part.count <= 1) return '';
  return `${part.count}`;
}

/** Order the ticked parts the way the dialog lists them. */
export function keptLabels(parts: TemplatePart[] | null | undefined, keep: string[]): string[] {
  const chosen = new Set(keep);
  return (parts || []).filter(part => chosen.has(part.key)).map(part => part.label);
}

export function cleanTemplateName(name: string | null | undefined): string {
  return (name || '').replace(/\s+/g, ' ').trim();
}

/** A new name is worth saving when it has text and differs from the one shown. */
export function canRenameTemplate(current: string | null | undefined, next: string): boolean {
  const clean = cleanTemplateName(next);
  return clean.length > 0 && clean !== cleanTemplateName(current);
}

export function canSaveTemplate(name: string, keep: string[], busy: boolean): boolean {
  return !busy && cleanTemplateName(name).length > 0 && keep.length > 0;
}

/** The confirmation shown in the dialog once the template is saved. */
export function savedTemplateMessage(name: string, kept: string[]): string {
  const what = kept.length ? ` It keeps ${joinList(kept)}.` : '';
  return `Saved “${name}” as a team template.${what} Start a new project from it under New project.`;
}

function joinList(items: string[]): string {
  // Lower-case the first letter of a plain word, never an acronym such as "AI settings".
  const lower = items.map(item =>
    /^[A-Z]{2}/.test(item) ? item : item.charAt(0).toLowerCase() + item.slice(1)
  );
  if (lower.length <= 1) return lower.join('');
  return `${lower.slice(0, -1).join(', ')} and ${lower[lower.length - 1]}`;
}
