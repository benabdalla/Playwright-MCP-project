import dotenv from 'dotenv';
dotenv.config();

interface Config {
  baseUrl: string;
  actionTimeout: number;
  navigationTimeout: number;  // ✅ add this
  headless: boolean;
  slowMo: number;
  retries: number;
  recordVideo: boolean;
  enableTracing: boolean;
  validEmail: string;
  validPassword: string;
}

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`[Config] Missing required environment variable: ${key}`);
  return value;
}

const config: Config = {
  baseUrl:            process.env.BASE_URL          ?? 'http://localhost:3000',
  actionTimeout:      Number(process.env.ACTION_TIMEOUT    ?? 30000),
  navigationTimeout:  Number(process.env.NAV_TIMEOUT       ?? 60000),  // ✅ add this
  headless:           process.env.HEADLESS          !== 'false',
  slowMo:             Number(process.env.SLOW_MO    ?? 0),
  retries:            Number(process.env.RETRIES    ?? 3),
  recordVideo:        process.env.RECORD_VIDEO      === 'true',
  enableTracing:      process.env.ENABLE_TRACING    === 'true',
  validEmail:         process.env.VALID_EMAIL       ?? '',
  validPassword:      process.env.VALID_PASSWORD    ?? '',
};

export default config;