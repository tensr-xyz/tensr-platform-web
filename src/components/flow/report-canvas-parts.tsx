'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  LAYOUT_ACTIONS,
  actionEnabled,
  searchActions,
  type ActionContext,
  type LayoutActionId,
} from '@/lib/report-canvas';
import type { ReportFrame, ReportObject } from '@/lib/report-document';

/** Simple shapes and web images on a slide. Drawn with the report accent colour. */
export function ShapeObjectPreview({ obj }: { obj: ReportObject }) {
  const stroke = 'var(--color-accent)';
  const common = {
    fill: 'none',
    stroke,
    strokeWidth: 2,
    vectorEffect: 'non-scaling-stroke' as const,
  };
  const label = String(obj.text || '').trim();
  const type = obj.shapeType || 'rectangle';
  return (
    <span className="report-editor-shape" data-shape={type}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {type === 'ellipse' ? (
          <ellipse cx="50" cy="50" rx="49" ry="49" {...common} />
        ) : type === 'line' ? (
          <line x1="1" y1="50" x2="99" y2="50" {...common} />
        ) : type === 'arrow' ? (
          <>
            <line x1="1" y1="50" x2="97" y2="50" {...common} />
            <polyline points="88,30 99,50 88,70" {...common} />
          </>
        ) : type === 'callout' ? (
          <polygon points="1,1 99,1 99,72 36,72 18,99 22,72 1,72" {...common} />
        ) : (
          <rect x="1" y="1" width="98" height="98" rx="3" {...common} />
        )}
      </svg>
      {label ? <span className="report-editor-shape-text">{label}</span> : null}
    </span>
  );
}

export function ImageObjectPreview({ obj }: { obj: ReportObject }) {
  const src = String(obj.imageUrl || '').trim();
  if (!src) return <span className="report-editor-object-label">Image</span>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="report-editor-image" src={src} alt="" draggable={false} />
  );
}

const GROUP_ORDER = ['Edit', 'Arrange', 'Insert', 'View', 'Page'] as const;

/** Right-click menu with a search box over every layout action. */
export function ReportActionMenu({
  x,
  y,
  context,
  snapOn,
  onRun,
  onClose,
}: {
  x: number;
  y: number;
  context: ActionContext;
  snapOn: boolean;
  onRun: (id: LayoutActionId) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const matches = useMemo(() => searchActions(query), [query]);
  const firstEnabled = matches.find(action => actionEnabled(action, context));

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const left = Math.max(
    8,
    Math.min(x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 268)
  );
  const top = Math.max(
    8,
    Math.min(y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 420)
  );

  const renderItem = (id: LayoutActionId) => {
    const action = LAYOUT_ACTIONS.find(item => item.id === id);
    if (!action) return null;
    const enabled = actionEnabled(action, context);
    return (
      <Button
        key={action.id}
        type="button"
        role="menuitem"
        className="report-page-menu-item report-action-menu-item"
        disabled={!enabled}
        onClick={() => {
          onRun(action.id);
          onClose();
        }}
      >
        <span>
          {action.id === 'toggle_snap' ? `Snap to grid: ${snapOn ? 'on' : 'off'}` : action.label}
        </span>
        {action.shortcut ? (
          <span className="report-action-menu-shortcut">{action.shortcut}</span>
        ) : null}
      </Button>
    );
  };

  return (
    <div
      className="report-page-menu report-action-menu"
      style={{ left, top }}
      role="menu"
      aria-label="Actions"
      onClick={event => event.stopPropagation()}
      onContextMenu={event => event.preventDefault()}
    >
      <Input
        ref={inputRef}
        value={query}
        aria-label="Search actions"
        placeholder="Search actions"
        onChange={event => setQuery(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Escape') {
            event.preventDefault();
            onClose();
          }
          if (event.key === 'Enter' && firstEnabled) {
            event.preventDefault();
            onRun(firstEnabled.id);
            onClose();
          }
        }}
      />
      <div className="report-action-menu-list">
        {matches.length === 0 ? (
          <p className="report-action-menu-empty flow-muted">No action matches “{query.trim()}”.</p>
        ) : query.trim() ? (
          matches.map(action => renderItem(action.id))
        ) : (
          GROUP_ORDER.map(group => (
            <div key={group} role="group" aria-label={group} className="report-action-menu-group">
              <p className="report-action-menu-heading">{group}</p>
              {matches
                .filter(action => action.group === group)
                .map(action => renderItem(action.id))}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function pct(value: number): string {
  return String(Math.round(value * 1000) / 10);
}

/** Inspector block for the selection: exact position and size, order, align, distribute. */
export function ArrangePanel({
  objects,
  clipboardCount,
  onAction,
  onFrame,
}: {
  objects: ReportObject[];
  clipboardCount: number;
  onAction: (id: LayoutActionId) => void;
  onFrame: (frame: ReportFrame) => void;
}) {
  const context: ActionContext = { selectionCount: objects.length, clipboardCount };
  const single = objects.length === 1 ? objects[0]! : null;
  const button = (id: LayoutActionId, label: string) => {
    const action = LAYOUT_ACTIONS.find(item => item.id === id);
    return (
      <Button
        key={id}
        type="button"
        className="report-editor-pill"
        disabled={action ? !actionEnabled(action, context) : true}
        onClick={() => onAction(id)}
      >
        {label}
      </Button>
    );
  };
  const field = (key: keyof ReportFrame, label: string) => (
    <label className="report-editor-field" key={key}>
      <span>{label}</span>
      <Input
        type="number"
        min={0}
        max={100}
        step={1}
        aria-label={`${label} (% of page)`}
        value={single ? pct(single.frame[key]) : ''}
        onChange={event => {
          if (!single) return;
          const value = Number(event.target.value);
          if (!Number.isFinite(value)) return;
          onFrame({ ...single.frame, [key]: Math.min(100, Math.max(0, value)) / 100 });
        }}
      />
    </label>
  );
  return (
    <>
      <div className="report-editor-divider" />
      <h3>{single ? 'Arrange' : `${objects.length} objects selected`}</h3>
      {single ? (
        <div className="report-editor-frame-grid">
          {field('x', 'Left')}
          {field('y', 'Top')}
          {field('w', 'Width')}
          {field('h', 'Height')}
        </div>
      ) : (
        <p className="flow-muted">Drag to move them together, or line them up below.</p>
      )}
      <div className="report-editor-row" role="group" aria-label="Order">
        {button('bring_forward', 'Forward')}
        {button('send_backward', 'Backward')}
        {button('bring_to_front', 'To front')}
        {button('send_to_back', 'To back')}
      </div>
      <div className="report-editor-row" role="group" aria-label="Align">
        {button('align_left', 'Align left')}
        {button('align_center', 'Align centre')}
        {button('align_right', 'Align right')}
        {button('align_top', 'Align top')}
        {button('align_middle', 'Align middle')}
        {button('align_bottom', 'Align bottom')}
      </div>
      <div className="report-editor-row" role="group" aria-label="Distribute">
        {button('distribute_horizontal', 'Space across')}
        {button('distribute_vertical', 'Space down')}
      </div>
      <div className="report-editor-row" role="group" aria-label="Object actions">
        {button('copy', 'Copy')}
        {button('duplicate', 'Duplicate')}
        {button('hide', 'Hide object')}
        {button('delete', 'Delete')}
      </div>
    </>
  );
}
