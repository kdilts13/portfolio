import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const host = process.env.FIRESTORE_EMULATOR_HOST;
const project = process.env.GOOGLE_CLOUD_PROJECT;
if (!host || !/^(localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(host)
    || !['kd-portfolio-prod', 'portfolio-dev'].includes(project)) {
  throw new Error('Set FIRESTORE_EMULATOR_HOST to a loopback emulator host:port and GOOGLE_CLOUD_PROJECT to kd-portfolio-prod or portfolio-dev');
}

const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = await readFile(new URL('../web/src/lib/coffee/demo-seed-data.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
const sandbox = { exports: {} };
vm.runInNewContext(compiled, sandbox, { timeout: 1000 });
const { categories, flavors } = sandbox.exports;

const base = `http://${host}/v1/projects/${project}/databases/(default)/documents/shops/demo`;
const headers = { 'content-type': 'application/json', authorization: 'Bearer owner' };
async function write(path, fields) {
  const response = await fetch(`${base}${path}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ fields }),
  });
  if (!response.ok) throw new Error(`Emulator write failed (${response.status}): ${await response.text()}`);
}

const str = value => ({ stringValue: value });
await write('', {
  name: str('Coffee Shop'),
  categories: { arrayValue: { values: categories.map(({ id, label }) => ({
    mapValue: { fields: { id: str(id), label: str(label) } },
  })) } },
});

// Existing creation times are retained on repeat runs; only demo documents are written.
for (const [sortOrder, flavor] of flavors.entries()) {
  const url = `${base}/flavors/${encodeURIComponent(flavor.id)}`;
  const existingResponse = await fetch(url, { headers });
  if (!existingResponse.ok && existingResponse.status !== 404) {
    throw new Error(`Emulator read failed (${existingResponse.status}) for ${flavor.id}`);
  }
  const existing = existingResponse.ok ? await existingResponse.json() : null;
  const now = new Date().toISOString();
  await write(`/flavors/${encodeURIComponent(flavor.id)}`, {
    name: str(flavor.name),
    category: str(flavor.category),
    status: str(flavor.status),
    hasSugarFreeOption: { booleanValue: flavor.hasSugarFreeOption },
    sortOrder: { integerValue: String(sortOrder) },
    createdAt: existing?.fields?.createdAt ?? { timestampValue: now },
    updatedAt: { timestampValue: now },
  });
}
console.log(`Seeded demo shop and ${flavors.length} flavors in the local emulator.`);
