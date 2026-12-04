'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClientAppView, type AppOutputState } from '@/components/flow/client-app-view';
import {
  controlDefaults,
  narrowingValues,
  outputsToNarrow,
  type AppValues,
} from '@/lib/client-apps';
import { fetchPublicAppOutputs, type PublicSharePayload } from '@/lib/public-share';

const FAILED = 'These numbers could not be updated. Change the choice to try again.';

type PublishedPayload = Pick<PublicSharePayload, 'app' | 'runs' | 'data_restricted'>;

/**
 * A published client app. The saved outputs show as they are, unless the viewer's login groups
 * limit the respondents or a control narrows an output: then the numbers come from the server,
 * worked out for this viewer, and only for the outputs a change reaches.
 */
export function PublishedApp({
  token,
  payload,
  groupIds,
  password,
}: {
  token: string;
  payload: PublishedPayload;
  groupIds: string[];
  password?: string;
}) {
  const app = payload.app;
  const widgets = useMemo(() => app?.widgets || [], [app?.widgets]);
  const restricted = payload.data_restricted === 'groups' || payload.data_restricted === 'blocked';
  const outputIds = useMemo(
    () => widgets.filter(widget => widget.type === 'output').map(widget => widget.id),
    [widgets]
  );
  const [state, setState] = useState<AppOutputState>({ results: {}, hidden: {}, pending: [] });
  // The newest request for each output. An answer to an older pick never replaces a newer one.
  const tickets = useRef<Record<string, number>>({});
  const counter = useRef(0);

  const work = useCallback(
    (values: AppValues, ids: string[]) => {
      if (!ids.length) return;
      const ticket = ++counter.current;
      for (const id of ids) tickets.current[id] = ticket;
      setState(current => ({ ...current, pending: [...new Set([...current.pending, ...ids])] }));
      const settle = (
        ownIds: string[],
        change: (results: AppOutputState['results'], hidden: AppOutputState['hidden']) => void
      ) =>
        setState(current => {
          const mine = ownIds.filter(id => tickets.current[id] === ticket);
          const results = { ...current.results };
          const hidden = { ...current.hidden };
          change(results, hidden);
          // Keep the answers that are not mine to settle exactly as they were.
          for (const id of ownIds) {
            if (tickets.current[id] === ticket) continue;
            if (id in current.results) results[id] = current.results[id];
            else delete results[id];
            if (id in current.hidden) hidden[id] = current.hidden[id];
            else delete hidden[id];
          }
          return { results, hidden, pending: current.pending.filter(id => !mine.includes(id)) };
        });
      void fetchPublicAppOutputs(token, narrowingValues(values), ids, password)
        .then(body =>
          settle(ids, (results, hidden) => {
            for (const id of ids) {
              delete results[id];
              delete hidden[id];
              if (id in body.runs) results[id] = body.runs[id];
              else if (id in body.hidden) hidden[id] = body.hidden[id];
            }
          })
        )
        .catch(() =>
          settle(ids, (results, hidden) => {
            for (const id of ids) {
              delete results[id];
              hidden[id] = FAILED;
            }
          })
        );
    },
    [token, password]
  );

  // First view: a limited viewer gets every output from the server; otherwise only the outputs
  // whose control starts on a real choice.
  useEffect(() => {
    if (!app) return;
    const defaults = controlDefaults(widgets);
    const first = restricted ? outputIds : outputsToNarrow(widgets, defaults);
    if (first.length) work(defaults, first);
    // Runs once per opened app: later changes come from the controls.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app?.id, restricted]);

  if (!app) return null;
  const pendingAtOpen = restricted
    ? outputIds.filter(id => !(id in state.results) && !(id in state.hidden))
    : [];
  return (
    <ClientAppView
      app={app}
      runs={payload.runs || {}}
      groupIds={groupIds}
      outputs={{
        ...state,
        pending: [...new Set([...state.pending, ...pendingAtOpen])],
      }}
      onNarrow={work}
    />
  );
}
