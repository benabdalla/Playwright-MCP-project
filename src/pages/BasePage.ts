import { Page } from '@playwright/test';
import { WebUI } from '../utils/WebUI';
import logger from '../utils/logger';

export abstract class BasePage {
  protected webUI: WebUI;
  protected page: Page;

  constructor(page: Page) {
    this.page = page;
    this.webUI = new WebUI(page);
  }

  async navigateTo(url: string): Promise<void> {
    logger.info(`Navigating to: ${url}`);
    await this.webUI.navigate(url);
  }

  abstract waitForPageLoad(): Promise<void>;
  abstract verifyPageLoaded(): Promise<boolean>;
}