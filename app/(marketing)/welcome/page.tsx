import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  AudioWaveform,
  Gauge,
  Library,
  LockKeyhole,
  Receipt,
  ShieldCheck,
  Users,
} from "lucide-react";
import { HeroVisual } from "@/components/landing/hero-visual";
import { buttonVariants } from "@/components/ui/button";
import { GITHUB_URL } from "@/lib/legal";
import Logo from "@/public/logo.svg";

export const metadata: Metadata = {
  title: { absolute: "Live Voice | Voice cloning with consent built in" },
  description:
    "Clone a voice you have permission to use and generate natural speech in a private team workspace, with usage you can see and limits you control.",
  alternates: { canonical: "/" },
};

const STEPS = [
  {
    title: "Add a sample",
    body: "Record in the browser or upload WAV, MP3, M4A, OGG, FLAC or WebM audio. A clean 10 seconds or more is enough.",
  },
  {
    title: "Confirm permission",
    body: "For every voice you confirm it is yours or that the speaker agreed. We store who confirmed, when, and under which terms.",
  },
  {
    title: "Generate speech",
    body: "Type your text, tune the delivery, and listen. Every generation is saved to your workspace history.",
  },
];

const FEATURES = [
  {
    icon: AudioWaveform,
    title: "Natural voice cloning",
    body: "Zero-shot cloning from a short sample, with controls for temperature, top-p, top-k and repetition.",
  },
  {
    icon: Library,
    title: "Ready-made voices",
    body: "A shared library of system voices to start from, next to the private voices your workspace creates.",
  },
  {
    icon: Users,
    title: "Team workspaces",
    body: "Invite members to one workspace. Owners and admins manage billing and delete voices; members create and generate.",
  },
  {
    icon: LockKeyhole,
    title: "Private by default",
    body: "Your voices are visible only to your workspace. Uploads are checked by their contents, not their file name, before they are stored.",
  },
  {
    icon: Receipt,
    title: "Pay for what you use",
    body: "A subscription with usage metered per character through Polar, and a billing portal for your invoices.",
  },
  {
    icon: Gauge,
    title: "Limits that protect you",
    body: "Per-workspace rate limits and daily character caps keep a mistake or a leaked account from running up a bill.",
  },
];

const linkClass =
  "underline underline-offset-4 hover:text-foreground transition-colors";

export default function WelcomePage() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[40rem] opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(to right, var(--foreground) 1px, transparent 1px), linear-gradient(to bottom, var(--foreground) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage:
            "radial-gradient(ellipse at 50% 0%, black 25%, transparent 75%)",
        }}
      />

      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <Link href="/" className="flex items-center gap-2.5">
          <Image src={Logo} alt="" width={28} height={28} className="size-7" />
          <span className="text-base font-semibold tracking-tight">
            Live Voice
          </span>
        </Link>

        <nav className="flex items-center gap-2" aria-label="Account">
          <Link
            href="/sign-in"
            className={buttonVariants({ variant: "ghost", size: "lg" })}
          >
            Sign in
          </Link>
          <Link href="/sign-up" className={buttonVariants({ size: "lg" })}>
            Get started
          </Link>
        </nav>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid w-full max-w-6xl items-center gap-14 px-6 pb-20 pt-12 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
          <div className="space-y-7">
            <p className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
              <ShieldCheck className="size-3.5 text-primary-text" aria-hidden />
              Voice cloning with consent built in
            </p>

            <h1 className="text-balance text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Speech in any voice you have permission to use.
            </h1>

            <p className="max-w-xl text-pretty text-lg leading-relaxed text-muted-foreground">
              Upload or record a short sample, confirm permission, and generate
              natural speech from a private team workspace, with usage you can
              see and limits you control.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/sign-up"
                className={buttonVariants({
                  size: "lg",
                  className: "h-11 px-5 text-base",
                })}
              >
                Create your workspace
                <ArrowRight className="size-4" aria-hidden />
              </Link>
              <a
                href="#how-it-works"
                className={buttonVariants({
                  variant: "outline",
                  size: "lg",
                  className: "h-11 px-5 text-base",
                })}
              >
                How it works
              </a>
            </div>

            <p className="text-sm text-muted-foreground">
              Creating voices and generating speech needs a subscription.
            </p>
          </div>

          <HeroVisual />
        </section>

        <section
          id="how-it-works"
          className="scroll-mt-8 border-y bg-muted/30"
        >
          <div className="mx-auto w-full max-w-6xl px-6 py-20">
            <div className="max-w-2xl space-y-3">
              <h2 className="text-3xl font-semibold tracking-tight">
                From sample to speech in three steps
              </h2>
              <p className="text-muted-foreground">
                Consent is a step in the flow, not a footnote.
              </p>
            </div>

            <ol className="mt-12 grid gap-6 md:grid-cols-3">
              {STEPS.map(({ title, body }, i) => (
                <li
                  key={title}
                  className="rounded-2xl border bg-card p-6 shadow-xs"
                >
                  <span className="flex size-9 items-center justify-center rounded-full bg-primary/10 font-mono text-sm font-semibold text-primary-text">
                    {i + 1}
                  </span>
                  <h3 className="mt-5 text-lg font-semibold tracking-tight">
                    {title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {body}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-6 py-20">
          <div className="max-w-2xl space-y-3">
            <h2 className="text-3xl font-semibold tracking-tight">
              Built for teams that ship voice
            </h2>
            <p className="text-muted-foreground">
              The pieces around the model matter as much as the model.
            </p>
          </div>

          <ul className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border bg-primary/10">
                  <Icon className="size-5 text-primary-text" aria-hidden />
                </span>
                <div>
                  <h3 className="font-medium">{title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {body}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto w-full max-w-6xl px-6 pb-20">
          <div className="rounded-3xl border bg-card p-8 sm:p-12">
            <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-center">
              <div className="max-w-2xl space-y-3">
                <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                  A voice is personal. We treat it that way.
                </h2>
                <p className="leading-relaxed text-muted-foreground">
                  You can only clone a voice you own or have explicit
                  permission to use, and impersonation, fraud and harassment are
                  against the rules. Read the{" "}
                  <Link href="/terms" className={linkClass}>
                    Terms
                  </Link>{" "}
                  and{" "}
                  <Link href="/privacy" className={linkClass}>
                    Privacy Policy
                  </Link>{" "}
                  to see exactly what we collect and who handles it.
                </p>
              </div>

              <Link
                href="/sign-up"
                className={buttonVariants({
                  size: "lg",
                  className: "h-11 px-5 text-base",
                })}
              >
                Get started
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-6 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            Live Voice is a portfolio project, built with Next.js, tRPC,
            Postgres and Chatterbox.
          </p>
          <nav aria-label="Footer" className="flex gap-6">
            <Link href="/terms" className={linkClass}>
              Terms
            </Link>
            <Link href="/privacy" className={linkClass}>
              Privacy
            </Link>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className={linkClass}
            >
              Source on GitHub
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
