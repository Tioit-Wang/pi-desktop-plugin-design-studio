// Real Electron E2E for the bundled Design Studio work-panel dock. It uses the
// temp profile bootStudio() creates (so the ordinary panel default is 360px) and
// drives only rendered controls, native window geometry, and real keyboard input.
import { expect } from '@playwright/test';
import { bootStudio } from './boot.mjs';

const DESIGN_TAB_ID = 'plugin:pi.design.studio/studio';
const MAIN_WIDTH = 450;
const PANEL_DEFAULT = 360;
const PANEL_MIN = 244;
const WINDOW_HEIGHT = 740;
const FIRST_WIDTH = 1320;
const SECOND_WIDTH = 1160;

const run = await bootStudio();
try {
  const { app, page, studio } = run;
  const designTab = page.locator(`[data-work-panel-tab-id="${DESIGN_TAB_ID}"]`);
  const newTabButton = page.locator('.work-panel-new-tab');
  const emptyPanel = page.getByTestId('work-panel-empty');
  const resizeHandle = page.locator('.work-panel-resize');
  const composer = page.locator('.composer-input');
  const sidebar = page.locator('.sidebar');
  const reopenSidebar = page.locator('.ct-lead .ct-icon-btn');
  const win = await app.browserWindow(page);

  const measure = () => page.evaluate(() => {
    const visible = element => {
      if (!element) return false;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return rect.width > 0 && rect.height > 0 && style.display !== 'none' &&
        style.visibility !== 'hidden' && rect.right > 0 && rect.left < innerWidth &&
        rect.bottom > 0 && rect.top < innerHeight;
    };
    const width = selector => {
      const element = document.querySelector(selector);
      return element ? Math.round(element.getBoundingClientRect().width) : null;
    };
    const shell = document.querySelector('.app-shell');
    const panel = document.querySelector('[data-testid="work-panel"]');
    const maximize = document.querySelector('.work-panel-maximize');
    const editor = document.querySelector('.composer-input');
    return {
      windowWidth: Math.round(innerWidth),
      shell: width('.app-shell') ?? 0,
      sidebar: width('.sidebar') ?? 0,
      sidebarCollapsed: shell?.classList.contains('sidebar-collapsed') ?? null,
      main: width('.main-pane'),
      panel: width('[data-testid="work-panel"]'),
      panelMaximized: panel?.classList.contains('is-maximized') ?? false,
      shellPanelMaximized: shell?.classList.contains('work-panel-maximized') ?? false,
      maximizePressed: maximize?.getAttribute('aria-pressed') ?? null,
      handle: Boolean(document.querySelector('.work-panel-resize')),
      composerVisible: visible(editor),
      composerEditable: editor?.getAttribute('contenteditable') === 'true' &&
        editor?.getAttribute('aria-readonly') !== 'true',
    };
  });

  const widthsJoin = metrics => metrics.main !== null && metrics.panel !== null &&
    Math.abs(metrics.panel - (metrics.shell - metrics.sidebar - metrics.main)) <= 3;
  const wideProbe = async () => {
    const metrics = await measure();
    return {
      ...metrics,
      wideSplit: metrics.sidebarCollapsed === true && metrics.sidebar === 0 &&
        Math.abs((metrics.main ?? 0) - MAIN_WIDTH) <= 3 && widthsJoin(metrics),
      notPreview: !metrics.panelMaximized && !metrics.shellPanelMaximized &&
        metrics.maximizePressed !== 'true',
      chatEditable: metrics.composerVisible && metrics.composerEditable,
    };
  };
  const expectWide = label => expect.poll(wideProbe, { message: label, timeout: 20_000 })
    .toMatchObject({ wideSplit: true, notPreview: true, chatEditable: true, handle: true });

  const windowState = () => win.evaluate(w => ({
    maximized: w.isMaximized(),
    fullScreen: w.isFullScreen(),
    contentSize: w.getContentSize(),
  }));
  const resizeWindow = async width => {
    await win.evaluate((w, { width, height }) => {
      if (w.isFullScreen()) w.setFullScreen(false);
      if (w.isMaximized()) w.unmaximize();
      w.setContentSize(width, height);
      w.focus();
    }, { width, height: WINDOW_HEIGHT });
    await expect.poll(async () => {
      const state = await windowState();
      const metrics = await measure();
      return {
        maximized: state.maximized,
        fullScreen: state.fullScreen,
        matches: Math.abs(state.contentSize[0] - width) <= 2 &&
          Math.abs(metrics.windowWidth - width) <= 2,
      };
    }, { message: `normal window resized to ${width}px`, timeout: 15_000 })
      .toMatchObject({ maximized: false, fullScreen: false, matches: true });
  };

  try {
    await expect(designTab).toHaveClass(/\bactive\b/);
    await expect(studio.getByTestId('new-project')).toBeVisible();
    await expectWide('bundled Studio dock opens as a wide split');
    expect((await windowState()).fullScreen).toBe(false);

    // The chat column stays a real editable composer at the 450px split floor.
    await expect(composer).toBeVisible();
    await composer.click();
    await page.keyboard.insertText('宽分栏编辑探针');
    await expect(composer).toContainText('宽分栏编辑探针');
    await composer.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await expect(composer).not.toContainText('宽分栏编辑探针');

    // bootStudio() isolates the profile and starts maximized. Restore a normal
    // native window so not-maximized, not-fullscreen and resize-follow are real.
    await resizeWindow(FIRST_WIDTH);
    await expectWide(`wide split at ${FIRST_WIDTH}px`);
    const atFirst = await wideProbe();
    expect(Math.abs(atFirst.windowWidth - FIRST_WIDTH)).toBeLessThanOrEqual(2);

    await resizeWindow(SECOND_WIDTH);
    await expectWide(`wide split follows resize to ${SECOND_WIDTH}px`);
    const atSecond = await wideProbe();
    expect(Math.abs(atSecond.windowWidth - SECOND_WIDTH)).toBeLessThanOrEqual(2);
    expect(atSecond.panel).toBeLessThan(atFirst.panel - 100);
    expect(await windowState()).toMatchObject({ maximized: false, fullScreen: false });

    // Keyboard right on the focused separator narrows the panel and returns the
    // width to chat without moving or maximizing the native window.
    await resizeHandle.focus();
    await expect(resizeHandle).toBeFocused();
    const beforeKey = await measure();
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => {
      const metrics = await measure();
      return {
        shrunk: metrics.panel !== null && beforeKey.panel !== null &&
          metrics.panel < beforeKey.panel,
        sidebarCollapsed: metrics.sidebarCollapsed,
        shell: metrics.shell,
      };
    }, { message: 'ArrowRight shrinks the work panel' })
      .toMatchObject({ shrunk: true, sidebarCollapsed: true, shell: beforeKey.shell });
    const afterKey = await measure();
    const panelDelta = beforeKey.panel - afterKey.panel;
    expect(panelDelta).toBeGreaterThan(0);
    expect(panelDelta).toBeLessThanOrEqual(64);
    expect(afterKey.main).toBeGreaterThan(beforeKey.main);
    expect(Math.abs(panelDelta - (afterKey.main - beforeKey.main))).toBeLessThanOrEqual(2);

    // A new tab leaves the design view: the sidebar returns and the untouched
    // isolated-profile default width is the ordinary 360px.
    await newTabButton.click();
    const newTab = page.locator('[data-work-panel-tab-id^="new:"]');
    await expect(newTab).toHaveClass(/\bactive\b/);
    await expect(emptyPanel).toBeVisible();
    await expect.poll(async () => {
      const metrics = await measure();
      return {
        sidebarRestored: metrics.sidebarCollapsed === false && metrics.sidebar >= 240,
        defaultPanelWidth: metrics.panel !== null &&
          Math.abs(metrics.panel - PANEL_DEFAULT) <= 2,
        split: widthsJoin(metrics),
        chatUsable: (metrics.main ?? 0) >= MAIN_WIDTH - 2,
        notPreview: !metrics.panelMaximized && !metrics.shellPanelMaximized,
      };
    }, { message: 'new tab restores sidebar and 360px panel', timeout: 20_000 }).toMatchObject({
      sidebarRestored: true, defaultPanelWidth: true, split: true,
      chatUsable: true, notPreview: true,
    });

    // Returning to design re-enters the automatic full-width split.
    await designTab.locator('.work-panel-tab-button').click();
    await expect(designTab).toHaveClass(/\bactive\b/);
    await expect(emptyPanel).toHaveCount(0);
    await expect(studio.getByTestId('new-project')).toBeVisible();
    await expectWide('design tab restores the automatic wide split');

    // The collapsed left column still reopens from the real titlebar action while
    // the wide design dock remains open with a usable chat column.
    await expect(reopenSidebar).toBeVisible();
    await reopenSidebar.click();
    await expect(sidebar).toBeVisible();
    await expect.poll(async () => {
      const metrics = await measure();
      return {
        sidebarRestored: metrics.sidebarCollapsed === false && metrics.sidebar >= 240,
        split: widthsJoin(metrics),
        chatUsable: (metrics.main ?? 0) >= MAIN_WIDTH - 2,
        panelUsable: (metrics.panel ?? 0) >= PANEL_MIN,
        notPreview: !metrics.panelMaximized && !metrics.shellPanelMaximized &&
          metrics.maximizePressed !== 'true',
      };
    }, { message: 'left sidebar reopens manually', timeout: 20_000 }).toMatchObject({
      sidebarRestored: true, split: true, chatUsable: true,
      panelUsable: true, notPreview: true,
    });
    expect(await windowState()).toMatchObject({ maximized: false, fullScreen: false });
    console.log(`PASS wide-layout: wide ${atSecond.main}/${atSecond.panel}, key -${panelDelta}, new tab ${PANEL_DEFAULT}, manual sidebar reopen`);
  } finally {
    await win.dispose();
  }
} catch (error) {
  if (run.logs()) console.error(run.logs());
  throw error;
} finally {
  await run.close();
}
