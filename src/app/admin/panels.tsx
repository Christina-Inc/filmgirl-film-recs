"use client";

import { useActionState, useState, useTransition } from "react";
import {
  clearDismissals,
  importLetterboxdZip,
  importSerializd,
  logWatch,
  regenerate,
  reviewFriendRec,
  setHistoryPublic,
  syncNow,
  type ActionState,
} from "@/app/actions";
import { TitleSearch, type PickedTitle } from "@/components/TitleSearch";

function Status({ state }: { state: ActionState }) {
  if (!state) return null;
  return (
    <p role="status" className={`text-sm ${state.ok ? "text-friend" : "text-accent"}`}>
      {state.message}
    </p>
  );
}

function ButtonAction({ run, label, busy }: { run: () => Promise<ActionState>; label: string; busy: string }) {
  const [state, action, pending] = useActionState<ActionState>(run, null);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <button className="btn-primary" disabled={pending}>
        {pending ? busy : label}
      </button>
      <Status state={state} />
    </form>
  );
}

export function GenerateButton() {
  return <ButtonAction run={regenerate} label="Regenerate picks" busy="Thinking… (up to a minute)" />;
}

export function ClearDismissalsButton() {
  return <ButtonAction run={clearDismissals} label="Start fresh" busy="Clearing…" />;
}

export function SyncButton() {
  return <ButtonAction run={syncNow} label="Sync RSS now" busy="Syncing…" />;
}

export function LetterboxdImport() {
  const [state, action, pending] = useActionState<ActionState, FormData>(importLetterboxdZip, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="file" name="file" accept=".zip,.csv" className="text-sm file:mr-3 file:rounded-full file:border file:border-line file:bg-surface-2 file:px-3 file:py-1.5 file:text-sm" />
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-ghost" disabled={pending}>
          {pending ? "Importing… (large exports take a few minutes)" : "Import export"}
        </button>
        <Status state={state} />
      </div>
    </form>
  );
}

export function SerializdImport() {
  const [state, action, pending] = useActionState<ActionState, FormData>(importSerializd, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        Serializd has no public API, so add shows by uploading a CSV (any columns like Show, Season, Rating, Date, Review)
        or pasting one per line:
      </p>
      <pre className="rounded-lg bg-surface-2 p-3 text-xs">{`Severance (2022) S2 - 4.5 - 2025-03-21
The Bear S3 - 7/10
Slow Horses`}</pre>
      <textarea name="text" rows={4} className="field font-mono text-xs" placeholder="Paste shows here…" />
      <input type="file" name="file" accept=".csv,.txt" className="text-sm file:mr-3 file:rounded-full file:border file:border-line file:bg-surface-2 file:px-3 file:py-1.5 file:text-sm" />
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-ghost" disabled={pending}>
          {pending ? "Importing…" : "Import shows"}
        </button>
        <Status state={state} />
      </div>
    </form>
  );
}

export function ManualLog() {
  const [title, setTitle] = useState<PickedTitle | null>(null);
  const [state, action, pending] = useActionState<ActionState, FormData>(async (prev, form) => {
    const res = await logWatch(prev, form);
    if (res?.ok) setTitle(null);
    return res;
  }, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <TitleSearch value={title} onChange={setTitle} />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <select name="rating" className="field !w-auto" defaultValue="">
          <option value="">No rating</option>
          {[5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5].map((r) => (
            <option key={r} value={r}>
              {"★".repeat(Math.floor(r))}
              {r % 1 ? "½" : ""}
            </option>
          ))}
        </select>
        <input type="date" name="watchedOn" className="field !w-auto" />
        <label className="flex items-center gap-1.5">
          <input type="checkbox" name="liked" /> Liked
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-ghost" disabled={pending || !title}>
          {pending ? "Saving…" : "Log it"}
        </button>
        <Status state={state} />
      </div>
    </form>
  );
}

export function ReviewButtons({ id }: { id: number }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex shrink-0 flex-col gap-1.5">
      <button className="btn-primary !px-3 !py-1 text-xs" disabled={pending} onClick={() => start(() => reviewFriendRec(id, "approved"))}>
        Add
      </button>
      <button className="btn-ghost !px-3 !py-1 text-xs" disabled={pending} onClick={() => start(() => reviewFriendRec(id, "rejected"))}>
        Pass
      </button>
    </div>
  );
}

export function HistoryToggle({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <label className="flex items-start gap-3 text-sm">
      <input
        type="checkbox"
        className="mt-1"
        checked={on}
        disabled={pending}
        onChange={(e) => {
          const v = e.target.checked;
          setOn(v);
          start(() => setHistoryPublic(v));
        }}
      />
      <span>
        <span className="font-medium">Make the diary public</span>
        <span className="block text-muted">Shows your ratings and reviews on /history and title pages. Recommendations are always public.</span>
      </span>
    </label>
  );
}
