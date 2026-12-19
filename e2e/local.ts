import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';

export const project = 'kd-portfolio-prod';
export const web = 'http://localhost:3000';
export const api = 'http://localhost:8080';
export const auth = 'http://127.0.0.1:9099';
export const firestore = 'http://127.0.0.1:8081';
const hub = 'http://127.0.0.1:4400';

export async function localOnly(context: BrowserContext) {
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (![web, auth, firestore].includes(url.origin)) return route.abort('blockedbyclient');
    return route.continue();
  });
  await context.routeWebSocket(/.*/, (socket) => {
    const url = new URL(socket.url());
    if (url.origin !== 'ws://localhost:3000') return socket.close();
    const server = socket.connectToServer();
    // Keep Next's dev handshake but prevent Turbopack rebuilds from reloading a draft.
    if (url.pathname === '/_next/hmr')
      server.onMessage((message) => {
        if (typeof message === 'string' && /"type":"(reloadPage|restart)"/.test(message)) return;
        socket.send(message);
      });
  });
}

export async function localFetch(url: string, init?: RequestInit) {
  if (![api, web, auth, firestore, hub, 'http://127.0.0.1:4000'].includes(new URL(url).origin))
    throw new Error('Refusing non-local request');
  return fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(15000) });
}

export async function verifyEmulators() {
  const locator = JSON.parse(readFileSync(join(tmpdir(), 'hub-' + project + '.json'), 'utf8'));
  expect(locator.origins).toContain(hub);
  expect(await (await localFetch(hub)).json()).toMatchObject({ pid: locator.pid });
  expect(await (await localFetch(hub + '/emulators')).json()).toMatchObject({
    auth: { host: '127.0.0.1', port: 9099 },
    firestore: { host: '127.0.0.1', port: 8081 },
    ui: { port: 4000 },
  });
  expect((await (await localFetch(firestore)).text()).trim()).toBe('Ok');
  const config = await localFetch(auth + '/emulator/v1/projects/' + project + '/config');
  expect(await config.json()).toHaveProperty('signIn');
}

export async function openLogin(page: Page) {
  if (page.url() !== web + '/login') await page.goto(web + '/login');
  // The server renders the form before React attaches its handlers.
  const toggle = page.getByRole('button', { name: 'Need an account?' });
  const back = page.getByRole('button', { name: 'Already have an account?' });
  await expect(async () => {
    if (await toggle.isVisible()) await toggle.click({ timeout: 1000 });
    await expect(back).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10000 });
  await back.click();
}

function sockets() {
  return execFileSync('netstat.exe', ['-ano'], { encoding: 'utf8' })
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim().split(/\s+/));
}

function listener(rows: string[][], port: number) {
  const pids = new Set(
    rows
      .filter(([, address, , state]) => state === 'LISTENING' && address.endsWith(':' + port))
      .map((row) => row[4]),
  );
  if (pids.size !== 1) throw new Error('Expected a single listener on port ' + port);
  return [...pids][0];
}

export async function preflight(browser: Browser) {
  await verifyEmulators();
  expect((await localFetch('http://127.0.0.1:4000')).ok).toBe(true);
  const env = parseEnv(readFileSync('web/.env.local', 'utf8'));
  expect(env.API_BASE).toBe(api);
  expect(env.NEXT_PUBLIC_FIREBASE_PROJECT_ID).toBe(project);
  const apiPid = execFileSync('powershell.exe', ['-NoProfile', '-File', 'e2e/verify-api.ps1'], {
    encoding: 'utf8',
  }).trim();
  expect(await (await localFetch(api + '/actuator/health')).json()).toMatchObject({ status: 'UP' });
  const proxy = await localFetch(web + '/app-api/me');
  expect(proxy.status).toBe(401);
  expect(await proxy.json()).toEqual({ error: 'Missing Firebase token' });
  // Next forwards a case-insensitive scheme. Spring rejects this probe before token
  // verification. Confirm the live proxy's loopback connection to that exact JVM.
  const probe = await localFetch(web + '/app-api/me', {
    headers: { authorization: 'bearer e2e-probe' },
  });
  expect(probe.status).toBe(401);
  const rows = sockets();
  const webPid = listener(rows, 3000);
  expect(listener(rows, 8080)).toBe(apiPid);
  expect(
    rows.some(
      ([, , remote, state, pid]) =>
        pid === webPid &&
        state === 'ESTABLISHED' &&
        ['[::1]:8080', '127.0.0.1:8080'].includes(remote),
    ),
    'Next to Spring connection',
  ).toBe(true);

  // Verify the running Next dev client actually selected the Auth emulator.
  // Abort before submitting anything, even to the emulator.
  const context = await browser.newContext({ serviceWorkers: 'block' });
  try {
    await localOnly(context);
    const page = await context.newPage();
    await page.route(/accounts:signInWithPassword/, (route) => route.abort());
    await openLogin(page);
    await page.getByLabel('Email', { exact: true }).fill('probe@example.invalid');
    await page.getByLabel('Password', { exact: true }).fill('probe-only');
    const request = page.waitForRequest(/accounts:signInWithPassword/, { timeout: 10000 });
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    expect(new URL((await request).url()).origin).toBe(auth);
  } finally {
    await context.close();
  }
  console.log('Verified local emulators and Next PID ' + webPid + ' → API PID ' + apiPid);
  return () => {
    const current = sockets();
    expect(listener(current, 3000)).toBe(webPid);
    expect(listener(current, 8080)).toBe(apiPid);
  };
}
