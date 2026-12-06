import { RATE_LIMITS } from "@/lib/limits";

// The landing page's architecture section: the system at a glance, then the
// full path of the three things that matter (generating speech, cloning a
// voice, and the work that happens on a schedule). Static, so it ships no
// client code.

const eyebrow =
  "font-mono text-xs font-medium uppercase tracking-wider text-primary-text";

type Actor =
  "Browser" | "App" | "Postgres" | "R2" | "Modal" | "Polar" | "Scheduler";

type Step = { actor: Actor; title: string; body: string };

const GENERATE: { phase: string; steps: Step[] }[] = [
  {
    phase: "In the request",
    steps: [
      {
        actor: "Browser",
        title: "You press Generate",
        body: "The text, the voice and the style sliders go to the app over tRPC.",
      },
      {
        actor: "App",
        title: "Who you are, and where",
        body: "The session is checked, then your membership in the active workspace is re-checked in the database, because a session can outlive a removed member.",
      },
      {
        actor: "Postgres",
        title: "Cheapest limits first",
        body: `A per-workspace request limit (${RATE_LIMITS.generationRequests.limit} a minute) is counted with one atomic SQL upsert, so a flood stops before it reaches anything that costs money.`,
      },
      {
        actor: "Polar",
        title: "Subscription gate, failing closed",
        body: "An active subscription is confirmed. If Polar can't be reached the request is refused, never waved through.",
      },
      {
        actor: "Postgres",
        title: "Quotas, then a saved job",
        body: "The voice is looked up (built-in, or owned by this workspace), the daily character quota and the site-wide cap are counted, and a PENDING generation is stored. Its id comes straight back.",
      },
    ],
  },
  {
    phase: "After the response",
    steps: [
      {
        actor: "App",
        title: "One worker claims the job",
        body: "PENDING becomes PROCESSING in a single conditional update, so the job can never run twice.",
      },
      {
        actor: "Modal",
        title: "The model speaks",
        body: "Chatterbox renders the audio on a GPU, cloning from the voice sample read out of storage. The call carries a secret key and a timeout.",
      },
      {
        actor: "R2",
        title: "Audio is stored under the workspace",
        body: "The file lands under that workspace's own prefix, so deleting a workspace can remove everything it owns.",
      },
      {
        actor: "Polar",
        title: "Usage is billed once",
        body: "The generation is marked COMPLETED and one usage event, keyed by the generation id, goes to Polar. If it fails it is saved and replayed, never lost and never doubled.",
      },
    ],
  },
  {
    phase: "Back in the browser",
    steps: [
      {
        actor: "Browser",
        title: "The page catches up",
        body: "It checks the generation every second and a half. The “generating” state turns into the player in place, with no reload.",
      },
      {
        actor: "R2",
        title: "Playback is checked every time",
        body: "Audio is served through a route that re-checks the workspace and sets headers that stop the browser guessing the file type. There are no public links to a file.",
      },
    ],
  },
];

// Each group continues the numbering of the one before it.
const GENERATE_START = GENERATE.map(
  (_, i) =>
    1 + GENERATE.slice(0, i).reduce((total, g) => total + g.steps.length, 0),
);

const CLONE: Step[] = [
  {
    actor: "Browser",
    title: "Record or pick a file, and confirm permission",
    body: "In-browser recording or an upload, with a required confirmation that the voice is yours or that you have the speaker's permission.",
  },
  {
    actor: "App",
    title: "A one-time upload address",
    body: "After the membership and creation limits pass, the app signs a storage URL that only accepts a file of the exact declared size.",
  },
  {
    actor: "R2",
    title: "The file goes straight to storage",
    body: "The browser sends the sample directly to R2. It never passes through the app server.",
  },
  {
    actor: "App",
    title: "Trust the bytes, not the label",
    body: "The app reads the object back, works out the format from its contents rather than the claimed type, and checks it is at least 10 seconds long.",
  },
  {
    actor: "Postgres",
    title: "Consent is recorded with the voice",
    body: "Who confirmed, when, and which version of the terms are stored in the same record as the voice.",
  },
  {
    actor: "R2",
    title: "Moved into the workspace, or rolled back",
    body: "The sample is stored under the workspace's prefix. If any later step fails, the stored file and the record are both removed.",
  },
];

const BACKGROUND: {
  when: string;
  actor: Actor;
  title: string;
  body: string;
}[] = [
  {
    when: "Every 30 minutes",
    actor: "Scheduler",
    title: "Replay billing, end stuck jobs",
    body: "A GitHub Actions workflow calls a secret-protected endpoint. It resends usage events Polar missed, and fails any generation still unfinished after 10 minutes, giving its quota back.",
  },
  {
    when: "Every day",
    actor: "Scheduler",
    title: "Retention",
    body: "Generations and their audio are removed after 90 days, activity entries after 12 months, and expired sessions and sign-in codes are cleared.",
  },
  {
    when: "Always",
    actor: "App",
    title: "Watched without watching you",
    body: "Errors reach Sentry with bodies, cookies and query strings stripped. Sensitive actions are written to an append-only activity log, and a public health check backs the uptime monitor.",
  },
];

const actorStyle: Record<Actor, string> = {
  Browser: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  App: "bg-primary/10 text-primary-text",
  Postgres: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  R2: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  Modal: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  Polar: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
  Scheduler: "bg-muted text-muted-foreground",
};

function ActorTag({ actor }: { actor: Actor }) {
  return (
    <span
      className={`inline-flex rounded px-1.5 py-0.5 font-mono text-[11px] font-medium ${actorStyle[actor]}`}
    >
      {actor}
    </span>
  );
}

function Timeline({ steps, start = 1 }: { steps: Step[]; start?: number }) {
  return (
    <ol className="space-y-6 border-l pl-6">
      {steps.map((step, i) => (
        <li key={step.title} className="relative">
          <span
            aria-hidden
            className="absolute -left-[37px] flex size-6 items-center justify-center rounded-full border bg-background font-mono text-xs text-muted-foreground"
          >
            {start + i}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <ActorTag actor={step.actor} />
            <h4 className="font-medium">{step.title}</h4>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            {step.body}
          </p>
        </li>
      ))}
    </ol>
  );
}

function Node({
  x,
  y,
  w,
  h,
  title,
  sub,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  sub?: string;
}) {
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={10}
        className="fill-card stroke-border"
        strokeWidth={1.5}
      />
      <text
        x={x + w / 2}
        y={y + (sub ? h / 2 - 3 : h / 2 + 5)}
        textAnchor="middle"
        className="fill-foreground text-[14px] font-medium"
      >
        {title}
      </text>
      {sub && (
        <text
          x={x + w / 2}
          y={y + h / 2 + 15}
          textAnchor="middle"
          className="fill-muted-foreground text-[11px]"
        >
          {sub}
        </text>
      )}
    </g>
  );
}

function Label({ x, y, children }: { x: number; y: number; children: string }) {
  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      className="fill-muted-foreground text-[11px]"
    >
      {children}
    </text>
  );
}

function Diagram() {
  const line = "stroke-muted-foreground";
  return (
    <svg
      viewBox="0 0 960 450"
      role="img"
      aria-label="System diagram. The browser talks to the Next.js app over tRPC and sends voice samples straight to Cloudflare R2. The app uses Postgres, R2, the Modal speech model and Polar billing, sends email through Resend and errors to Sentry. A GitHub Actions schedule calls the app's cron endpoints."
      className="h-auto w-full min-w-[760px]"
    >
      <defs>
        <marker
          id="arrow"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M0 0 L10 5 L0 10 z" className="fill-muted-foreground" />
        </marker>
      </defs>

      {/* Browser to R2, straight past the app */}
      <path
        d="M105 225 V100 H680"
        fill="none"
        strokeWidth={1.5}
        strokeDasharray="5 5"
        markerEnd="url(#arrow)"
        className={line}
      />
      <Label x={290} y={92}>
        voice samples, presigned upload
      </Label>

      {/* Browser and app */}
      <path
        d="M180 265 H300"
        fill="none"
        strokeWidth={1.5}
        markerStart="url(#arrow)"
        markerEnd="url(#arrow)"
        className={line}
      />
      <Label x={240} y={255}>
        tRPC / REST
      </Label>

      {/* Scheduler into the app */}
      <path
        d="M430 64 V130"
        fill="none"
        strokeWidth={1.5}
        markerEnd="url(#arrow)"
        className={line}
      />
      <Label x={520} y={112}>
        cron + secret
      </Label>

      {/* App to services */}
      <path
        d="M560 160 L680 105"
        fill="none"
        strokeWidth={1.5}
        markerStart="url(#arrow)"
        markerEnd="url(#arrow)"
        className={line}
      />
      <path
        d="M560 190 H680"
        fill="none"
        strokeWidth={1.5}
        markerStart="url(#arrow)"
        markerEnd="url(#arrow)"
        className={line}
      />
      <Label x={620} y={182}>
        SQL
      </Label>
      <path
        d="M560 280 H680"
        fill="none"
        strokeWidth={1.5}
        markerEnd="url(#arrow)"
        className={line}
      />
      <Label x={620} y={272}>
        x-api-key
      </Label>
      <path
        d="M560 370 H680"
        fill="none"
        strokeWidth={1.5}
        markerStart="url(#arrow)"
        markerEnd="url(#arrow)"
        className={line}
      />
      <Label x={620} y={362}>
        usage
      </Label>

      {/* App to email and error reporting */}
      <path
        d="M300 355 H180"
        fill="none"
        strokeWidth={1.5}
        markerEnd="url(#arrow)"
        className={line}
      />
      <Label x={240} y={346}>
        email
      </Label>
      <path
        d="M300 385 L180 415"
        fill="none"
        strokeWidth={1.5}
        strokeDasharray="5 5"
        markerEnd="url(#arrow)"
        className={line}
      />
      <Label x={226} y={392}>
        scrubbed errors
      </Label>

      <Node
        x={300}
        y={20}
        w={260}
        h={44}
        title="GitHub Actions"
        sub="the scheduler"
      />
      <Node
        x={30}
        y={225}
        w={150}
        h={80}
        title="Browser"
        sub="React, WaveSurfer"
      />
      <g>
        <rect
          x={300}
          y={130}
          width={260}
          height={270}
          rx={14}
          className="fill-primary/5 stroke-primary"
          strokeWidth={1.5}
        />
        <text
          x={430}
          y={160}
          textAnchor="middle"
          className="fill-foreground text-[15px] font-semibold"
        >
          Next.js app
        </text>
        <text
          x={430}
          y={180}
          textAnchor="middle"
          className="fill-muted-foreground text-[11px]"
        >
          on Vercel
        </text>
        {[
          ["Auth and workspace checks", "membership re-read from the database"],
          ["tRPC and route handlers", "limits, quotas, subscription gate"],
          ["Background work", "runs after the response is sent"],
          ["Audit log and retention", "append-only, scheduled cleanup"],
        ].map(([t, s], i) => (
          <g key={t}>
            <rect
              x={318}
              y={198 + i * 48}
              width={224}
              height={40}
              rx={8}
              className="fill-card stroke-border"
            />
            <text
              x={430}
              y={215 + i * 48}
              textAnchor="middle"
              className="fill-foreground text-[12px] font-medium"
            >
              {t}
            </text>
            <text
              x={430}
              y={230 + i * 48}
              textAnchor="middle"
              className="fill-muted-foreground text-[10px]"
            >
              {s}
            </text>
          </g>
        ))}
      </g>
      <Node
        x={680}
        y={70}
        w={200}
        h={60}
        title="Cloudflare R2"
        sub="samples and audio"
      />
      <Node
        x={680}
        y={160}
        w={200}
        h={60}
        title="Postgres (Neon)"
        sub="data, limits, audit log"
      />
      <Node
        x={680}
        y={250}
        w={200}
        h={60}
        title="Chatterbox on Modal"
        sub="the speech model, on a GPU"
      />
      <Node
        x={680}
        y={340}
        w={200}
        h={60}
        title="Polar"
        sub="subscriptions and metering"
      />
      <Node x={30} y={330} w={150} h={46} title="Resend" />
      <Node x={30} y={392} w={150} h={46} title="Sentry" />
    </svg>
  );
}

export function Architecture() {
  return (
    <section
      id="architecture"
      aria-labelledby="architecture-title"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-6 py-24"
    >
      <div className="max-w-2xl">
        <p className={eyebrow}>Architecture</p>
        <h2
          id="architecture-title"
          className="mt-4 text-balance text-3xl font-semibold tracking-tight sm:text-4xl"
        >
          Follow one request all the way through.
        </h2>
        <p className="mt-4 text-pretty text-muted-foreground">
          Every step below is something the code does today. The checks run
          cheapest first, the slow work happens after the response, and each
          service is called from exactly one place.
        </p>
      </div>

      <div className="mt-12 overflow-x-auto rounded-xl border bg-card/50 p-4 sm:p-6">
        <Diagram />
      </div>

      <div className="mt-20 grid gap-16 lg:grid-cols-2">
        <div>
          <p className={eyebrow}>Flow 1</p>
          <h3 className="mt-3 text-2xl font-semibold tracking-tight">
            Generating speech
          </h3>
          <div className="mt-8 space-y-10">
            {GENERATE.map((group, i) => (
              <div key={group.phase}>
                <p className="mb-4 text-sm font-medium text-foreground">
                  {group.phase}
                </p>
                <Timeline steps={group.steps} start={GENERATE_START[i]} />
              </div>
            ))}
          </div>
          <p className="mt-8 rounded-lg border bg-muted/40 p-4 text-sm leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">
              When something fails:
            </span>{" "}
            the generation is marked failed with a plain message, its quota is
            refunded, and the cause goes to Sentry. A job that never finishes,
            for example because the server stopped, is failed and refunded by
            the schedule below.
          </p>
        </div>

        <div className="space-y-16">
          <div>
            <p className={eyebrow}>Flow 2</p>
            <h3 className="mt-3 text-2xl font-semibold tracking-tight">
              Cloning a voice
            </h3>
            <div className="mt-8">
              <Timeline steps={CLONE} />
            </div>
          </div>

          <div>
            <p className={eyebrow}>Flow 3</p>
            <h3 className="mt-3 text-2xl font-semibold tracking-tight">
              Behind the scenes
            </h3>
            <ul className="mt-8 space-y-4">
              {BACKGROUND.map((item) => (
                <li key={item.title} className="rounded-lg border p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <ActorTag actor={item.actor} />
                    <span className="font-mono text-xs text-muted-foreground">
                      {item.when}
                    </span>
                  </div>
                  <h4 className="mt-2 font-medium">{item.title}</h4>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {item.body}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
