Feature: User Login

  Background:
    Given user navigates to login page

  Scenario: Successful login with valid credentials
    When user logs in with valid credentials
    Then dashboard is displayed

  Scenario: Failed login with invalid credentials
    When user logs in with invalid credentials
    Then error message is displayed