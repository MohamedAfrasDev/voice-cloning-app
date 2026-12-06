import { Check, Play } from "lucide-react";

// A fixed shape, so the illustration is the same on every render.
const BARS = Array.from({ length: 56 }, (_, i) => {
  const envelope = Math.sin((i / 55) * Math.PI);
  const ripple = 0.55 + 0.45 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6));
  return Math.round((14 + 86 * envelope * ripple) * 10) / 10;
});

const PLAYED = 0.42;

/** An illustration of the generation screen, drawn in CSS. Not a screenshot. */
export function HeroVisual() {
  return (
    <div
      aria-hidden
      className="relative mx-auto w-full max-w-xl select-none"
    >
      <div
        className="absolute -inset-6 -z-10 rounded-[2rem] opacity-70 blur-2xl"
        style={{
          background:
            "radial-gradient(60% 60% at 30% 20%, color-mix(in oklab, var(--primary) 30%, transparent), transparent 70%)",
        }}
      />

      <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="flex items-center justify-between border-b px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary-text">
              N
            </span>
            <div className="leading-tight">
              <p className="text-sm font-medium">Narrator</p>
              <p className="text-xs text-muted-foreground">English (US)</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-success/30 bg-success/10 px-2 py-0.5 text-xs font-medium text-success">
            <Check className="size-3" />
            Consent recorded
          </span>
        </div>

        <div className="space-y-5 px-5 py-5">
          <p className="text-[0.95rem] leading-relaxed text-foreground">
            &ldquo;Welcome back. Your order has shipped and should arrive
            tomorrow morning.&rdquo;
          </p>

          <div className="flex items-center gap-4 rounded-xl border bg-muted/40 p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Play className="size-4 translate-x-px fill-current" />
            </span>

            <div className="flex h-14 flex-1 items-center gap-[3px]">
              {BARS.map((height, i) => (
                <span
                  key={i}
                  className={
                    i / BARS.length < PLAYED
                      ? "landing-bar flex-1 rounded-full bg-waveform-progress"
                      : "landing-bar flex-1 rounded-full bg-waveform/60"
                  }
                  style={{
                    height: `${height}%`,
                    animationDelay: `${(i % 14) * 90}ms`,
                  }}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Generated in your workspace</span>
            <span className="font-mono">00:02 / 00:05</span>
          </div>
        </div>
      </div>
    </div>
  );
}
