'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { useAuth } from '@/context/auth-context';
import { isValidShopId } from '@/lib/coffee/public-menu';
import { loadMenu, MenuError, type ManagedFlavor, type ManagedMenu } from '@/lib/coffee/management';
import FlavorEditor, { type Draft, statusLabels, startDraft, hasChanges } from './FlavorEditor';

function AccountLink({ children }: { children: string }) {
  return (
    <a href="/login" target="_blank" rel="noopener noreferrer">
      {children} ↗
    </a>
  );
}

export default function Management({ shopId }: { shopId: string }) {
  const { loading, user, accountStatus, refreshMe } = useAuth();
  // Keep a draft through reauthentication, but only restore after the same user regains access.
  const [drafts, setDrafts] = useState(new Map<string, Draft>());
  const dirty = Array.from(drafts.values()).some(hasChanges);
  const editorKey = JSON.stringify([user?.uid, shopId]);
  const draft = drafts.get(editorKey) ?? null;

  function setDraft(next: Draft | null) {
    setDrafts((previous) => {
      const updated = new Map(previous);
      if (next) updated.set(editorKey, next);
      else updated.delete(editorKey);
      return updated;
    });
  }
  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  return (
    <main className="coffee-staff">
      <div className="staff-content">
        <header>
          <p className="staff-mark">Coffee shop · Staff</p>
          {user && <AccountLink>Account</AccountLink>}
        </header>
        {!isValidShopId(shopId) ? (
          <p role="alert">Invalid shop link. Check the address.</p>
        ) : loading ? (
          <p role="status">Checking your account…</p>
        ) : accountStatus === 'error' && !user ? (
          <p role="alert">Authentication is unavailable. Reload this page to try again.</p>
        ) : !user ? (
          <section>
            <h1>Manage flavors</h1>
            <p>Sign in with your employee account, then return to this tab.</p>
            {dirty && (
              <p>
                Your draft is here until you leave this page. Sign in with the same account to
                continue.
              </p>
            )}
            <AccountLink>Sign in</AccountLink>
          </section>
        ) : accountStatus === 'error' ? (
          <section>
            <p role="alert">
              We couldn’t check your account. Check your connection or sign in again.
            </p>
            <button onClick={refreshMe}>Try again</button>
          </section>
        ) : (
          <ShopEditor
            key={editorKey}
            user={user}
            shopId={shopId}
            draft={draft}
            setDraft={setDraft}
          />
        )}
      </div>
    </main>
  );
}

function ShopEditor({
  user,
  shopId,
  draft,
  setDraft,
}: {
  user: User;
  shopId: string;
  draft: Draft | null;
  setDraft: React.Dispatch<Draft | null>;
}) {
  const [menu, setMenu] = useState<ManagedMenu | null>(null);
  const [issue, setIssue] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [notice, setNotice] = useState('');
  const opener = useRef<HTMLButtonElement | null>(null);
  const searchControl = useRef<HTMLInputElement>(null);
  const restoreFocus = useRef(false);

  useLayoutEffect(() => {
    if (draft || !restoreFocus.current) return;
    restoreFocus.current = false;
    const trigger = opener.current;
    opener.current = null;
    if (!menu || issue) return;
    if (
      trigger?.isConnected &&
      !trigger.disabled &&
      trigger.getClientRects().length &&
      getComputedStyle(trigger).visibility === 'visible'
    ) {
      trigger.focus();
    } else {
      searchControl.current?.focus();
    }
  }, [draft, menu, issue]);

  useEffect(() => {
    const controller = new AbortController();
    loadMenu(user, shopId, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setMenu(data);
      },
      (error) => {
        if (!controller.signal.aborted) setIssue(error instanceof MenuError ? error.status : 500);
      },
    );
    return () => controller.abort();
  }, [user, shopId, attempt]);

  if (issue)
    return (
      <section>
        <h1>Manage flavors</h1>
        <p role="alert">
          {issue === 401
            ? 'Your session expired. Sign in again, then retry here.'
            : issue === 403
              ? 'This account doesn’t have access to this shop. Ask the owner for access.'
              : issue === 404
                ? 'Shop not found. Check your shop link.'
                : 'We couldn’t load the menu. Check your connection and try again.'}
        </p>
        {draft && <p>Save unconfirmed. Your draft is still in this tab.</p>}
        {(issue === 401 || issue === 403) && <AccountLink>Switch account</AccountLink>}
        <button
          onClick={() => {
            setIssue(null);
            setAttempt(attempt + 1);
          }}
        >
          Try again
        </button>
      </section>
    );
  if (!menu) return <p role="status">Loading flavors…</p>;

  const defaultCategory = category || menu.categories[0]?.id || '';
  function begin(trigger: HTMLButtonElement, flavor?: ManagedFlavor) {
    opener.current = trigger;
    setNotice('');
    setDraft(startDraft(shopId, defaultCategory, flavor));
  }

  function changeDraft(next: Draft | null) {
    if (!next) restoreFocus.current = true;
    setDraft(next);
  }

  function saved(flavor: ManagedFlavor) {
    setMenu((previous) => {
      if (!previous) return previous;
      const flavors = previous.flavors.filter((f) => f.id !== flavor.id).concat(flavor);
      flavors.sort((a, b) => a.sortOrder - b.sortOrder || (a.id < b.id ? -1 : Number(a.id > b.id)));
      return { ...previous, flavors };
    });
    changeDraft(null);
    setNotice(`${flavor.name} saved · ${statusLabels[flavor.status]}`);
  }

  const groups = [...menu.categories, { id: '', label: 'Needs a category' }];
  const visible = menu.flavors.filter(
    (f) =>
      (!category || f.category === category) &&
      f.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <>
      <div className="staff-title">
        <div>
          <h1>{menu.name}</h1>
          <p>Manage flavors</p>
        </div>
        <a href={`/coffee/${shopId}/menu`} target="_blank" rel="noopener noreferrer">
          Customer menu ↗
        </a>
      </div>
      <div className="staff-tools">
        <div className="staff-actions">
          <input
            ref={searchControl}
            aria-label="Search flavors"
            type="search"
            placeholder="Search flavors"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <button
            className="primary"
            disabled={!menu.categories.length}
            onClick={(event) => begin(event.currentTarget)}
          >
            + Add flavor
          </button>
        </div>
        <div className="staff-filters">
          <select
            aria-label="Filter by category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">All categories</option>
            {menu.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <span>
            {visible.length} of {menu.flavors.length} flavors
          </span>
        </div>
        {notice && (
          <p className="staff-notice" role="status">
            {notice}
          </p>
        )}
      </div>
      {!menu.categories.length && (
        <p role="alert">Ask the owner to set up categories before saving flavors.</p>
      )}
      {!menu.flavors.length ? (
        <p>No flavors yet. Add your first flavor to get started.</p>
      ) : !visible.length ? (
        <p>No matching flavors. Try another search or category.</p>
      ) : (
        groups.map((group) => {
          const items = visible.filter((f) =>
            group.id ? f.category === group.id : !menu.categories.some((c) => c.id === f.category),
          );
          if (!items.length) return null;
          return (
            <section key={group.id}>
              <h2>{group.label}</h2>
              {items.map((f) => (
                <button
                  key={f.id}
                  className="staff-row"
                  onClick={(event) => begin(event.currentTarget, f)}
                >
                  <span>
                    {f.name}
                    {f.hasSugarFreeOption && <small>Sugar-free option</small>}
                  </span>
                  <span className={`staff-tag staff-${f.status}`}>{statusLabels[f.status]}</span>
                  <span className="staff-chevron" aria-hidden="true">
                    ›
                  </span>
                </button>
              ))}
            </section>
          );
        })
      )}
      {draft && (
        <FlavorEditor
          draft={draft}
          change={changeDraft}
          user={user}
          categories={menu.categories}
          saved={saved}
          locked={(code) => {
            setMenu(null);
            setIssue(code);
          }}
        />
      )}
    </>
  );
}
