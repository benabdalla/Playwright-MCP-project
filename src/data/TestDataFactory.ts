import config from '../config/config';

export interface UserCredentials {
  email: string;
  password: string;
}

export class TestDataFactory {

  static validUser(): UserCredentials {
    if (!config.validEmail || !config.validPassword) {
      throw new Error('[TestDataFactory] VALID_EMAIL or VALID_PASSWORD not set in environment');
    }
    return {
      email: config.validEmail,
      password: config.validPassword,
    };
  }

  static invalidUser(): UserCredentials {
    return {
      email: `invalid_${Date.now()}@test.com`,
      password: 'WrongPassword!999',
    };
  }

  static randomEmail(): string {
    return `test_${Date.now()}@automation.com`;
  }
}