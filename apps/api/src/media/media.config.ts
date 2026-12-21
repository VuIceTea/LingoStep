import { z } from 'zod';
const required = z.string().trim().min(1);
const config = z.object({
  MEDIA_BUCKET: required,
  MEDIA_REGION: required,
  MEDIA_ENDPOINT: z.url().optional(),
  MEDIA_FORCE_PATH_STYLE: z.enum(['true', 'false']).default('false'),
  MEDIA_ACCESS_KEY_ID: required.optional(),
  MEDIA_SECRET_ACCESS_KEY: required.optional(),
});
export function mediaConfig(env: NodeJS.ProcessEnv) {
  if (!env.MEDIA_ENABLED || env.MEDIA_ENABLED === 'false') return null;
  if (env.MEDIA_ENABLED !== 'true')
    throw new Error('MEDIA_ENABLED must be true or false.');
  const result = config.safeParse({
    ...env,
    MEDIA_ENDPOINT: env.MEDIA_ENDPOINT || undefined,
    MEDIA_ACCESS_KEY_ID: env.MEDIA_ACCESS_KEY_ID || undefined,
    MEDIA_SECRET_ACCESS_KEY: env.MEDIA_SECRET_ACCESS_KEY || undefined,
  });
  if (!result.success)
    throw new Error(
      'Invalid media settings: ' +
        result.error.issues.map((i) => i.path.join('.')).join(', '),
    );
  const {
    MEDIA_BUCKET: bucket,
    MEDIA_REGION: region,
    MEDIA_ENDPOINT: endpoint,
    MEDIA_ACCESS_KEY_ID: accessKeyId,
    MEDIA_SECRET_ACCESS_KEY: secretAccessKey,
    MEDIA_FORCE_PATH_STYLE: style,
  } = result.data;
  if (endpoint) {
    const url = new URL(endpoint);
    const local =
      url.protocol === 'http:' &&
      ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
    if (
      (url.protocol !== 'https:' && !local) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      throw new Error('Use HTTPS or local HTTP for MEDIA_ENDPOINT.');
  }
  if (
    (endpoint || accessKeyId || secretAccessKey) &&
    !(accessKeyId && secretAccessKey)
  )
    throw new Error('Both media credentials are required.');
  return {
    bucket,
    options: {
      region,
      endpoint,
      forcePathStyle: style === 'true',
      credentials:
        accessKeyId && secretAccessKey
          ? { accessKeyId, secretAccessKey }
          : undefined,
    },
  };
}
