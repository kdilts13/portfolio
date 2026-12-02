'use client';

import { useRef, useState } from 'react';
import { useAuth } from '@/context/auth-context';
import { apiFetch } from '@/lib/api';

type Result = { status: number | null; message: string } | null;

// Temporary local integration client. Remove with the test route.
export default function CoffeePreviewTestClient() {
  const { user } = useAuth();
  const inFlight = useRef(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result>(null);

  async function checkBackend() {
    if (inFlight.current || !user) return;
    inFlight.current = true;
    setLoading(true);
    setResult(null);
    try {
      const response = await apiFetch('/app-api/coffee-preview-test', user, { cache: 'no-store' });
      let message = response.ok ? 'Request succeeded.' : 'Request was denied or failed.';
      try {
        const body: unknown = await response.json();
        if (
          typeof body === 'object' &&
          body !== null &&
          typeof (body as Record<string, unknown>).message === 'string'
        ) {
          message = (body as Record<string, string>).message;
        }
      } catch {
        // Some error responses have no JSON body.
      }
      setResult({ status: response.status, message });
    } catch {
      setResult({ status: null, message: 'Could not reach the API.' });
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }

  return (
    <main className="min-h-[60vh] px-4 py-10 flex items-center justify-center">
      <section className="card w-full max-w-lg space-y-4">
        <h1 className="text-2xl font-semibold text-foreground">Temporary permission test</h1>
        <p className="text-sm text-body">Frontend authorization succeeded.</p>
        <button
          type="button"
          className="btn-primary disabled:cursor-wait disabled:opacity-60"
          onClick={checkBackend}
          disabled={loading || !user}
        >
          {loading ? 'Checking API…' : 'Check protected API'}
        </button>
        {result && (
          <p role="status" className="text-sm text-body">
            HTTP {result.status ?? 'unavailable'}: {result.message}
          </p>
        )}
      </section>
    </main>
  );
}
