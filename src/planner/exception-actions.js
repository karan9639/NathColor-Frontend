import { useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { plannerHttp } from '../services/http/client';

// The decisions on planning exceptions, wherever they are shown. One runs at a time; the plan is made again once and every page
// that shows the plan is refreshed.
export function useExceptionActions(onResolved) {
  const cache = useQueryClient(), running = useRef(false);
  const act = useMutation({
    mutationFn: async ([path, body]) => (await plannerHttp.post(path, body, { headers: { 'x-jki': '1' }, timeout: 120_000 })).data,
    onSettled: (_data, error, [path]) => {
      running.current = false;
      // Acknowledge, dismiss and restore do not change the plan.
      if (path !== '/nath/exceptions') onResolved?.(error);
      return Promise.all(['planning-overview', 'planning-exceptions', ...(path === '/nath/exceptions' ? [] : ['unified-orders', 'workspace-order', 'dashboard-overview'])]
        .map(key => cache.invalidateQueries({ queryKey: [key] })));
    },
  });
  const run = (path, body) => { if (running.current) return; running.current = true; act.mutate([path, body]); };
  return { act, actions: { review: review => run('/nath/pendency/generate', { review }), mark: body => run('/nath/exceptions', body), changed: () => onResolved?.() } };
}
