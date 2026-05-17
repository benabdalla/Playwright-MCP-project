import { Page } from '@playwright/test';
import { BasePage } from './BasePage';
import logger from '../utils/logger';

export class HomePage extends BasePage {
  // Selectors
  private welcomeMessage = '[class="oxd-text oxd-text--h6 oxd-topbar-header-breadcrumb-module"]';
  private logoutButton = '[class="oxd-userdropdown-tab"]';
  private userMenu = '[class="oxd-main-menu"]';

  constructor(page: Page) {
    super(page);
  }

  /**
   * Wait for page to load
   */
  async waitForPageLoad(): Promise<void> {
    logger.info('Waiting for Home Page to load');
    await this.webUI.waitForVisible(this.welcomeMessage);
  }

  /**
   * Verify page is loaded
   */
  async verifyPageLoaded(): Promise<boolean> {
    logger.info('Verifying Home Page is loaded');
    return await this.webUI.elementExists(this.welcomeMessage);
  }

  /**
   * Get welcome message
   */
  async getWelcomeMessage(): Promise<string> {
    logger.info('Getting welcome message');
    return await this.webUI.getText(this.welcomeMessage);
  }

  /**
   * Logout
   */
  async logout(): Promise<void> {
    logger.info('Logging out');
    await this.webUI.click(this.logoutButton);
  }

  /**
   * Verify user is logged in
   */
  async verifyUserLoggedIn(): Promise<void> {
    logger.info('Verifying user is logged in');
    await this.webUI.assertVisible(this.userMenu);
  }
}