import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createReadStream, createWriteStream } from 'node:fs';
import {
  mkdir,
  readdir,
  stat,
  copyFile,
  writeFile,
  readFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { pipeline } from 'node:stream/promises';
import type { Readable } from 'node:stream';
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3';
import { mediaConfig } from '../media/media.config.js';
import type { Scope } from './dto/backup.dto.js';
const run = promisify(execFile);

type Item = { key: string; type: string; hash: string; local: boolean };
async function hash(path: string) {
  const h = createHash('sha256');
  for await (const chunk of createReadStream(path)) h.update(chunk);
  return h.digest('hex');
}
async function postgres(file: string, restore: boolean) {
  const u = new URL(process.env.DATABASE_URL!);
  if ((u.searchParams.get('schema') || 'public') !== 'public')
    throw Error('schema');
  const env = {
    PGHOST: u.hostname,
    PGPORT: u.port || '5432',
    PGDATABASE: decodeURIComponent(u.pathname.slice(1)),
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGSSLMODE: u.searchParams.get('sslmode') || 'prefer',
    PGCONNECT_TIMEOUT: '10',
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
  };
  if (restore)
    await run(
      'pg_restore',
      [
        '--dbname',
        env.PGDATABASE,
        '--single-transaction',
        '--clean',
        '--if-exists',
        '--no-owner',
        '--no-privileges',
        file,
      ],
      { env, windowsHide: true },
    );
  else
    await run(
      'pg_dump',
      [
        '--format=custom',
        '--schema=public',
        '--no-owner',
        '--no-privileges',
        '--file',
        file,
      ],
      { env, windowsHide: true },
    );
}
async function media(dir: string, items: Item[], restore: boolean) {
  const chat = join(homedir(), '.lingostep', 'chat');
  const config = mediaConfig(process.env);
  if (!config) throw Error('media');
  const client = new S3Client(config.options),
    Bucket = config.bucket;
  try {
    if (restore) {
      for (const [i, item] of items.entries()) {
        const file = join(dir, String(i));
        if (item.local) {
          if (!/^[a-f0-9-]{36}$/.test(item.key)) throw Error('key');
          await mkdir(chat, { recursive: true });
          await copyFile(file, join(chat, item.key));
        } else
          await client.send(
            new PutObjectCommand({
              Bucket,
              Key: item.key,
              Body: createReadStream(file),
              ContentLength: (await stat(file)).size,
              ContentType: item.type,
            }),
          );
      }
      return;
    }
    let token: string | undefined;
    do {
      const page = await client.send(
        new ListObjectsV2Command({ Bucket, ContinuationToken: token }),
      );
      for (const entry of page.Contents ?? []) {
        const Key = entry.Key!;
        const res = await client.send(new GetObjectCommand({ Bucket, Key }));
        const file = join(dir, String(items.length));
        await pipeline(
          res.Body as Readable,
          createWriteStream(file, { mode: 0o600 }),
        );
        items.push({
          key: Key,
          type: res.ContentType || 'application/octet-stream',
          hash: await hash(file),
          local: false,
        });
      }
      token = page.NextContinuationToken;
    } while (token);
    for (const key of await readdir(chat).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return [];
      throw e;
    })) {
      if (!/^[a-f0-9-]{36}$/.test(key)) continue;
      const file = join(dir, String(items.length));
      await copyFile(join(chat, key), file);
      items.push({ key, type: '', hash: await hash(file), local: true });
    }
  } finally {
    client.destroy();
  }
}
export async function capture(dir: string, scope: Scope) {
  await mkdir(dir, { mode: 0o700 });
  const file = join(dir, 'data.dump'),
    items: Item[] = [];
  if (scope !== 'media') await postgres(file, false);
  if (scope !== 'db') await media(dir, items, false);
  await writeFile(
    join(dir, 'manifest.json'),
    JSON.stringify({ items, db: scope === 'media' ? '' : await hash(file) }),
    { mode: 0o600 },
  );
  let size = 0;
  for (const name of await readdir(dir))
    size += (await stat(join(dir, name))).size;
  return size;
}
export async function recover(dir: string, scope: Scope) {
  const file = join(dir, 'data.dump'),
    { db, items } = JSON.parse(
      await readFile(join(dir, 'manifest.json'), 'utf8'),
    ) as { db: string; items: Item[] };
  if (scope !== 'media' && (await hash(file)) !== db) throw Error('hash');
  for (const [i, item] of items.entries())
    if ((await hash(join(dir, String(i)))) !== item.hash) throw Error('hash');
  if (scope !== 'media') await postgres(file, true);
  if (scope !== 'db') await media(dir, items, true);
}
