
import 'dotenv/config';
import { z } from 'zod';

const optionalSecret = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().min(1).optional(),
);

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),

  PORT: z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .default(3001),

  FRONTEND_URL: z
    .url()
    .default('http://localhost:5173'),

  DATABASE_URL: optionalSecret,

  CARBON_INTENSITY_API_URL: z
    .url()
    .default('https://api.carbonintensity.org.uk'),

  OPEN_CHARGE_MAP_API_URL: z
    .url()
    .default('https://api.openchargemap.io/v3'),

  OPEN_CHARGE_MAP_API_KEY: optionalSecret,

  API_REQUEST_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(10000),

  APP_TIMEZONE: z
    .literal('Europe/London')
    .default('Europe/London'),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const invalidFields = result.error.issues
    .map((issue) => issue.path.join('.'))
    .join(', ');

  throw new Error(
    `Invalid environment configuration: ${invalidFields}`,
  );
}

export const env = Object.freeze(result.data);

export type Environment = z.infer<typeof envSchema>;
