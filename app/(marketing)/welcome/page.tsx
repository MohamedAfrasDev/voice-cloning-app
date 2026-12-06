import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, Minus, Plus } from "lucide-react";
import { Architecture } from "@/components/landing/architecture";
import { StudioPreview } from "@/components/landing/studio-preview";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { sliders } from "@/app/(dashboard)/text-to-speech/data/sliders";
import { CONTACT_URL, GITHUB_URL, LEGAL_VERSION } from "@/lib/legal";
import {
  MAX_CUSTOM_VOICES_PER_ORG,
  MAX_ORGANIZATIONS_PER_USER,
  RATE_LIMITS,
} from "@/lib/limits";
import Logo from "@/public/logo.svg";

export const metadata: Metadata = {
  title: { absolute: "Live Voice | Voice cloning with consent built in" },
  description:
    "Clone a voice you have permission to use and generate natural speech in a private team workspace, with usage you can see and limits you control.",
  alternates: { canonical: "/" },
};

const FORMATS = ["WAV", "MP3", "M4A", "OGG", "FLAC", "WebM"];

const FACTS = [
  { value: "10 s", label: "of clean audio is enough to clone a voice" },
  {
    value: String(FORMATS.length),
    label: "audio formats, recorded or uploaded",
  },
  {
    value: `${RATE_LIMITS.generationRequests.limit} / min`,
    label: "generations per workspace",
  },
  {
    value: RATE_LIMITS.generationCharacters.limit.toLocaleString("en-US"),
    label: "characters per workspace, per day",
  },
];

const LIMITS = [
  [
    `${RATE_LIMITS.generationRequests.limit} generations`,
    "per workspace, per minute",
  ],
  [
    `${RATE_LIMITS.generationCharacters.limit.toLocaleString("en-US")} characters`,
    "per workspace, per day",
  ],
  [`${RATE_LIMITS.voiceCreations.limit} new voices`, "per workspace, per hour"],
  [`${MAX_CUSTOM_VOICES_PER_ORG} custom voices`, "in a workspace library"],
  [`${MAX_ORGANIZATIONS_PER_USER} workspaces`, "per account"],
];

const ROLES = [
  {
    action: "Create voices and generate speech",
    member: true,
    admin: true,
    owner: true,
  },
  { action: "Delete voices", member: false, admin: true, owner: true },
  {
    action: "Manage billing and invoices",
    member: false,
    admin: true,
    owner: true,
  },
];

const STACK = [
  ["Next.js 16", "App Router, streaming server components"],
  ["tRPC 11", "Typed API from the database to the button"],
  ["Postgres, Prisma 7", "Workspaces, voices and generation history"],
  ["Better Auth", "Email verification, roles, per-workspace access"],
  ["Cloudflare R2", "Voice samples and generated audio"],
  ["Polar", "Subscriptions with usage metered per character"],
  ["Chatterbox on Modal", "The speech model, on a GPU"],
  ["Playwright, Sentry", "End-to-end tests in CI, errors in production"],
];

const FAQ = [
  {
    q: "Whose voice can I clone?",
    a: "Your own, or one where the speaker has given explicit permission. Every voice needs a confirmation before it is created, and impersonation, fraud and harassment are against the Terms.",
  },
  {
    q: "What kind of audio works best?",
    a: `Record in the browser or upload ${FORMATS.join(", ")}. A clean sample of 10 seconds or more, with little background noise and one speaker, gives the best result.`,
  },
  {
    q: "How does billing work?",
    a: "A subscription, with usage metered per character through Polar. Owners and admins can open the billing portal for invoices and changes.",
  },
  {
    q: "Who can see my voices and audio?",
    a: "Only members of your workspace. Uploads are checked by their contents before they are stored, and each workspace's audio is kept apart from the others.",
  },
  {
    q: "Can I delete what I have created?",
    a: "Yes. You can delete a generation, a voice, a whole workspace or your account, and the stored audio goes with it.",
  },
  {
    q: "Is this a real product?",
    a: "It is a portfolio project, built end to end and open source. The code, tests and architecture notes are on GitHub.",
  },
];

const linkClass =
  "underline underline-offset-4 hover:text-foreground transition-colors";

const eyebrow =
  "font-mono text-xs font-medium uppercase tracking-wider text-primary-text";

export default function WelcomePage() {
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <Image
              src={Logo}
              alt=""
              width={28}
              height={28}
              className="size-7"
            />
            <span className="hidden whitespace-nowrap text-base font-semibold tracking-tight min-[420px]:inline">
              Live Voice
            </span>
          </Link>

          <nav
            aria-label="Sections"
            className="hidden items-center gap-7 text-sm text-muted-foreground md:flex"
          >
            <a href="#how-it-works" className="hover:text-foreground">
              How it works
            </a>
            <a href="#features" className="hover:text-foreground">
              Features
            </a>
            <a href="#architecture" className="hover:text-foreground">
              Architecture
            </a>
            <a href="#stack" className="hover:text-foreground">
              Under the hood
            </a>
            <a href="#faq" className="hover:text-foreground">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle className="mr-1" />
            <span className="hidden sm:block">
              <Link
                href="/sign-in"
                className={buttonVariants({ variant: "ghost" })}
              >
                Sign in
              </Link>
            </span>
            <Link href="/sign-up" className={buttonVariants()}>
              Get started
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-6 pb-16 pt-14 lg:grid-cols-[1fr_1.05fr] lg:gap-10 lg:pt-24">
          <div>
            <p className={eyebrow}>Voice cloning · Team workspaces</p>
            <h1 className="mt-5 text-balance text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              Speech in any voice you have permission to use.
            </h1>
            <p className="mt-6 max-w-lg text-pretty text-lg leading-relaxed text-muted-foreground">
              Record or upload a short sample, confirm permission once, and
              generate natural speech from a private workspace your whole team
              can share.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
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
                See how it works
              </a>
            </div>

            <ul className="mt-8 flex flex-col gap-2 text-sm text-muted-foreground sm:flex-row sm:flex-wrap sm:gap-x-6">
              {[
                "Consent stored with every voice",
                "Private to your workspace",
                "Usage metered per character",
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <Check className="size-4 text-success" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:justify-self-end">
            <StudioPreview />
          </div>
        </section>

        {/* Facts */}
        <section aria-label="At a glance" className="border-y">
          <dl className="mx-auto grid w-full max-w-6xl grid-cols-2 lg:grid-cols-4">
            {FACTS.map(({ value, label }, i) => (
              <div
                key={label}
                className={`px-6 py-8 ${i % 2 === 1 ? "border-l" : ""} ${i > 1 ? "border-t lg:border-t-0" : ""} ${i > 0 ? "lg:border-l" : ""}`}
              >
                <dt className="font-mono text-3xl font-semibold tracking-tight sm:text-4xl">
                  {value}
                </dt>
                <dd className="mt-2 max-w-48 text-sm text-muted-foreground">
                  {label}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {/* How it works */}
        <section
          id="how-it-works"
          className="mx-auto grid w-full max-w-6xl scroll-mt-20 gap-12 px-6 py-24 lg:grid-cols-[0.8fr_1.2fr]"
        >
          <div className="lg:sticky lg:top-28 lg:self-start">
            <p className={eyebrow}>How it works</p>
            <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              Consent is a step in the flow, not a footnote.
            </h2>
            <p className="mt-4 max-w-md text-muted-foreground">
              Three steps from a sample to speech. The permission step
              can&apos;t be skipped, and what you confirmed is kept with the
              voice.
            </p>
          </div>

          <ol className="space-y-12 border-l pl-8 sm:pl-10">
            <li className="relative">
              <Step n="1" title="Add a sample">
                Record in your browser or upload a file. A clean 10 seconds or
                more is enough.
              </Step>
              <div className="mt-4 flex flex-wrap gap-2">
                {FORMATS.map((f) => (
                  <span
                    key={f}
                    className="rounded-md border bg-card px-2 py-1 font-mono text-xs text-muted-foreground"
                  >
                    .{f.toLowerCase()}
                  </span>
                ))}
              </div>
            </li>

            <li className="relative">
              <Step n="2" title="Confirm permission">
                For every voice you confirm it is yours, or that the speaker
                agreed. We store who confirmed, when, and under which terms.
              </Step>
              <div className="mt-4 overflow-hidden rounded-lg border bg-card font-mono text-xs">
                {[
                  ["voice", "Studio narrator"],
                  ["confirmed_by", "you@your-team.com"],
                  ["confirmed_at", "2026-12-03 09:41 UTC"],
                  ["terms_version", LEGAL_VERSION],
                ].map(([key, value]) => (
                  <div
                    key={key}
                    className="flex justify-between gap-4 border-b px-4 py-2 last:border-b-0"
                  >
                    <span className="text-muted-foreground">{key}</span>
                    <span>{value}</span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                An example of what is kept with each voice.
              </p>
            </li>

            <li className="relative">
              <Step n="3" title="Generate speech">
                Type your text, tune the delivery, and listen. Every generation
                is saved to your workspace history, ready to replay or download.
              </Step>
            </li>
          </ol>
        </section>

        {/* Features */}
        <section
          id="features"
          className="border-t bg-muted/30 py-24"
          aria-labelledby="features-title"
        >
          <div className="mx-auto w-full max-w-6xl scroll-mt-20 px-6">
            <p className={eyebrow}>Features</p>
            <h2
              id="features-title"
              className="mt-4 max-w-2xl text-balance text-3xl font-semibold tracking-tight sm:text-4xl"
            >
              The parts around the model matter as much as the model.
            </h2>

            <div className="mt-12 grid gap-4 lg:grid-cols-6">
              {/* Voice controls */}
              <Card className="lg:col-span-4">
                <CardTitle>Four controls for how it sounds</CardTitle>
                <CardText>
                  Zero-shot cloning from a short sample, then shape the delivery
                  without learning model jargon.
                </CardText>
                <div className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2">
                  {sliders.map((s) => (
                    <div key={s.id}>
                      <div className="flex items-baseline justify-between">
                        <span className="text-sm font-medium">{s.label}</span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {s.defaultValue}
                        </span>
                      </div>
                      <div className="relative mt-2 h-1 rounded-full bg-muted">
                        <span
                          className="absolute inset-y-0 left-0 rounded-full bg-primary"
                          style={{
                            width: `${((s.defaultValue - s.min) / (s.max - s.min)) * 100}%`,
                          }}
                        />
                      </div>
                      <div className="mt-1.5 flex justify-between text-xs text-muted-foreground">
                        <span>{s.leftLabel}</span>
                        <span>{s.rightLabel}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Billing */}
              <Card className="lg:col-span-2">
                <CardTitle>Pay for what you use</CardTitle>
                <CardText>
                  A subscription with usage metered per character through Polar,
                  and a billing portal for invoices.
                </CardText>
                <div className="mt-6 space-y-2" aria-hidden>
                  <div className="flex justify-between font-mono text-xs text-muted-foreground">
                    <span>Characters this month</span>
                    <span>example</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full w-[38%] rounded-full bg-primary" />
                  </div>
                </div>
              </Card>

              {/* Roles */}
              <Card className="lg:col-span-3">
                <CardTitle>Roles that match how teams work</CardTitle>
                <CardText>
                  Invite members to one workspace. Everyone creates and
                  generates; owners and admins handle the rest.
                </CardText>
                <div className="mt-6 overflow-x-auto">
                  <table className="w-full min-w-80 text-sm">
                    <thead>
                      <tr className="text-left text-xs text-muted-foreground">
                        <th className="pb-2 font-medium">
                          <span className="sr-only">Action</span>
                        </th>
                        {["Member", "Admin", "Owner"].map((r) => (
                          <th key={r} className="pb-2 text-center font-medium">
                            {r}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {ROLES.map(({ action, member, admin, owner }) => (
                        <tr key={action} className="border-t">
                          <td className="py-2.5 pr-3">{action}</td>
                          {[member, admin, owner].map((allowed, i) => (
                            <td key={i} className="py-2.5 text-center">
                              {allowed ? (
                                <Check
                                  className="mx-auto size-4 text-success"
                                  aria-label="Allowed"
                                />
                              ) : (
                                <Minus
                                  className="mx-auto size-4 text-muted-foreground"
                                  aria-label="Not allowed"
                                />
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Limits */}
              <Card className="lg:col-span-3">
                <CardTitle>Limits that protect you</CardTitle>
                <CardText>
                  Per-workspace limits keep a mistake or a leaked account from
                  running up a bill.
                </CardText>
                <dl className="mt-6 divide-y border-y">
                  {LIMITS.map(([value, label]) => (
                    <div
                      key={value}
                      className="flex items-baseline justify-between gap-4 py-2.5"
                    >
                      <dt className="font-mono text-sm">{value}</dt>
                      <dd className="text-sm text-muted-foreground">{label}</dd>
                    </div>
                  ))}
                </dl>
              </Card>

              {/* Privacy */}
              <Card className="lg:col-span-3">
                <CardTitle>Private by default</CardTitle>
                <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
                  {[
                    "Voices and audio are visible only to your workspace.",
                    "Uploads are checked by their contents, not their file name, before they are stored.",
                    "Deleting a voice, workspace or account removes its stored audio.",
                  ].map((item) => (
                    <li key={item} className="flex gap-3">
                      <Check
                        className="mt-0.5 size-4 shrink-0 text-success"
                        aria-hidden
                      />
                      {item}
                    </li>
                  ))}
                </ul>
              </Card>

              {/* Library */}
              <Card className="lg:col-span-3">
                <CardTitle>Built-in voices and your own</CardTitle>
                <CardText>
                  Start from the shared library, and keep the voices your team
                  creates in a library of their own.
                </CardText>
                <div className="mt-6 grid gap-3 sm:grid-cols-2" aria-hidden>
                  {[
                    ["Team voices", "Created by your workspace"],
                    ["Built-in voices", "Ready to use"],
                  ].map(([title, sub]) => (
                    <div
                      key={title}
                      className="rounded-lg border bg-background p-3"
                    >
                      <div className="flex -space-x-1.5">
                        {[
                          "bg-primary/80",
                          "bg-success/70",
                          "bg-warning/70",
                        ].map((c) => (
                          <span
                            key={c}
                            className={`size-6 rounded-full border-2 border-background ${c}`}
                          />
                        ))}
                      </div>
                      <p className="mt-3 text-sm font-medium">{title}</p>
                      <p className="text-xs text-muted-foreground">{sub}</p>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        </section>

        <Architecture />

        {/* Stack */}
        <section
          id="stack"
          className="mx-auto w-full max-w-6xl scroll-mt-20 px-6 py-24"
        >
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className={eyebrow}>Under the hood</p>
              <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
                Built end to end, and open source.
              </h2>
            </div>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ variant: "outline", size: "lg" })}
            >
              Read the source
              <ArrowUpRight className="size-4" aria-hidden />
            </a>
          </div>

          <dl className="mt-12 grid border-l border-t sm:grid-cols-2 lg:grid-cols-4">
            {STACK.map(([name, role]) => (
              <div key={name} className="border-b border-r p-5">
                <dt className="font-medium">{name}</dt>
                <dd className="mt-1.5 text-sm text-muted-foreground">{role}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* FAQ */}
        <section
          id="faq"
          className="mx-auto grid w-full max-w-6xl scroll-mt-20 gap-12 border-t px-6 py-24 lg:grid-cols-[0.8fr_1.2fr]"
        >
          <div>
            <p className={eyebrow}>FAQ</p>
            <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              Questions people ask first.
            </h2>
            <p className="mt-4 text-muted-foreground">
              Something else?{" "}
              <a
                href={CONTACT_URL}
                target="_blank"
                rel="noreferrer"
                className={linkClass}
              >
                Open an issue
              </a>
              .
            </p>
          </div>

          <div className="divide-y border-y">
            {FAQ.map(({ q, a }) => (
              <details key={q} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                  {q}
                  <Plus
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-45"
                    aria-hidden
                  />
                </summary>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
                  {a}
                </p>
              </details>
            ))}
          </div>
        </section>

        {/* Closing */}
        <section className="mx-auto w-full max-w-6xl px-6 pb-24">
          <div className="rounded-2xl bg-foreground p-8 text-background sm:p-12">
            <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
              <div className="max-w-2xl">
                <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
                  Start with a sample.
                </h2>
                <p className="mt-4 leading-relaxed text-background/70">
                  A voice is personal, so we treat it that way. Read the{" "}
                  <Link href="/terms" className="underline underline-offset-4">
                    Terms
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/privacy"
                    className="underline underline-offset-4"
                  >
                    Privacy Policy
                  </Link>{" "}
                  to see what we collect and who handles it.
                </p>
              </div>
              <Link
                href="/sign-up"
                className={buttonVariants({
                  size: "lg",
                  className:
                    "h-11 bg-background px-5 text-base text-foreground hover:bg-background/90",
                })}
              >
                Create your workspace
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-6 py-12 text-sm sm:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <Image
                src={Logo}
                alt=""
                width={24}
                height={24}
                className="size-6"
              />
              <span className="font-semibold tracking-tight">Live Voice</span>
            </div>
            <p className="max-w-xs text-muted-foreground">
              A portfolio project: voice cloning with consent built in.
            </p>
          </div>

          <FooterColumn title="Product">
            <a href="#how-it-works" className={linkClass}>
              How it works
            </a>
            <a href="#features" className={linkClass}>
              Features
            </a>
            <a href="#faq" className={linkClass}>
              FAQ
            </a>
          </FooterColumn>

          <FooterColumn title="Legal">
            <Link href="/terms" className={linkClass}>
              Terms
            </Link>
            <Link href="/privacy" className={linkClass}>
              Privacy
            </Link>
          </FooterColumn>

          <FooterColumn title="Project">
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className={linkClass}
            >
              Source on GitHub
            </a>
            <a
              href={CONTACT_URL}
              target="_blank"
              rel="noreferrer"
              className={linkClass}
            >
              Contact
            </a>
          </FooterColumn>
        </div>
        <div className="border-t flex justify-between items-center">
          <p className="mx-auto w-full max-w-6xl px-6 py-5 text-sm text-muted-foreground">
            Built with Next.js, tRPC, Postgres and Chatterbox.
          </p>

          <span className="px-5 text-sm">
            Architected by{" "}
            <a
              href="https://afras.dev"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary"
            >
              Mohamed Afras
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}

function Step({
  n,
  title,
  children,
}: {
  n: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <span className="absolute -left-[3.25rem] top-0 flex size-9 items-center justify-center rounded-full border bg-background font-mono text-sm font-semibold sm:-left-[3.75rem]">
        {n}
      </span>
      <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
      <p className="mt-2 max-w-lg leading-relaxed text-muted-foreground">
        {children}
      </p>
    </>
  );
}

function Card({
  className = "",
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`rounded-xl border bg-card p-6 sm:p-7 ${className}`}>
      {children}
    </div>
  );
}

function CardTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-lg font-semibold tracking-tight">{children}</h3>;
}

function CardText({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
      {children}
    </p>
  );
}

function FooterColumn({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3">
      <p className="font-medium">{title}</p>
      <div className="flex flex-col items-start gap-2 text-muted-foreground">
        {children}
      </div>
    </div>
  );
}
