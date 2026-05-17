import { Before, After, BeforeAll, AfterAll } from '@cucumber/cucumber';
import { Browser, BrowserType, chromium, firefox, webkit } from '@playwright/test';
import { CustomWorld } from '../world/CustomWorld';
import { WebUI } from '../utils/WebUI';
import logger from '../utils/logger';
import config from '../config/config';

// ─── Browser Type Selection ───────────────────────────────────────────────────
function getBrowserType(): BrowserType {
  const browserName = (process.env.BROWSER ?? 'chromium').toLowerCase();
  const browsers: Record<string, BrowserType> = { chromium, firefox, webkit };
  if (!browsers[browserName]) {
    logger.warn(`Unknown browser "${browserName}", falling back to chromium`);
  }
  return browsers[browserName] ?? chromium;
}

// ─── Global Browser Instance ──────────────────────────────────────────────────
let browser: Browser;

// ─── BeforeAll — Launch once per worker ──────────────────────────────────────
BeforeAll(async () => {
  try {
    browser = await getBrowserType().launch({
      headless: config.headless,
      slowMo: config.slowMo ?? 0,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    logger.info(`[BeforeAll] Browser launched: ${process.env.BROWSER ?? 'chromium'}`);
  } catch (error) {
    logger.error(`[BeforeAll] Failed to launch browser: ${error}`);
    throw error;
  }
});

// ─── AfterAll — Close browser ─────────────────────────────────────────────────
AfterAll(async () => {
  try {
    await browser?.close();
    logger.info('[AfterAll] Browser closed');
  } catch (error) {
    logger.error(`[AfterAll] Error closing browser: ${error}`);
  }
});

// ─── Before — Fresh context per scenario ─────────────────────────────────────
Before(async function (this: CustomWorld, scenario) {
  try {
    this.context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      ignoreHTTPSErrors: true,
      locale: 'en-US',
      timezoneId: 'UTC',
      recordVideo: config.recordVideo
        ? { dir: 'reports/videos/', size: { width: 1280, height: 720 } }
        : undefined,
    });

    if (config.enableTracing) {
      await this.context.tracing.start({
        screenshots: true,
        snapshots: true,
        sources: true,
      });
    }

    this.page = await this.context.newPage();
    this.page.setDefaultTimeout(config.actionTimeout);
    this.webUI = new WebUI(this.page);

    logger.info(`[Before] Scenario started: "${scenario.pickle.name}"`);
  } catch (error) {
    logger.error(`[Before] Setup failed: ${error}`);
    throw error;
  }
});

// ─── After — Capture artifacts, close context ────────────────────────────────
After(async function (this: CustomWorld, scenario) {
  const scenarioName = scenario.pickle.name.replace(/\s+/g, '_');
  const status = scenario.result?.status;

  try {
    if (status === 'FAILED') {
      logger.error(`[After] Scenario FAILED: "${scenario.pickle.name}"`);

      // Attach full-page screenshot
      if (this.page) {
        const screenshot = await this.page.screenshot({ fullPage: true });
        this.attach(screenshot, 'image/png');
        logger.info(`[After] Screenshot attached for: ${scenarioName}`);
      }

      // Export Playwright trace
      if (config.enableTracing && this.context) {
        const tracePath = `reports/traces/${scenarioName}-${Date.now()}.zip`;
        await this.context.tracing.stop({ path: tracePath });
        logger.info(`[After] Trace saved: ${tracePath}`);
      }
    } else {
      if (config.enableTracing && this.context) {
        await this.context.tracing.stop();
      }
      logger.info(`[After] Scenario PASSED: "${scenario.pickle.name}"`);
    }
  } catch (error) {
    logger.error(`[After] Artifact capture failed: ${error}`);
  } finally {
    await this.context?.close();
    logger.info(`[After] Context closed for: ${scenarioName}`);
  }
});