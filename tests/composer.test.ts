import assert from 'node:assert/strict';
import test from 'node:test';
import { onLoad } from '../plugin/composer.ts';

type Api = Parameters<typeof onLoad>[0];
type Entry = Parameters<Api['slots']['register']>[0];
const input = { trigger: '@', sessionId: 'session-a', query: '首页' };
const item = { id: 'page:1', label: '首页', description: '项目 / 页面', send: '  design:opaque-token\n' };

function mount(dispatch: Api['dispatch']) {
  const entries: Entry[] = [];
  onLoad({ slots: { register: entry => entries.push(entry) }, dispatch });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].slot, 'composerTrigger');
  assert.equal(entries[0].trigger, '@');
  return entries[0].items;
}

test('only requests design.items and returns native marks with unchanged send text', async () => {
  const calls: unknown[] = [];
  const items = mount(async (...args) => {
    calls.push(args);
    return { items: [null, { ...item, send: undefined }, { ...item, send: ' ' }, item] };
  });
  assert.deepEqual(await items(input), [{ label: item.label, detail: item.description, send: item.send }]);
  assert.deepEqual(calls, [['plugin.call', { method: 'design.items', args: { sessionId: 'session-a', query: '首页' } }]]);
});

test('no guessed session on old hosts, no dispatch for canceled searches', async () => {
  let calls = 0;
  const items = mount(async () => { calls++; return { items: [item] }; });
  assert.deepEqual(await items({ trigger: '@', query: '' }), []);
  assert.deepEqual(await items({ ...input, sessionId: '' }), []);
  const controller = new AbortController();
  const pending = items(input, controller.signal);
  controller.abort();
  assert.deepEqual(await pending, []);
  assert.equal(calls, 0);
});

test('drops late replies, re-queries bare @ and never reuses a previous result', async () => {
  const controller = new AbortController();
  const calls: string[] = [];
  const items = mount(async (_, { args }) => {
    calls.push(args.query);
    if (calls.length === 1) controller.abort();
    return { items: calls.length <= 2 ? [item] : [] };
  });
  assert.deepEqual(await items(input, controller.signal), []);
  assert.equal((await items({ ...input, query: '' })).length, 1);
  assert.deepEqual(await items({ ...input, query: '' }), []);
  assert.deepEqual(calls, ['首页', '', '']);
});

test('failed or malformed responses leave native candidates alone', async () => {
  const items = mount(async () => { throw new Error('unavailable'); });
  assert.deepEqual(await items(input), []);
  assert.deepEqual(await mount(async () => ({ items: {} }))(input), []);
});

test('does not displace another @ provider or swallow unrelated registration errors', () => {
  const load = (code: string) => onLoad({
    slots: { register() { throw Object.assign(new Error(code), { code }); } },
    dispatch: async () => undefined,
  });
  assert.doesNotThrow(() => load('PLUGIN_SLOT_DUPLICATE'));
  assert.throws(() => load('PLUGIN_UNLOADED'), /PLUGIN_UNLOADED/);
});
