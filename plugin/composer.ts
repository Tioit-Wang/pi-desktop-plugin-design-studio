// Narrow browser-only subset of PiRendererApi. Older hosts omit sessionId.
type Query = { trigger: string; query: string; sessionId?: string };
type Row = { label: string; detail: string; send: string };
type Renderer = {
  slots: { register(entry: {
    slot: 'composerTrigger'; trigger: '@';
    items(input: Query, signal?: AbortSignal): Promise<Row[]>;
  }): unknown };
  dispatch(action: 'plugin.call', payload: {
    method: 'design.items'; args: { sessionId: string; query: string };
  }): Promise<unknown>;
};

function rows(answer: unknown): Row[] {
  if (!answer || typeof answer !== 'object' || !('items' in answer) || !Array.isArray(answer.items)) return [];
  const result: Row[] = [];
  for (const item of answer.items) {
    if (!item || typeof item !== 'object') continue;
    const { id, label, description, send } = item;
    // Never allow the SDK's missing-send fallback to substitute a plain label.
    if (typeof id !== 'string' || !id.trim() || typeof label !== 'string' || !label.trim() ||
        typeof description !== 'string' || typeof send !== 'string' || !send.trim()) continue;
    result.push({ label, detail: description, send });
  }
  return result;
}

export function onLoad(pi: Renderer): void {
  try {
    pi.slots.register({
      slot: 'composerTrigger', trigger: '@',
      async items({ trigger, sessionId, query }, signal) {
        if (trigger !== '@' || typeof sessionId !== 'string' || !sessionId.trim() || signal?.aborted) return [];
        // The host aborts superseded queries. Avoid issuing tokens for every keystroke.
        await new Promise<void>(resolve => setTimeout(resolve, 110));
        if (signal?.aborted) return [];
        try {
          const answer = await pi.dispatch('plugin.call', { method: 'design.items', args: { sessionId, query } });
          return signal?.aborted ? [] : rows(answer);
        } catch {
          return [];
        }
      },
    });
  } catch (error) {
    // Only one plugin may own @. Leave a previously registered provider intact.
    if (!(error && typeof error === 'object' && 'code' in error && error.code === 'PLUGIN_SLOT_DUPLICATE')) throw error;
  }
}
