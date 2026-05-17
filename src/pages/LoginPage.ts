import { Page } from '@playwright/test';
import { BasePage } from './BasePage';
import config from '../config/config';
import logger from '../utils/logger';

export class LoginPage extends BasePage {
  // Selectors
  private emailInput = 'input[name="username"]';
  private passwordInput = 'input[type="password"]';
  private loginButton = 'button[type="submit"]';
  private errorMessage = '[role="alert"]';
  private pageTitle = 'h1:text-is("Sign In")';

  constructor(page: Page) {
    super(page);
  }

  /**
   * Wait for page to load
   */
  async waitForPageLoad(): Promise<void> {
    logger.info('Waiting for Login Page to load');
    await this.webUI.waitForVisible(this.emailInput);
  }

  /**
   * Verify page is loaded
   */
  async verifyPageLoaded(): Promise<boolean> {
    logger.info('Verifying Login Page is loaded');
    return await this.webUI.elementExists(this.pageTitle);
  }

  /**
   * Login with credentials
   */
  async loginWithCredentials(email: string, password: string): Promise<void> {
    logger.info(`Logging in with email: ${email}`);
    await this.webUI.type(this.emailInput, email);
    await this.webUI.type(this.passwordInput, password);
    await this.webUI.click(this.loginButton);
  }

  /**
   * Get error message
   */
  async getErrorMessage(): Promise<string> {
    logger.info('Getting error message');
    return await this.webUI.getText(this.errorMessage);
  }

  /**
   * Verify error message displayed
   */
  async verifyErrorMessageDisplayed(): Promise<void> {
    logger.info('Verifying error message is displayed');
    await this.webUI.assertVisible(this.errorMessage);
  }
}