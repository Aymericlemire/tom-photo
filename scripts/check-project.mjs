// Verifie la syntaxe du projet, ses imports locaux et ses ressources statiques.
import { readdir, readFile, access } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const publicDirectory = resolve(root, 'public');
const errors = [];

async function filesIn(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await filesIn(path));
    else files.push(path);
  }
  return files;
}

async function checkExists(path, source) {
  try {
    await access(path);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    errors.push(`${source} : fichier introuvable ${path}`);
  }
}

const directories = ['server', 'public/js', 'scripts', 'tests'];
for (const directory of directories) {
  for (const file of await filesIn(resolve(root, directory))) {
    if (!['.js', '.mjs'].includes(extname(file))) continue;
    const syntax = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    if (syntax.status !== 0) errors.push(`${file} : ${syntax.stderr || syntax.error?.message}`);
    const content = await readFile(file, 'utf8');
    const imports = content.matchAll(/\b(?:import|export)\s+(?:[^;'"]*?\s+from\s*)?['"]([^'"]+)['"]/gs);
    for (const match of imports) {
      if (match[1].startsWith('.')) await checkExists(resolve(dirname(file), match[1]), file);
    }
  }
}

for (const name of ['index.html', 'admin.html']) {
  const file = resolve(publicDirectory, name);
  const content = await readFile(file, 'utf8');
  for (const match of content.matchAll(/(?:src|href)="(\/[^"]+)"/g)) {
    await checkExists(resolve(publicDirectory, `.${match[1]}`), file);
  }
}

const defaults = JSON.parse(await readFile(resolve(root, 'server/default-content.json'), 'utf8'));
async function checkDefaultAssets(value) {
  if (typeof value === 'string' && (value.startsWith('/images/') || value.startsWith('/media/'))) {
    await checkExists(resolve(publicDirectory, `.${value}`), 'server/default-content.json');
  } else if (value && typeof value === 'object') {
    for (const child of Object.values(value)) await checkDefaultAssets(child);
  }
}
await checkDefaultAssets(defaults);

if (errors.length) {
  for (const error of errors) console.error(error);
  process.exitCode = 1;
} else {
  console.log('Syntaxe, imports locaux et ressources statiques vérifiés.');
}
