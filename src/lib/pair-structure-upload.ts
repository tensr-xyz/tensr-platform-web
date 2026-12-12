/**
 * When the file picker returns several files at once, pair a structure file
 * (.sss / .mdd) with its answers (.asc / .dat / .csv / .ddf / .dzf) by stem and
 * zip them so Add data / Import hits the existing zip pairing path.
 */

import JSZip from 'jszip';
import { ANSWERS_FILE_EXTENSIONS, isAnswersFileName } from '@/lib/attach-answers';
import { isAcceptedUploadExtension, isSetupFileName } from '@/lib/accepted-upload-types';

const STRUCTURE_EXTENSIONS = new Set(['sss', 'mdd']);
const CASE_EXTENSIONS = new Set([...ANSWERS_FILE_EXTENSIONS, 'ddf', 'dzf']);

export function fileStem(name: string): string {
  const base = String(name || '').trim();
  const leaf = base.includes('/') ? base.slice(base.lastIndexOf('/') + 1) : base;
  const dot = leaf.lastIndexOf('.');
  return (dot > 0 ? leaf.slice(0, dot) : leaf).toLowerCase();
}

function extensionOf(name: string): string {
  const leaf =
    String(name || '')
      .trim()
      .split(/[/\\]/)
      .pop() || '';
  const dot = leaf.lastIndexOf('.');
  return dot >= 0 ? leaf.slice(dot + 1).toLowerCase() : '';
}

export function isStructureFileName(name: string): boolean {
  return STRUCTURE_EXTENSIONS.has(extensionOf(name));
}

export function isCaseDataFileName(name: string): boolean {
  const ext = extensionOf(name);
  return CASE_EXTENSIONS.has(ext) || isAnswersFileName(name);
}

/** Accept list for multi-file picks: data + setup + answers sidecars (.asc). */
export const STRUCTURE_PAIR_ACCEPT = [
  '.sss',
  '.asc',
  '.mdd',
  '.ddf',
  '.dzf',
  '.job',
  '.axis',
  '.qax',
  '.sps',
  '.sp',
  '.spss',
].join(',');

export type PairStructureResult =
  | { kind: 'single'; file: File }
  | { kind: 'paired'; file: File; structureName: string; answersName: string }
  | { kind: 'many'; files: File[] }
  | { kind: 'empty' };

/**
 * Pick the best structure+answers pair by stem. Prefer .sss+.asc, then .mdd+case.
 * Unpaired leftovers are returned as `many` so the caller can upload them one by one.
 */
export function matchStructureAnswers(files: File[]): {
  structure: File;
  answers: File;
} | null {
  const list = Array.from(files || []).filter(Boolean);
  const structures = list.filter(file => isStructureFileName(file.name));
  const answers = list.filter(file => isCaseDataFileName(file.name));
  if (!structures.length || !answers.length) return null;

  for (const structure of structures) {
    const stem = fileStem(structure.name);
    const exact = answers.find(file => fileStem(file.name) === stem);
    if (exact) return { structure, answers: exact };
  }
  // One structure + one answers file of any stem still pairs (zip path does the same).
  if (structures.length === 1 && answers.length === 1) {
    return { structure: structures[0], answers: answers[0] };
  }
  return null;
}

async function fileBytes(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') return file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error || new Error('Could not read that file.'));
    reader.readAsArrayBuffer(file);
  });
}

async function zipPair(structure: File, answers: File): Promise<File> {
  const zip = new JSZip();
  zip.file(structure.name.split(/[/\\]/).pop() || structure.name, await fileBytes(structure));
  zip.file(answers.name.split(/[/\\]/).pop() || answers.name, await fileBytes(answers));
  const blob = await zip.generateAsync({ type: 'blob' });
  const stem = fileStem(structure.name) || 'structure';
  return new File([blob], `${stem}.zip`, { type: 'application/zip' });
}

/**
 * Resolve a multi-file picker result into one uploadable File when possible.
 * Lone answers files without a structure are left for the caller to refuse.
 */
export async function resolveUploadSelection(
  files: FileList | File[] | null
): Promise<PairStructureResult> {
  const list = Array.from(files || []).filter(Boolean);
  if (!list.length) return { kind: 'empty' };
  if (list.length === 1) return { kind: 'single', file: list[0] };

  const matched = matchStructureAnswers(list);
  if (matched) {
    const paired = await zipPair(matched.structure, matched.answers);
    const used = new Set([matched.structure, matched.answers]);
    const rest = list.filter(file => !used.has(file));
    if (!rest.length) {
      return {
        kind: 'paired',
        file: paired,
        structureName: matched.structure.name,
        answersName: matched.answers.name,
      };
    }
    return { kind: 'many', files: [paired, ...rest] };
  }
  return { kind: 'many', files: list };
}

/** Whether a lone file from a multi-pick can go through the normal upload path. */
export function canUploadAlone(file: File): boolean {
  return isAcceptedUploadExtension(file.name) || isSetupFileName(file.name);
}
