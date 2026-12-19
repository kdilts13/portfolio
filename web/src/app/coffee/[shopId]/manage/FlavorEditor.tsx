import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  MenuError,
  saveFlavor,
  type Details,
  type ManagedFlavor,
  type ManagedMenu,
} from '@/lib/coffee/management';

export const statusLabels = {
  available: 'Available',
  unavailable: 'Out of stock',
  hidden: 'Hidden',
};

export type Draft = {
  shopId: string;
  id: string;
  original?: ManagedFlavor;
  initial: Details;
  values: Details;
};

export function startDraft(shopId: string, category: string, original?: ManagedFlavor): Draft {
  const initial: Details = {
    name: original?.name ?? '',
    category: original?.category ?? category,
    status: original?.status ?? 'hidden',
    hasSugarFreeOption: original?.hasSugarFreeOption ?? false,
  };
  return {
    shopId,
    id: original?.id ?? crypto.randomUUID(),
    original,
    initial,
    values: initial,
  };
}

function changes({ values, initial }: Draft) {
  return Object.fromEntries(
    Object.entries(values).filter(([key, value]) => initial[key as keyof Details] !== value),
  );
}

export function hasChanges(draft: Draft) {
  return Object.keys(changes(draft)).length > 0;
}

type Props = {
  draft: Draft;
  user: User;
  categories: ManagedMenu['categories'];
  change: React.Dispatch<Draft | null>;
  saved: React.Dispatch<ManagedFlavor>;
  locked: React.Dispatch<number>;
};

export default function FlavorEditor({ draft, user, categories, change, saved, locked }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const inFlight = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const values = draft.values;
  const validCategory = categories.some((c) => c.id === values.category);
  const dirty = hasChanges(draft);
  const ready = dirty && validCategory && !!values.name.trim() && values.name.length <= 80;

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  function update(fields: Partial<Details>) {
    change({ ...draft, values: { ...values, ...fields } });
  }

  function cancel() {
    if (!inFlight.current && (!dirty || window.confirm('Discard your unsaved changes?'))) {
      dialog.current?.close();
      change(null);
    }
  }

  async function submit() {
    if (inFlight.current || !ready) return;
    inFlight.current = true;
    setSaving(true);
    setError('');
    try {
      const result = await saveFlavor(
        user,
        draft.shopId,
        draft.id,
        !draft.original,
        draft.original ? changes(draft) : values,
      );
      // Signing out or switching shops unmounts this dialog while the write may still complete.
      if (dialog.current) {
        dialog.current.close();
        saved(result);
      }
    } catch (reason) {
      const code = reason instanceof MenuError ? reason.status : 500;
      if (code === 401 || code === 403) {
        locked(code);
        return;
      }
      setError(
        code === 400
          ? 'Check the name, category and availability, then try again.'
          : code === 404
            ? 'The shop or flavor is missing. Check with the owner before continuing.'
            : code === 409
              ? 'This flavor already exists. Close this draft and refresh to check the saved version.'
              : 'Couldn’t confirm the save. Your changes are here. Check your connection and try again.',
      );
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <dialog
      className="staff-dialog"
      ref={dialog}
      aria-labelledby="editor-title"
      onCancel={(event) => {
        event.preventDefault();
        cancel();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <h2 id="editor-title">{draft.original ? draft.original.name : 'Add flavor'}</h2>
        <fieldset disabled={saving}>
          <fieldset className="staff-status">
            <legend>Availability</legend>
            {(['available', 'unavailable', 'hidden'] as const).map((status) => (
              <label className={`staff-${status}`} key={status}>
                <input
                  type="radio"
                  name="status"
                  checked={values.status === status}
                  onChange={() => update({ status })}
                />
                {statusLabels[status]}
              </label>
            ))}
          </fieldset>
          <p>
            {values.status === 'hidden'
              ? 'Hidden from customers. Staff can still edit it.'
              : values.status === 'unavailable'
                ? 'Customers see this flavor marked out of stock.'
                : 'Customers can see and order this flavor.'}
          </p>
          <label>
            Flavor name
            <input
              type="text"
              value={values.name}
              maxLength={80}
              required
              onChange={(event) => update({ name: event.target.value })}
            />
          </label>
          <label>
            Category
            <select
              value={validCategory ? values.category : ''}
              required
              onChange={(event) => update({ category: event.target.value })}
            >
              {!validCategory && <option value="">Choose a category</option>}
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="staff-check">
            <input
              type="checkbox"
              checked={values.hasSugarFreeOption}
              onChange={(event) => update({ hasSugarFreeOption: event.target.checked })}
            />
            Sugar-free option
          </label>
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div className="staff-actions">
          <button type="button" disabled={saving} onClick={cancel}>
            Cancel
          </button>
          <button className="primary" type="submit" disabled={!ready || saving}>
            {saving ? 'Saving…' : 'Save flavor'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
