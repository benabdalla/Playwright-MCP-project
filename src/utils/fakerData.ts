import { faker } from '@faker-js/faker';

export interface TestUser {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  phone: string;
  address: string;
  city: string;
  zipCode: string;
}

class FakerDataGenerator {
  generateUser(): TestUser {
    return {
      firstName: faker.person.firstName(),
      lastName: faker.person.lastName(),
      email: faker.internet.email(),
      password: faker.internet.password({ length: 12 }),
      phone: faker.phone.number(),
      address: faker.location.streetAddress(),
      city: faker.location.city(),
      zipCode: faker.location.zipCode(),
    };
  }

  generateMultipleUsers(count: number): TestUser[] {
    return Array.from({ length: count }, () => this.generateUser());
  }

  generateEmail(): string {
    return faker.internet.email();
  }

  generatePassword(): string {
    return faker.internet.password({ length: 16 });
  }

  generatePhoneNumber(): string {
    return faker.phone.number();
  }
}

export default new FakerDataGenerator();