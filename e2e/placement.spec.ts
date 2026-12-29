import { test, expect } from '@playwright/test'

type Call = { channel: string; args: unknown }

test('DS-02/21 移出和停靠由可信点击直接调用 view.setPlacement 并订阅 placement 事件', async ({ page }) => {
  await page.addInitScript(() => {
    type Call = { channel: string; args: unknown }
    const listeners = new Map<string, Set<(value: unknown) => void>>()
    const calls: Call[] = []
    const state = {
      calls,
      duringClick: undefined as number | undefined,
      emit(event: string, value: unknown) {
        for (const listener of listeners.get(event) ?? []) listener(value)
      },
    }
    ;(window as unknown as { __placement?: typeof state }).__placement = state
    Object.defineProperty(window, 'pluginBridge', {
      configurable: true,
      value: {
        invoke(channel: string, args: unknown) {
          calls.push({ channel, args })
          if (channel === 'app.getAppearance') return Promise.resolve({ base: 'light' })
          if (channel === 'design.events') return Promise.resolve({ cursor: 0, events: [] })
          // A placement request must be dispatched before any host response.
          if (channel === 'view.setPlacement') return new Promise(() => {})
          return Promise.resolve(null)
        },
        on(event: string, listener: (value: unknown) => void) {
          let listenersForEvent = listeners.get(event)
          if (!listenersForEvent) listeners.set(event, listenersForEvent = new Set())
          listenersForEvent.add(listener)
          return () => listenersForEvent.delete(listener)
        },
        send() {},
        consumeLauncherPayload: () => null,
        getDroppedFilePath: () => null,
      },
    })
  })
  await page.goto('/?sample=1')
  await expect(page.getByTestId('board-stage')).toBeVisible()
  const placementCalls = () => page.evaluate(() =>
    (window as unknown as { __placement: { calls: Call[] } }).__placement.calls
      .filter(call => call.channel === 'view.setPlacement').map(call => call.args))
  const emit = (placement: 'detached' | 'docked') => page.evaluate(value =>
    (window as unknown as { __placement: { emit: (event: string, value: unknown) => void } }).__placement
      .emit('view:placement', { placement: value }), placement)
  const duringClick = async () => {
    await page.evaluate(() => {
      const state = (window as unknown as { __placement: { calls: Call[]; duringClick?: number } }).__placement
      state.duringClick = undefined
      window.addEventListener('click', () => {
        state.duringClick = state.calls.filter(call => call.channel === 'view.setPlacement').length
      }, { once: true })
    })
  }
  const callsDuringClick = () => page.evaluate(() =>
    (window as unknown as { __placement: { duringClick?: number } }).__placement.duringClick)

  const detach = page.getByRole('button', { name: '移出为独立窗口', exact: true })
  await expect(detach).toBeVisible()
  await duringClick()
  await detach.click()
  expect(await callsDuringClick()).toBe(1)
  await expect.poll(placementCalls).toEqual([{ placement: 'detached' }])
  await emit('detached')
  const dock = page.getByRole('button', { name: '停靠回工作面板', exact: true })
  await expect(dock).toBeVisible()
  await duringClick()
  await dock.click()
  expect(await callsDuringClick()).toBe(2)
  await expect.poll(placementCalls).toEqual([{ placement: 'detached' }, { placement: 'docked' }])
  await emit('docked')
  await expect(detach).toBeVisible()
})
