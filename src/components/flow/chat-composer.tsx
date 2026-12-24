'use client';

import { useRef, useState } from 'react';
import {
  CHAT_ATTACHMENT_ACCEPT,
  CHAT_ATTACHMENT_HELP,
  CHAT_CONTEXT_MAX_FILES,
  chatContextLimitBytes,
  isAcceptedChatAttachment,
  isChatContextAttachment,
} from '@/lib/accepted-upload-types';
import type { AgentLoopAttachment } from '@/lib/run-agent-loop';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/atoms/popover';
import { Segmented } from '@/components/ui/segmented';
import { Textarea } from '@/components/ui/textarea';
import { ComposerModelMenu } from '@/components/flow/composer-model-menu';
import { ComposerRecipeMenu } from '@/components/flow/composer-recipe-menu';
import type { ModelChoices } from '@/lib/model-choice';
import type { ComposerRecipe } from '@/lib/recipe-instructions';

/** Flat cap for survey/data chat attachments (context types use per-type C48 limits). */
export const CHAT_ATTACHMENT_LIMIT = 8 * 1024 * 1024;

export function attachmentChipLabel(file: AgentLoopAttachment): string {
  if (file.role === 'context' || isChatContextAttachment(file.filename)) {
    return `${file.filename} · context only`;
  }
  return file.filename;
}

function fileBytes(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') return file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}

/** The classic composer inserts a column after `/`. This shell uses `@`. */
export function insertColumnMention(text: string, column: string): string {
  const base = text.endsWith('@') ? text.slice(0, -1) : text;
  const needsSpace = Boolean(base) && !/\s$/.test(base);
  return `${base}${needsSpace ? ' ' : ''}${column}`;
}

export async function readChatAttachments(
  list: FileList | File[] | null
): Promise<{ accepted: AgentLoopAttachment[]; rejected: string[] }> {
  const accepted: AgentLoopAttachment[] = [];
  const rejected: string[] = [];
  if (!list?.length) return { accepted, rejected };
  let contextCount = 0;
  for (const file of Array.from(list)) {
    if (!isAcceptedChatAttachment(file.name)) {
      rejected.push(`${file.name} must be ${CHAT_ATTACHMENT_HELP.replace(/\.$/, '')}`);
      continue;
    }
    const context = isChatContextAttachment(file.name);
    const contextLimit = context ? chatContextLimitBytes(file.name) : null;
    if (context && contextLimit != null && file.size > contextLimit) {
      const mb = contextLimit / (1024 * 1024);
      rejected.push(`${file.name} is larger than ${mb} MB`);
      continue;
    }
    if (!context && file.size > CHAT_ATTACHMENT_LIMIT) {
      rejected.push(`${file.name} is larger than 8 MB`);
      continue;
    }
    if (context) {
      contextCount += 1;
      if (contextCount > CHAT_CONTEXT_MAX_FILES) {
        rejected.push(
          `${file.name} was not attached (at most ${CHAT_CONTEXT_MAX_FILES} context files)`
        );
        continue;
      }
    }
    const bytes = new Uint8Array(await fileBytes(file));
    let binary = '';
    const chunk = 0x8000;
    for (let offset = 0; offset < bytes.length; offset += chunk) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
    }
    const row: AgentLoopAttachment = {
      filename: file.name,
      content_base64: btoa(binary),
    };
    if (context) row.role = 'context';
    accepted.push(row);
  }
  return { accepted, rejected };
}

export function FlowComposer({
  value,
  onChange,
  onSend,
  placeholder,
  mode,
  onMode,
  busy,
  columns,
  attachments,
  onAttach,
  onRemoveAttachment,
  attachError,
  layout,
  showModes = true,
  sentWith,
  dismissibleSentWith,
  modelChoice,
  recipePicker,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: (text?: string) => void;
  placeholder: string;
  mode: 'ask' | 'plan' | 'agent';
  onMode: (value: 'ask' | 'plan' | 'agent') => void;
  busy?: boolean;
  columns: string[] | null;
  attachments: AgentLoopAttachment[];
  onAttach: (list: FileList | null) => void;
  onRemoveAttachment: (filename: string) => void;
  attachError?: string | null;
  layout: 'hero' | 'thread';
  showModes?: boolean;
  /** Names of what goes to the assistant with this message (Paper TEN-174 pill). */
  sentWith?: string[];
  /**
   * Context the user can drop before send (open output / selection).
   * Same × chip pattern as attachments on Paper TEN-174 · Composer.
   */
  dismissibleSentWith?: Array<{ label: string; onRemove: () => void }>;
  modelChoice?: {
    choices: ModelChoices;
    model: string | null;
    effort: string | null;
    onChange: (pick: { model: string | null; effort: string | null }) => void;
  } | null;
  /** Paper TEN-139: pick a recipe for the next message. Hidden when the team has none. */
  recipePicker?: {
    recipes: ComposerRecipe[];
    selectedId: string | null;
    onChange: (recipeId: string | null) => void;
  } | null;
}) {
  const [open, setOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const send = () => {
    if (busy || !value.trim()) return;
    const text = value;
    onChange('');
    onSend(text);
  };
  const pick = (column: string) => {
    onChange(insertColumnMention(value, column));
    setOpen(false);
  };
  const modeHint =
    mode === 'ask'
      ? 'Read-only answers. No edits or analyses run.'
      : mode === 'plan'
        ? 'Propose a pipeline. Approve before anything runs.'
        : 'Runs when the ask is clear. Asks when it is not.';
  const modes = (
    <Segmented
      className="mode-switch"
      aria-label="Chat mode"
      value={mode}
      onValueChange={onMode}
      options={[
        { value: 'ask', label: 'Ask' },
        { value: 'plan', label: 'Plan' },
        {
          value: 'agent',
          label: (
            <>
              <i className="mode-dot" aria-hidden="true" />
              Agent
            </>
          ),
        },
      ]}
    />
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div
          className={
            layout === 'hero'
              ? 'composer-shell flow-composer chat-composer'
              : 'composer-shell flow-composer'
          }
        >
          {sentWith?.length || dismissibleSentWith?.length || attachments.length ? (
            <div className="chat-files">
              {sentWith?.length || dismissibleSentWith?.length ? (
                <span className="chat-sent-label">Sent with this message</span>
              ) : null}
              {(sentWith || []).map(name => (
                <span key={name} className="chat-file chat-sent-pill">
                  {name}
                </span>
              ))}
              {(dismissibleSentWith || []).map(item => (
                <Button
                  key={item.label}
                  className="chat-file chat-sent-pill"
                  type="button"
                  aria-label={`Remove ${item.label}`}
                  onClick={item.onRemove}
                >
                  {item.label} ×
                </Button>
              ))}
              {attachments.map(file => (
                <Button
                  key={file.filename}
                  className="chat-file"
                  type="button"
                  onClick={() => onRemoveAttachment(file.filename)}
                >
                  {attachmentChipLabel(file)} ×
                </Button>
              ))}
            </div>
          ) : null}
          {attachError ? <p className="flow-error">{attachError}</p> : null}
          {layout === 'thread' ? (
            <Button
              className="chat-tool chat-tool-lead"
              type="button"
              aria-label="Attach a file"
              onClick={() => fileRef.current?.click()}
            >
              +
            </Button>
          ) : null}
          <Textarea
            className="flow-text border-0 shadow-none focus-visible:ring-0"
            value={value}
            onChange={event => {
              const next = event.target.value;
              onChange(next);
              if (next.endsWith('@')) setOpen(true);
            }}
            placeholder={placeholder}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !open) {
                event.preventDefault();
                send();
              }
            }}
          />
          <div className="chat-composer-row">
            {layout === 'hero' ? (
              <Button
                className="chat-tool"
                type="button"
                aria-label="Attach a file"
                onClick={() => fileRef.current?.click()}
              >
                +
              </Button>
            ) : null}
            <Input
              ref={fileRef}
              className="hidden"
              type="file"
              accept={`${CHAT_ATTACHMENT_ACCEPT},text/csv`}
              multiple
              aria-label="Choose files to attach"
              onChange={event => {
                onAttach(event.target.files);
                event.target.value = '';
              }}
            />
            <Button
              className={layout === 'hero' ? 'chat-tool' : 'chat-tool hidden'}
              type="button"
              aria-label="Insert a column"
              onClick={() => {
                if (!value.endsWith('@')) onChange(`${value}@`);
                setOpen(true);
              }}
            >
              @
            </Button>
            {layout === 'hero' ? (
              <span className="chat-composer-hint">Attach a file or mention a column with @</span>
            ) : null}
            {recipePicker && recipePicker.recipes.length > 0 ? (
              <ComposerRecipeMenu {...recipePicker} />
            ) : null}
            {modelChoice ? <ComposerModelMenu {...modelChoice} /> : null}
            {showModes ? modes : null}
            <Button
              className="chat-send"
              type="button"
              aria-label="Send"
              disabled={busy || !value.trim()}
              onClick={send}
            >
              ↑
            </Button>
          </div>
          {showModes ? (
            <p className="chat-mode-hint" data-testid="chat-mode-hint">
              {modeHint}
            </p>
          ) : null}
        </div>
      </PopoverAnchor>
      <PopoverContent align="start" side="top" className="w-64 p-0">
        <Command>
          <CommandInput placeholder="Search columns…" />
          <CommandList>
            <CommandEmpty>
              {columns === null
                ? 'Fetching columns'
                : columns.length
                  ? 'No matching columns'
                  : 'Open a file to pick columns'}
            </CommandEmpty>
            <CommandGroup heading="Columns">
              {(columns || []).map(name => (
                <CommandItem key={name} value={name} onSelect={() => pick(name)}>
                  {name}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
