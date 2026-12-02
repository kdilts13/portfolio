'use client';

import { useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/auth-context';

export type RequirePermissionProps = {
  permission: string;
  children: ReactNode;
};

// Presentation guard only. Server components may execute before this renders;
// protected APIs and data stores must enforce permissions independently.
export function RequirePermission({ permission, children }: RequirePermissionProps) {
  const { user, loading, accountStatus, hasPermission, refreshMe } = useAuth();
  const refreshing = useRef(false);
  const [retrying, setRetrying] = useState(false);

  async function retry() {
    if (refreshing.current) return;
    refreshing.current = true;
    setRetrying(true);
    try {
      await refreshMe();
    } finally {
      refreshing.current = false;
      setRetrying(false);
    }
  }

  if (loading || (user && accountStatus === 'loading')) {
    return <StatePanel title="Checking access" message="Loading your account…" status />;
  }

  if (!user && accountStatus === 'idle') {
    return (
      <StatePanel title="Sign in required" message="Sign in to access this feature.">
        <Link href="/login" className="btn-primary">
          Sign in
        </Link>
      </StatePanel>
    );
  }

  if (user && accountStatus === 'ready' && hasPermission(permission)) {
    return <>{children}</>;
  }

  if (user && accountStatus === 'ready') {
    return (
      <StatePanel
        title="Access denied"
        message="This account does not have access to this feature."
      >
        <Link href="/" className="btn-outline">
          Back to home
        </Link>
        <RetryButton onClick={retry} disabled={retrying}>
          Refresh access
        </RetryButton>
      </StatePanel>
    );
  }

  return (
    <StatePanel
      title="Access unavailable"
      message="We could not verify access for this account. Please try again."
      status
    >
      {user && (
        <RetryButton onClick={retry} disabled={retrying}>
          Try again
        </RetryButton>
      )}
    </StatePanel>
  );
}

function RetryButton({
  children,
  onClick,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      className="btn-primary disabled:cursor-wait disabled:opacity-60"
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

function StatePanel({
  title,
  message,
  status = false,
  children,
}: {
  title: string;
  message: string;
  status?: boolean;
  children?: ReactNode;
}) {
  return (
    <main className="min-h-[60vh] px-4 py-10 flex items-center justify-center">
      <section className="card w-full max-w-md space-y-4" aria-labelledby="permission-state-title">
        <h1 id="permission-state-title" className="text-2xl font-semibold text-foreground">
          {title}
        </h1>
        <p className="text-sm text-body" role={status ? 'status' : undefined}>
          {message}
        </p>
        {children && <div className="flex flex-wrap gap-3">{children}</div>}
      </section>
    </main>
  );
}
