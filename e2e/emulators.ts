import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { auth, firestore, localFetch, project, verifyEmulators } from './local';

const documents = firestore + '/v1/projects/' + project + '/databases/(default)/documents/';
const accounts = auth + '/identitytoolkit.googleapis.com/v1/accounts:';
const headers = { 'Content-Type': 'application/json', authorization: 'Bearer owner' };

export type Account = { email: string; password: string; localId: string; idToken: string };
type Field = {
  stringValue?: string;
  integerValue?: string;
  booleanValue?: boolean;
  timestampValue?: string;
};
type Document = { name: string; fields: Record<string, Field>; updateTime: string };
export const str = (stringValue: string) => ({ stringValue });

async function authRequest(method: string, body: object) {
  const response = await localFetch(accounts + method + '?key=emulator', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  expect(response.status, method).toBe(200);
  return response.json();
}

async function write(path: string, fields: object, condition: string) {
  const response = await localFetch(documents + path + '?' + condition, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ fields }),
  });
  expect(response.status, path).toBe(200);
}

export async function flavors(shop: string): Promise<Record<string, Document>> {
  const response = await localFetch(documents + 'shops/' + shop + '/flavors?pageSize=100', {
    headers,
  });
  expect(response.status).toBe(200);
  const result: { documents?: Document[]; nextPageToken?: string } = await response.json();
  expect(result.nextPageToken).toBeFalsy();
  return Object.fromEntries(
    (result.documents ?? []).map((doc) => [doc.name.split('/').pop(), doc]),
  );
}

async function remove(path: string) {
  const url = documents + path;
  expect((await localFetch(url, { method: 'DELETE', headers })).ok, path).toBe(true);
  expect((await localFetch(url, { headers })).status, path).toBe(404);
}

// Each test owns only newly created paths. Register disposal immediately after each create.
export class Sandbox {
  private disposers: (() => Promise<void>)[] = [];
  private shops = new Set<string>();
  private users = new Set<string>();

  async shop(fields: object) {
    const id = 'e2e-' + randomUUID();
    const path = 'shops/' + id;
    expect(await flavors(id)).toEqual({});
    await write(path, fields, 'currentDocument.exists=false');
    this.shops.add(id);
    this.disposers.push(async () => {
      for (const key of Object.keys(await flavors(id)))
        await remove(path + '/flavors/' + encodeURIComponent(key));
      expect(await flavors(id)).toEqual({});
      await remove(path);
    });
    return id;
  }

  async seed(shop: string, id: string, fields: object) {
    if (!this.shops.has(shop) || !/^[a-z0-9_-]+$/i.test(id))
      throw new Error('Invalid fixture path');
    await write('shops/' + shop + '/flavors/' + id, fields, 'currentDocument.exists=false');
  }

  async account(permissions: object): Promise<Account> {
    const email = 'e2e-' + randomUUID() + '@example.test';
    const password = randomUUID();
    const { localId, idToken } = await authRequest('signUp', {
      email,
      password,
      returnSecureToken: true,
    });
    this.disposers.push(async () => {
      await authRequest('delete', { idToken });
      const lookup = await localFetch(accounts + 'lookup?key=emulator', {
        method: 'POST',
        headers,
        body: JSON.stringify({ localId: [localId] }),
      });
      expect(lookup.status).toBe(200);
      expect((await lookup.json()).users ?? []).toEqual([]);
    });
    expect(JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString()).aud).toBe(
      project,
    );
    const path = 'users/' + localId;
    await write(path, { email: str(email), ...permissions }, 'currentDocument.exists=false');
    this.users.add(localId);
    this.disposers.push(() => remove(path));
    return { email, password, localId, idToken };
  }

  async membership(account: Account, fields: object) {
    if (!this.users.has(account.localId)) throw new Error('Not a fixture account');
    await write(
      'users/' + account.localId,
      fields,
      'currentDocument.exists=true&updateMask.fieldPaths=coffeeShops',
    );
  }

  async dispose() {
    await verifyEmulators();
    const failures = [];
    for (const dispose of this.disposers.reverse()) {
      try {
        await dispose();
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length) throw new AggregateError(failures, 'Emulator cleanup failed');
  }
}
