import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { startConfigurableStub, textOf } from '../../../host-design-studio/scripts/e2e/session-experts-fixtures.mjs';

export const wire = 'plugin_pi_design_studio_design_';
export const references = text => Array.from(text.matchAll(
  /\[\[pi-ref:pi\.design\.studio:(ds:[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12})\]\]/g,
), m => m[1]);

// Every action consumes one pending model request. Only a *subsequent* HTTP
// request carrying the corresponding host tool output can complete the call.
// The paused stream lets the test make real UI edits between reads and writes.
function channel(marker) {
  let pending, closed = false, failure;
  const activated = new Set();
  function receive(info) {
    if (closed) return { text: 'Studio report received.' }; // async TaskReport continuation
    if (pending) {
      failure = new Error(`${marker}: unexpected concurrent model request`);
      return { text: failure.message };
    }
    return new Promise(resolve => { pending = { info, resolve }; });
  }
  async function wait(label = 'initial request') {
    const deadline = Date.now() + 35_000;
    while (!pending && !failure && Date.now() < deadline) await delay(30);
    if (failure) throw failure;
    assert(pending, `${marker}: timeout waiting for ${label}`);
    return pending.info;
  }
  function send(decision) {
    assert(pending && !closed, `${marker}: no model request to answer`);
    const { resolve } = pending;
    pending = undefined;
    resolve(decision);
  }
  async function output(call, args, confirm) {
    const previous = await wait(call);
    const priorIds = new Set(previous.messages.flatMap(m => m.tool_calls ?? []).map(tc => tc.id));
    send({ call, args });
    if (confirm) await confirm();
    const { messages } = await wait(`${call} result`);
    const calls = messages.flatMap(m => m.tool_calls ?? []).filter(tc => !priorIds.has(tc.id) && tc.function.name === call);
    assert.equal(calls.length, 1, `${marker}: expected one new ${call} invocation`);
    const [invocation] = calls;
    assert.deepEqual(JSON.parse(invocation.function.arguments), args, `${call}: arguments changed on the wire`);
    const result = messages.find(m => m.role === 'tool' && m.tool_call_id === invocation.id);
    assert(result, `${marker}: no ${call} output for ${invocation.id}`);
    return textOf(result.content);
  }
  async function activate(name) {
    const info = await wait(name);
    // Fixed declarations can still require activation. Delegates instead
    // receive a role-scoped list without ToolSearch.
    if (name.startsWith(wire) && info.toolSet.has('ToolSearch') && !activated.has(name)) {
      const answer = await output('ToolSearch', { query: name });
      assert(answer.includes(name) && /Activated on-demand tools|already active/.test(answer), `${name}: ${answer}`);
      activated.add(name);
    }
    assert((await wait(name)).toolSet.has(name), `${marker}: ${name} absent from provider tools`);
  }
  async function call(name, args, confirm) {
    await activate(name);
    const text = await output(name, args, confirm);
    if (!name.startsWith(wire)) return text;
    let result;
    try { result = JSON.parse(text); } catch { throw new Error(`${name}: ${text.slice(0, 500)}`); }
    if (result?.error || !Number.isSafeInteger(result?.revision)) throw new Error(`${name}: ${text.slice(0, 500)}`);
    return result;
  }
  function end(text = `Finished ${marker}`) {
    closed = true;
    pending?.resolve({ text });
    pending = undefined;
  }
  return { marker, wait, receive, call, end,
    async interruptible(name, args) {
      await activate(name);
      send({ call: name, args }); // user will Stop while the permission card is pending
    },
  };
}

export async function collaborationProvider() {
  const lanes = new Map();
  const stub = await startConfigurableStub(info => {
    // Title generation and automatic summaries are not agent turns. A host
    // may encode a tool image in an extra user message after the actual task.
    if (info.directTools.length) {
      for (const text of [...info.allUserTexts].reverse()) {
        const lane = [...lanes.values()].findLast(l => text.includes(l.marker));
        if (lane) return lane.receive(info);
      }
    }
    return { text: 'Design Studio local fixture' };
  });
  assert.match(stub.url, /^http:\/\/127\.0\.0\.1:\d+$/);
  const modelId = 'stub-model';
  async function configure({ host, sessionId, projectPath }) {
    const { provider } = await host.call('providers.create', {
      name: 'Studio loopback', type: 'openai_compatible', baseUrl: `${stub.url}/v1`,
      apiStyle: 'chat_completions', authKind: 'api_key', secretValue: 'studio-local-only',
      models: [{ id: modelId, contextWindow: 128000, maxTokens: 8192, thinkingLevels: ['off'], supportsImages: true }],
      defaultModelId: modelId,
    });
    assert(provider?.id);
    await host.call('settings.set', { defaultProviderId: provider.id, defaultModelId: modelId,
      defaultMode: 'agent', defaultPermissionMode: 'auto', onboardingCompleted: true, codemodeEnabled: false, language: 'en' });
    await host.call('workspace.set', { path: projectPath });
    const { session } = await host.call('session.configure', { id: sessionId, mode: 'agent', permissionMode: 'auto',
      providerId: provider.id, modelId, thinkingLevel: 'off' });
    assert.equal(session.providerId, provider.id);
    assert.equal(session.modelId, modelId);
  }
  return {
    configure, url: stub.url, requests: stub.requests,
    lane(marker) {
      assert(!lanes.has(marker), `duplicate task ${marker}`);
      const lane = channel(marker);
      lanes.set(marker, lane);
      return lane;
    },
    finishPending() { for (const lane of lanes.values()) lane.end('Fixture closed'); },
    async close() {
      this.finishPending();
      await stub.close();
    },
  };
}
