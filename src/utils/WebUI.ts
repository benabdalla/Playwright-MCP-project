import { Page, Locator, expect } from '@playwright/test';
import config from '../config/config';
import logger from './logger';

// ─── Constants ────────────────────────────────────────────────────────────────
const DEFAULT_TIMEOUT = config.actionTimeout ?? 30000;
const RETRY_ATTEMPTS = 3;
const RETRY_DELAY_MS = 500;
const STABLE_INTERVAL_MS = 300; // time element must remain still

// ─── Types ────────────────────────────────────────────────────────────────────
type WaitState = 'visible' | 'attached' | 'hidden' | 'detached';

interface SmartActionOptions {
  timeout?: number;
  retries?: number;
  scrollIntoView?: boolean;
}

// ─── WebUI Class ─────────────────────────────────────────────────────────────
export class WebUI {
  constructor(private page: Page) {}

  async waitForVisible(
    selector: string,
    options: SmartActionOptions = {}
  ): Promise<void> {
    const timeout = options.timeout ?? DEFAULT_TIMEOUT;
    logger.info(`[waitForVisible] Waiting for visible: ${selector}`);
    await this.waitForState(selector, 'visible', timeout);
    logger.info(`  ✔ Element visible: ${selector}`);
  }

  async click(
    selector: string,
    options: SmartActionOptions = {}
  ): Promise<void> {
    await this.smartClick(selector, options);
  }

  async type(
    selector: string,
    text: string,
    options: SmartActionOptions = {}
  ): Promise<void> {
    await this.smartFill(selector, text, options);
  }

  // ══════════════════════════════════════════════════════════════════════════
  // CORE SMART WAIT HELPERS
  // ══════════════════════════════════════════════════════════════════════════

  /**
   * Central retry wrapper — retries any async action on failure
   */
  private async withRetry<T>(
    action: () => Promise<T>,
    actionName: string,
    retries: number = RETRY_ATTEMPTS
  ): Promise<T> {
    let lastError: Error | unknown;

    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        return await action();
      } catch (error) {
        lastError = error;
        logger.warn(
          `[Retry ${attempt}/${retries}] "${actionName}" failed: ${(error as Error).message}`
        );
        if (attempt < retries) {
          await this.page.waitForTimeout(RETRY_DELAY_MS * attempt); // incremental backoff
        }
      }
    }
    logger.error(`All ${retries} attempts failed for: "${actionName}"`);
    throw lastError;
  }

  /**
   * Wait for element to be attached + visible + enabled + stable (position settled)
   * This is the core guard before any interaction
   */
  async waitForElement(
    selector: string,
    options: SmartActionOptions = {}
  ): Promise<Locator> {
    const timeout = options.timeout ?? DEFAULT_TIMEOUT;
    const locator = this.page.locator(selector);

    logger.info(`[waitForElement] Waiting for: ${selector}`);

    // 1. Attached to DOM
    await locator.waitFor({ state: 'attached', timeout });
    logger.debug(`  ✔ attached: ${selector}`);

    // 2. Visible on screen
    await locator.waitFor({ state: 'visible', timeout });
    logger.debug(`  ✔ visible: ${selector}`);

    // 3. Enabled (not disabled attribute)
    await expect(locator).toBeEnabled({ timeout });
    logger.debug(`  ✔ enabled: ${selector}`);

    // 4. Stable — bounding box must not change for STABLE_INTERVAL_MS
    await this.waitForStable(locator, selector, timeout);
    logger.debug(`  ✔ stable: ${selector}`);

    if (options.scrollIntoView !== false) {
      await locator.scrollIntoViewIfNeeded({ timeout });
      logger.debug(`  ✔ scrolled into view: ${selector}`);
    }

    return locator;
  }

  /**
   * Waits until element stops moving (handles CSS animations, transitions)
   */
  private async waitForStable(
    locator: Locator,
    selector: string,
    timeout: number
  ): Promise<void> {
    const deadline = Date.now() + timeout;

    let previousBox = await locator.boundingBox();

    while (Date.now() < deadline) {
      await this.page.waitForTimeout(STABLE_INTERVAL_MS);
      const currentBox = await locator.boundingBox();

      const isSamePosition =
        previousBox?.x === currentBox?.x &&
        previousBox?.y === currentBox?.y &&
        previousBox?.width === currentBox?.width &&
        previousBox?.height === currentBox?.height;

      if (isSamePosition) {
        logger.debug(`  ✔ position stable: ${selector}`);
        return;
      }

      logger.debug(`  ↻ element still moving: ${selector}`);
      previousBox = currentBox;
    }

    throw new Error(`Element never became stable within timeout: ${selector}`);
  }

  /**
   * Waits for Angular/React/general page network and JS to settle
   * Works for SPA apps that update DOM after async operations
   */
  async waitForPageReady(timeout: number = DEFAULT_TIMEOUT): Promise<void> {
    logger.info('[waitForPageReady] Waiting for page to be ready...');

    // 1. DOM content loaded
    await this.page.waitForLoadState('domcontentloaded', { timeout });
    logger.debug('  ✔ domcontentloaded');

    // 2. Network idle (no pending XHR/fetch for 500ms)
    await this.page.waitForLoadState('networkidle', { timeout });
    logger.debug('  ✔ networkidle');

    // 3. JavaScript execution complete (document.readyState === 'complete')
    await this.page.waitForFunction(
      () => (window as any).document.readyState === 'complete',
      { timeout }
    );
    logger.debug('  ✔ document.readyState = complete');

    // 4. Angular-specific: wait for zone.js stability
    await this.waitForAngularIfPresent(timeout);

    // 5. React-specific: wait for no pending state updates (heuristic)
    await this.waitForReactIfPresent(timeout);

    logger.info('[waitForPageReady] ✔ Page is ready');
  }

  /**
   * Detects and waits for Angular's Zone.js to stabilize
   */
  private async waitForAngularIfPresent(timeout: number): Promise<void> {
    const isAngular = await this.page.evaluate(
      () => !!(window as any)['getAllAngularTestabilities']
    );

    if (!isAngular) return;

    logger.debug('  [Angular] Detected — waiting for zone stability...');
    await this.page.waitForFunction(
      () => {
        const testabilities = (window as any)['getAllAngularTestabilities']?.();
        return testabilities?.every((t: any) => t.isStable()) ?? true;
      },
      { timeout, polling: 100 }
    );
    logger.debug('  ✔ Angular zone stable');
  }

  /**
   * Heuristic wait for React — waits for no in-progress state batches
   */
  private async waitForReactIfPresent(timeout: number): Promise<void> {
    const isReact = await this.page.evaluate(
      () => !!(window as any)['React'] || !!(window as any).__REACT_DEVTOOLS_GLOBAL_HOOK__
    );

    if (!isReact) return;

    logger.debug('  [React] Detected — applying micro-task flush...');
    await this.page.evaluate(
      () =>
        new Promise<void>(resolve => setTimeout(resolve, 0))
    );
    logger.debug('  ✔ React scheduler flushed');
  }

  /**  /**
   * Wait for element with specific state
   */
  async waitForState(
    selector: string,
    state: WaitState,
    timeout: number = DEFAULT_TIMEOUT
  ): Promise<void> {
    logger.info(`[waitForState] Waiting for "${state}": ${selector}`);
    await this.page.locator(selector).waitFor({ state, timeout });
    logger.debug(`  ✔ state "${state}" reached: ${selector}`);
  }

  /**  /**
   * Wait for element to be editable (input ready for typing)
   */
  async waitForEditable(
    selector: string,
    timeout: number = DEFAULT_TIMEOUT
  ): Promise<Locator> {
    const locator = this.page.locator(selector);
    logger.info(`[waitForEditable] Waiting for editable: ${selector}`);
    await expect(locator).toBeEditable({ timeout });
    logger.debug(`  ✔ editable: ${selector}`);
    return locator;
  }

  // ══════════════════════════════════════════════════════════════════════════  // ══════════════════════════════════════════════════════════════════════════
  // SMART ACTIONS
  // ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════

  /**  /**
   * Smart click — waits for element to be fully ready before clicking
   * Retries on failure (handles stale/detached element errors)
   */
  async smartClick(
    selector: string,
    options: SmartActionOptions = {}
  ): Promise<void> {
    const { retries = RETRY_ATTEMPTS, timeout = DEFAULT_TIMEOUT } = options;

    await this.withRetry(async () => {
      logger.info(`[smartClick] Clicking: ${selector}`);
      const locator = await this.waitForElement(selector, { timeout, scrollIntoView: true });
      await locator.click({ timeout, force: false });
      logger.info(`  ✔ Clicked: ${selector}`);
    }, `smartClick(${selector})`, retries);
  }

  /**  /**
   * Smart fill — clears existing value and types new text safely
   * Waits for editable state before typing
   */
  async smartFill(
    selector: string,
    text: string,
    options: SmartActionOptions = {}
  ): Promise<void> {
    const { retries = RETRY_ATTEMPTS, timeout = DEFAULT_TIMEOUT } = options;

    await this.withRetry(async () => {
      logger.info(`[smartFill] Filling "${text}" into: ${selector}`);

      // Wait for visible + enabled first
      await this.waitForElement(selector, { timeout, scrollIntoView: true });

      // Then wait for editable (not readonly)
      const locator = await this.waitForEditable(selector, timeout);

      // Clear safely using triple-click select all then fill
      await locator.click({ clickCount: 3, timeout }); // select all existing text
      await locator.fill(text, { timeout });            // replace with new value

      // Verify value was set correctly
      const actualValue = await locator.inputValue();
      if (actualValue !== text) {
        throw new Error(
          `Fill verification failed. Expected: "${text}", Got: "${actualValue}"`
        );
      }

      logger.info(`  ✔ Filled "${text}" into: ${selector}`);
    }, `smartFill(${selector})`, retries);
  }

  /**  /**
   * Smart hover — waits for element stability before hovering
   */
  async smartHover(
    selector: string,
    options: SmartActionOptions = {}
  ): Promise<void> {
    const { retries = RETRY_ATTEMPTS, timeout = DEFAULT_TIMEOUT } = options;

    await this.withRetry(async () => {
      logger.info(`[smartHover] Hovering over: ${selector}`);
      const locator = await this.waitForElement(selector, { timeout });
      await locator.hover({ timeout });
      logger.info(`  ✔ Hovered: ${selector}`);
    }, `smartHover(${selector})`, retries);
  }

  /**  /**
   * Smart select — waits for dropdown to be ready before selecting
   */
  async smartSelectOption(
    selector: string,
    value: string,
    options: SmartActionOptions = {}
  ): Promise<void> {
    const { retries = RETRY_ATTEMPTS, timeout = DEFAULT_TIMEOUT } = options;

    await this.withRetry(async () => {
      logger.info(`[smartSelectOption] Selecting "${value}" from: ${selector}`);
      const locator = await this.waitForElement(selector, { timeout });
      await locator.selectOption(value, { timeout });
      logger.info(`  ✔ Selected "${value}" from: ${selector}`);
    }, `smartSelectOption(${selector})`, retries);
  }

  /**  /**
   * Smart double click
   */
  async smartDoubleClick(
    selector: string,
    options: SmartActionOptions = {}
  ): Promise<void> {
    const { retries = RETRY_ATTEMPTS, timeout = DEFAULT_TIMEOUT } = options;

    await this.withRetry(async () => {
      logger.info(`[smartDoubleClick] Double clicking: ${selector}`);
      const locator = await this.waitForElement(selector, { timeout });
      await locator.dblclick({ timeout });
      logger.info(`  ✔ Double clicked: ${selector}`);
    }, `smartDoubleClick(${selector})`, retries);
  }

  /**  /**
   * Smart check checkbox
   */
  async smartCheck(
    selector: string,
    options: SmartActionOptions = {}
  ): Promise<void> {
    const { retries = RETRY_ATTEMPTS, timeout = DEFAULT_TIMEOUT } = options;

    await this.withRetry(async () => {
      logger.info(`[smartCheck] Checking: ${selector}`);
      const locator = await this.waitForElement(selector, { timeout });
      await locator.check({ timeout });
      logger.info(`  ✔ Checked: ${selector}`);
    }, `smartCheck(${selector})`, retries);
  }

  /**  /**
   * Smart uncheck checkbox
   */
  async smartUncheck(
    selector: string,
    options: SmartActionOptions = {}
  ): Promise<void> {
    const { retries = RETRY_ATTEMPTS, timeout = DEFAULT_TIMEOUT } = options;

    await this.withRetry(async () => {
      logger.info(`[smartUncheck] Unchecking: ${selector}`);
      const locator = await this.waitForElement(selector, { timeout });
      await locator.uncheck({ timeout });
      logger.info(`  ✔ Unchecked: ${selector}`);
    }, `smartUncheck(${selector})`, retries);
  }

  // ══════════════════════════════════════════════════════════════════════════  // ══════════════════════════════════════════════════════════════════════════
  // ASSERTIONS
  // ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════

  async assertVisible(selector: string, timeout = DEFAULT_TIMEOUT): Promise<void> {
    logger.info(`[assertVisible] ${selector}`);
    await expect(this.page.locator(selector)).toBeVisible({ timeout });
  }

  async assertHidden(selector: string, timeout = DEFAULT_TIMEOUT): Promise<void> {
    logger.info(`[assertHidden] ${selector}`);
    await expect(this.page.locator(selector)).toBeHidden({ timeout });
  }

  async assertTextEquals(selector: string, expectedText: string, timeout = DEFAULT_TIMEOUT): Promise<void> {
    logger.info(`[assertTextEquals] Expecting "${expectedText}" in: ${selector}`);
    await expect(this.page.locator(selector)).toContainText(expectedText, { timeout });
  }

  async assertAttribute(
    selector: string,
    attribute: string,
    value: string,
    timeout = DEFAULT_TIMEOUT
  ): Promise<void> {
    logger.info(`[assertAttribute] ${attribute}="${value}" on: ${selector}`);
    await expect(this.page.locator(selector)).toHaveAttribute(attribute, value, { timeout });
  }

  async assertEnabled(selector: string, timeout = DEFAULT_TIMEOUT): Promise<void> {
    logger.info(`[assertEnabled] ${selector}`);
    await expect(this.page.locator(selector)).toBeEnabled({ timeout });
  }

  async assertChecked(selector: string, timeout = DEFAULT_TIMEOUT): Promise<void> {
    logger.info(`[assertChecked] ${selector}`);
    await expect(this.page.locator(selector)).toBeChecked({ timeout });
  }

  // ══════════════════════════════════════════════════════════════════════════  // ══════════════════════════════════════════════════════════════════════════
  // GETTERS / UTILITIES
  // ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════

  async navigate(url: string): Promise<void> {
    logger.info(`[navigate] Navigating to: ${url}`);
    await this.page.goto(url, {
      waitUntil: 'networkidle',
      timeout: config.navigationTimeout,
    });
    await this.waitForPageReady();
  }

  async getText(selector: string): Promise<string> {
    await this.waitForState(selector, 'visible');
    return (await this.page.locator(selector).textContent()) ?? '';
  }

  async getValue(selector: string): Promise<string> {
    await this.waitForEditable(selector);
    return await this.page.locator(selector).inputValue();
  }

  async getAllText(selector: string): Promise<string[]> {
    return await this.page.locator(selector).allTextContents();
  }

  async elementExists(selector: string): Promise<boolean> {
    return (await this.page.locator(selector).count()) > 0;
  }

  async getTitle(): Promise<string> {
    return await this.page.title();
  }

  async getCurrentUrl(): Promise<string> {
    return this.page.url();
  }

  async reload(): Promise<void> {
    logger.info('[reload] Reloading page');
    await this.page.reload({ waitUntil: 'networkidle' });
    await this.waitForPageReady();
  }

  async goBack(): Promise<void> {
    logger.info('[goBack]');
    await this.page.goBack({ waitUntil: 'networkidle' });
    await this.waitForPageReady();
  }

  async uploadFile(selector: string, filePath: string): Promise<void> {
    logger.info(`[uploadFile] ${filePath} → ${selector}`);
    const locator = await this.waitForElement(selector);
    await locator.setInputFiles(filePath);
  }

  async dragAndDrop(sourceSelector: string, targetSelector: string): Promise<void> {
    logger.info(`[dragAndDrop] ${sourceSelector} → ${targetSelector}`);
    await this.waitForElement(sourceSelector);
    await this.waitForElement(targetSelector);
    await this.page.dragAndDrop(sourceSelector, targetSelector);
  }

  async takeScreenshot(fileName: string): Promise<Buffer> {
    logger.info(`[takeScreenshot] ${fileName}`);
    return await this.page.screenshot({ path: `screenshots/${fileName}`, fullPage: true });
  }

  async acceptAlert(): Promise<void> {
    logger.info('[acceptAlert]');
    this.page.once('dialog', (dialog) => dialog.accept());
  }

  async dismissAlert(): Promise<void> {
    logger.info('[dismissAlert]');
    this.page.once('dialog', (dialog) => dialog.dismiss());
  }
}