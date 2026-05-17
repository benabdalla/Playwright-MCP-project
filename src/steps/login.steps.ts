import { Given, When, Then } from '@cucumber/cucumber';
import { LoginPage } from '../pages/LoginPage';
import { HomePage } from '../pages/HomePage';
import config from '../config/config';
import fakerData from '../utils/fakerData';
import fileHelper from '../utils/fileHelper';
import logger from '../utils/logger';

Given('user navigates to login page', async function() {
  logger.info('User navigates to login page');
  const loginPage = new LoginPage(this.page);
  await loginPage.navigateTo(`${config.baseUrl}/login`);
  await loginPage.waitForPageLoad();

});

When('user logs in with valid credentials', async function() {
  logger.info('User logs in with valid credentials');
    debugger; // execution stops here

  // Generate test data
  const testUser = fakerData.generateUser();
  
  // Save to JSON
  fileHelper.appendJSON('testData.json', testUser);
  
  const loginPage = new LoginPage(this.page);
  await loginPage.loginWithCredentials(
    'Admin',
    'admin123'
  );
  
  // Store user for later steps
  this.testUser = testUser;
});

When('user logs in with invalid credentials', async function() {
  logger.info('User logs in with invalid credentials');
  const loginPage = new LoginPage(this.page);
  await loginPage.loginWithCredentials(
    'invalid@example.com',
    'InvalidPassword123!'
  );
});

Then('dashboard is displayed', async function() {
  logger.info('Verifying dashboard is displayed');
  const homePage = new HomePage(this.page);
  await homePage.waitForPageLoad();
  
  const isLoaded = await homePage.verifyPageLoaded();
  if (!isLoaded) {
    throw new Error('Dashboard failed to load');
  }
});

Then('error message is displayed', async function() {
  logger.info('Verifying error message is displayed');
  const loginPage = new LoginPage(this.page);
  await loginPage.verifyErrorMessageDisplayed();
  
  const errorMsg = await loginPage.getErrorMessage();
  logger.info(`Error message: ${errorMsg}`);
});