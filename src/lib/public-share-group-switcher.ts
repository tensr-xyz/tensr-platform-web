/**
 * Left-rail group switcher on a published dashboard (TEN-152 C2).
 * The first single-select filter control is the groups list; other controls stay chips.
 * Prefer a saved compound Groups control (option_filters / no column) over a lone filter.
 */

import {
  normalizeControls,
  publicControl,
  type PublicViewerControl,
  type ViewerControlType,
} from '@/lib/share-viewer-controls';

const GROUP_TYPES: readonly ViewerControlType[] = ['dropdown', 'listbox', 'buttons', 'tabs'];

/** A control that can power the left-rail group list (one pick, labelled answers). */
export function isGroupSwitcherControl(control: PublicViewerControl): boolean {
  if (!(GROUP_TYPES as readonly string[]).includes(control.type)) return false;
  if (control.type === 'listbox' && control.multi) return false;
  if (control.type === 'weight' || control.type === 'variable') return false;
  if (control.type === 'date' || control.type === 'text') return false;
  return control.options.length > 0;
}

/** Prefer a combined Groups control; otherwise the first single-select filter. */
export function groupSwitcherControl(controls: PublicViewerControl[]): PublicViewerControl | null {
  const combined = controls.find(
    control =>
      isGroupSwitcherControl(control) &&
      (control.label.trim().toLowerCase() === 'groups' || !String(control.column || '').trim())
  );
  if (combined) return combined;
  for (const control of controls) {
    if (isGroupSwitcherControl(control)) return control;
  }
  return null;
}

/** Controls that stay in the filter bar (not duplicated in the left rail). */
export function controlsWithoutGroupSwitcher(
  controls: PublicViewerControl[],
  group: PublicViewerControl | null
): PublicViewerControl[] {
  if (!group) return controls;
  return controls.filter(control => control.id !== group.id);
}

/**
 * What the published left-rail Groups list will show, from the share's saved controls.
 * Share settings lists these labels so the owner can see the same picks readers get.
 */
export function publishedGroupsPreview(rawControls: unknown): {
  label: string;
  options: string[];
  combined: boolean;
} | null {
  const controls = normalizeControls(rawControls).map(publicControl);
  const group = groupSwitcherControl(controls);
  if (!group) return null;
  const options = group.options.map(option => option.label).filter(Boolean);
  if (!options.length) return null;
  const combined =
    group.label.trim().toLowerCase() === 'groups' || !String(group.column || '').trim();
  return {
    label: group.label || 'Groups',
    options,
    combined,
  };
}
