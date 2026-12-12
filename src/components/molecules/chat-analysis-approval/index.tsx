'use client';

import { Button } from '@/components/atoms/button';
import { Settings2, Play, X, Check } from 'lucide-react';
import { cn } from '@/utils';
import type { ChatPendingAction } from '@/lib/chat-pending-action';
import { formatPlanVariablesLine } from '@/lib/chat-pending-action';
import { ANALYSIS_LABELS } from '@/lib/analysis-definitions';
import { analysisLabelForPlan } from '@/lib/agent-analysis-progress';
import { Spinner } from '@/components/atoms/spinner';

type Props = {
  action: ChatPendingAction;
  className?: string;
  isStale?: boolean;
  onSkip: () => void;
  onAccept: () => void;
  onManage: () => void;
  disabled?: boolean;
};

function plainCardText(text: string): string {
  return text.replace(/\*\*/g, '').replace(/`/g, '').replace(/\s+/g, ' ').trim();
}

/** The approval sentence, once, even when the payload repeats it. */
export function approvalPlanOnce(rationale: string | undefined): string {
  const text = plainCardText(rationale || '');
  const marker = 'Waiting for approval:';
  const first = text.indexOf(marker);
  if (first < 0) return text;
  const second = text.indexOf(marker, first + marker.length);
  return (second < 0 ? text.slice(first) : text.slice(first, second)).trim();
}

function actionTitle(action: ChatPendingAction): string {
  if (action.kind === 'analysis_plan') {
    return analysisLabelForPlan(action.plan);
  }
  if (action.kind === 'data_action') {
    const t = action.action.actionType.replace(/_/g, ' ');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  if (action.kind === 'prep_playbook') {
    return `Step ${action.stepIndex + 1}/${action.totalSteps}: ${action.title}`;
  }
  if (action.kind === 'agent_tool_approval') {
    return action.name.replace(/_/g, ' ');
  }
  if (action.kind === 'proposed_action') {
    return action.title;
  }
  return action.menuName;
}

function actionSubtitle(action: ChatPendingAction): string | null {
  if (action.kind === 'analysis_plan') {
    const line = formatPlanVariablesLine(action.plan);
    return line || null;
  }
  if (action.kind === 'data_action') {
    return action.action.rationale?.slice(0, 120) || 'Apply to spreadsheet';
  }
  if (action.kind === 'prep_playbook') {
    return action.proposedAction ? 'Apply to continue cleaning' : null;
  }
  if (action.kind === 'agent_tool_approval') {
    // The plan line below is the one copy of the rationale.
    return null;
  }
  if (action.kind === 'proposed_action') {
    return action.summaryText?.slice(0, 120) || 'Confirm before applying';
  }
  return ANALYSIS_LABELS[action.op] ?? null;
}

function actionCoverageLines(action: ChatPendingAction): string[] {
  const lines: string[] = [];
  const push = (line?: string) => {
    const t = line?.trim();
    if (t && !lines.includes(t)) lines.push(t);
  };
  if (action.kind === 'agent_tool_approval') {
    push(action.coverageLine);
    for (const step of action.pipelineSteps ?? []) {
      push(step.coverage_line);
    }
  }
  if (action.kind === 'proposed_action') {
    push(action.coverageLine);
  }
  return lines;
}

function acceptLabel(status: ChatPendingAction['status'], kind: ChatPendingAction['kind']): string {
  if (status === 'planning') return 'Planning…';
  if (status === 'running') return 'Running…';
  if (status === 'failed') return 'Retry';
  if (kind === 'agent_tool_approval') return 'Approve';
  if (kind === 'proposed_action') return 'Apply';
  return 'Accept';
}

export function ChatAnalysisApproval({
  action,
  className,
  isStale = false,
  onSkip,
  onAccept,
  onManage,
  disabled = false,
}: Props) {
  if (action.status === 'skipped') {
    return null;
  }

  const title =
    action.kind === 'agent_tool_approval'
      ? approvalPlanOnce(action.rationale) || plainCardText(actionTitle(action))
      : plainCardText(actionTitle(action));

  if (action.status === 'expired' || isStale) {
    return (
      <div
        className={cn(
          'rounded-lg border border-border/80 bg-muted/20 px-3 py-2 opacity-70',
          className
        )}
      >
        <p className="text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground/80">{title}</span> — suggestion expired. Use
          the latest message below or ask again.
        </p>
      </div>
    );
  }

  if (action.status === 'running') {
    return (
      <div
        className={cn(
          'flex items-center gap-2 rounded-lg border border-border/80 bg-muted/30 px-3 py-2',
          className
        )}
      >
        <Spinner className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <p className="text-[11px] text-muted-foreground">
          Running <span className="font-medium text-foreground/80">{title}</span>…
        </p>
      </div>
    );
  }

  if (action.status === 'accepted') {
    return (
      <div
        className={cn(
          'flex items-center gap-2 rounded-lg border border-border/60 bg-muted/20 px-3 py-1.5',
          className
        )}
      >
        <Check className="size-3 shrink-0 text-muted-foreground" aria-hidden />
        <p className="text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground/70">{title}</span> — complete
        </p>
      </div>
    );
  }

  const isPlanning = action.status === 'planning';
  const isBusy = isPlanning;
  const isFailed = action.status === 'failed';
  const subtitle = actionSubtitle(action);
  const headerSubtitle = subtitle ? plainCardText(subtitle) : null;
  const buttonsLocked = disabled || isBusy;

  return (
    <div
      className={cn(
        'overflow-hidden rounded-lg border border-border bg-muted/40',
        isBusy && 'opacity-90',
        isFailed && 'border-destructive/40',
        className
      )}
    >
      <div className="border-b border-border/80 px-3 py-2">
        <p className="text-[11px] font-medium text-foreground">
          {action.kind === 'data_action'
            ? 'Apply to spreadsheet'
            : action.kind === 'prep_playbook'
              ? 'Data prep playbook'
              : action.kind === 'agent_tool_approval'
                ? isFailed
                  ? 'Run failed'
                  : 'Awaiting approval'
                : action.kind === 'proposed_action'
                  ? 'Confirm change'
                  : 'Run analysis'}
        </p>
        <p className="mt-0.5 text-[12px] text-foreground">
          <span className="font-medium">{title}</span>
          {headerSubtitle ? (
            <span className="text-muted-foreground"> · {headerSubtitle}</span>
          ) : null}
        </p>
        {action.kind === 'analysis_plan' && action.plan.rationale ? (
          <p className="mt-1.5 line-clamp-4 text-[11px] leading-snug text-muted-foreground">
            {plainCardText(action.plan.rationale)}
          </p>
        ) : null}
        {action.kind === 'agent_tool_approval' &&
        action.rationale &&
        approvalPlanOnce(action.rationale) !== title ? (
          <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
            <span className="font-medium text-foreground">Plan: </span>
            {approvalPlanOnce(action.rationale)}
          </p>
        ) : null}
        {action.kind === 'agent_tool_approval' && action.whyThisTest ? (
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
            <span className="font-medium text-foreground">Why this test: </span>
            {plainCardText(action.whyThisTest)}
          </p>
        ) : null}
        {actionCoverageLines(action).map(line => (
          <p key={line} className="mt-1 text-[11px] leading-snug text-muted-foreground">
            <span className="font-medium text-foreground">Coverage: </span>
            {line}
          </p>
        ))}
        {isFailed && action.errorMessage ? (
          <p className="mt-2 text-[11px] leading-snug text-destructive">{action.errorMessage}</p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 px-2 py-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 gap-1 px-2 text-[11px] text-muted-foreground"
          onClick={onSkip}
          disabled={buttonsLocked}
        >
          <X className="size-3" aria-hidden />
          {action.kind === 'prep_playbook'
            ? 'Skip step'
            : action.kind === 'agent_tool_approval'
              ? 'Reject'
              : 'Skip'}
        </Button>
        {action.kind !== 'data_action' &&
        action.kind !== 'agent_tool_approval' &&
        action.kind !== 'proposed_action' ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 px-2 text-[11px]"
            onClick={onManage}
            disabled={buttonsLocked}
          >
            {action.kind === 'prep_playbook' ? (
              <X className="size-3" aria-hidden />
            ) : (
              <Settings2 className="size-3" aria-hidden />
            )}
            {action.kind === 'prep_playbook' ? 'Cancel playbook' : 'Manage'}
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          className="ml-auto h-7 gap-1 px-2.5 text-[11px]"
          onClick={onAccept}
          disabled={buttonsLocked}
        >
          {isBusy ? (
            <Spinner className="size-3" aria-hidden />
          ) : (
            <Play className="size-3" aria-hidden />
          )}
          {(action.kind === 'data_action' || action.kind === 'prep_playbook') &&
          action.status === 'pending'
            ? 'Apply'
            : acceptLabel(action.status, action.kind)}
        </Button>
      </div>
    </div>
  );
}
