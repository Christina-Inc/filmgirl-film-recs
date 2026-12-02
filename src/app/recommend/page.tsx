import type { Metadata } from "next";
import { FriendForm } from "./FriendForm";

export const metadata: Metadata = { title: "Recommend something" };

export default function RecommendPage() {
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="font-display text-4xl font-semibold tracking-tight">Recommend something</h1>
      <p className="mt-3 text-muted">
        A film or show you think I&apos;d love? Search for it, add your name, and tell me why. I read every one before it
        goes on the list.
      </p>
      <div className="card mt-8 p-6">
        <FriendForm />
      </div>
    </div>
  );
}
