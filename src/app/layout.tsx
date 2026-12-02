import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Fraunces, Inter } from "next/font/google";
import { isOwner } from "@/lib/auth";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], axes: ["opsz"] });

export const metadata: Metadata = {
  title: { default: "filmgirl recs", template: "%s · filmgirl recs" },
  description: "What to watch next: picks from my Letterboxd and Serializd history and recommendations from friends.",
};

async function OwnerNav() {
  if (!(await isOwner())) return null;
  return (
    <>
      <Link href="/admin" className="hover:text-accent">
        Admin
      </Link>
    </>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${fraunces.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="border-b border-line">
          <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-4 sm:px-6">
            <Link href="/" className="font-display text-xl font-semibold tracking-tight">
              filmgirl <span className="text-accent">recs</span>
            </Link>
            <div className="ml-auto flex items-center gap-4 whitespace-nowrap text-sm text-muted sm:gap-5">
              <Link href="/" className="hover:text-accent">
                Watch next
              </Link>
              <Link href="/history" className="hover:text-accent">
                Diary
              </Link>
              <Suspense fallback={null}>
                <OwnerNav />
              </Suspense>
              <Link href="/recommend" className="btn-primary !py-1.5">
                Recommend<span className="hidden sm:inline">&nbsp;something</span>
              </Link>
            </div>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
        <footer className="mx-auto w-full max-w-6xl px-4 pb-8 pt-4 text-xs text-muted sm:px-6">
          Film and TV data from{" "}
          <a className="underline" href="https://www.themoviedb.org" target="_blank" rel="noreferrer">
            TMDB
          </a>
          . This product uses the TMDB API but is not endorsed or certified by TMDB.
        </footer>
      </body>
    </html>
  );
}
