// Lets plain `node --test` import the app's TypeScript: resolves "@/..." and extensionless paths, and skips the "server-only" guard.
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('../../', import.meta.url));
registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'server-only') return { url: 'data:text/javascript,', shortCircuit: true };
  const base = spec.startsWith('@/') ? path.join(root, spec.slice(2)) : spec.startsWith('.') && ctx.parentURL?.startsWith('file:') && !ctx.parentURL.includes('node_modules') ? fileURLToPath(new URL(spec, ctx.parentURL)) : null;
  if (base) for (const e of ['', '.ts', '.tsx', '/index.ts']) if (path.extname(base + e) && existsSync(base + e)) return { url: pathToFileURL(base + e).href, shortCircuit: true, format: /\.tsx?$/.test(base + e) ? 'module-typescript' : undefined };
  return next(spec, ctx);
} });
