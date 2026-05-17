import process from "process";

export default {
  default: {
    paths: ['src/features/**/*.feature'],
    require: [
      'src/world/CustomWorld.ts',
      'src/steps/hooks.ts',
      'src/steps/**/*.steps.ts',
    ],
    requireModule: ['ts-node/register'],
    format: [
      'progress-bar',
      'html:reports/cucumber-report.html',
      'json:reports/cucumber-report.json',
    ],
    parallel: Number(process.env.PARALLEL_WORKERS ?? 2),
    retry: Number(process.env.RETRIES ?? 1),
    tags: process.env.TAGS ?? '',
    publishQuiet: true,
  },
};