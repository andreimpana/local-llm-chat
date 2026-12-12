// Settings, read from environment variables or a .env file in the project root (see .env.example).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// Load .env (KEY=value lines). Real environment variables take precedence.
function loadEnvFile(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) {
    if (e.code !== 'ENOENT') console.warn('Could not read .env:', e.message);
    return;
  }
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    let v = m[2];
    if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1); else v = v.replace(/\s+#.*$/, '');
    process.env[m[1]] = v;
  }
}
loadEnvFile(path.join(ROOT, '.env'));

const env = process.env;
const dev = process.argv.includes('--dev');

export default {
  dev,
  ollamaUrl: (env.OLLAMA_HOST_URL || 'http://localhost:11434').replace(/\/+$/, ''),
  port: Number(env.PORT || 8000),
  openBrowser: !env.NO_BROWSER,
  distDir: path.join(ROOT, 'dist'),
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36',
  maxPageChars: 12000,
};
