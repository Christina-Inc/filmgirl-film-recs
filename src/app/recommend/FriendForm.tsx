"use client";

import { useActionState, useState } from "react";
import { submitFriendRec, type ActionState } from "@/app/actions";
import { TitleSearch, type PickedTitle } from "@/components/TitleSearch";

export function FriendForm() {
  const [title, setTitle] = useState<PickedTitle | null>(null);
  const [state, action, pending] = useActionState<ActionState, FormData>(async (prev, form) => {
    const res = await submitFriendRec(prev, form);
    if (res?.ok) setTitle(null);
    return res;
  }, null);

  return (
    <form action={action} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">What should I watch?</span>
        <TitleSearch value={title} onChange={setTitle} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Your name</span>
        <input name="friendName" required maxLength={60} className="field" placeholder="So I know who to thank" autoComplete="given-name" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">
          Why? <span className="font-normal text-muted">(optional)</span>
        </span>
        <textarea name="note" maxLength={1000} rows={3} className="field" placeholder="The episode 3 cliffhanger. Trust me." />
      </label>
      {/* Honeypot: hidden from people, tempting to bots. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>
          Website <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className="btn-primary" disabled={pending || !title}>
          {pending ? "Sending…" : "Send recommendation"}
        </button>
        {state && (
          <p role="status" className={`text-sm ${state.ok ? "text-friend" : "text-accent"}`}>
            {state.message}
          </p>
        )}
      </div>
      <p className="text-xs text-muted">Your first name and note may appear next to the title on this site.</p>
    </form>
  );
}
