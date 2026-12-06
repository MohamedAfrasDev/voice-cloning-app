import { Check, Play } from "lucide-react";
import { sliders } from "@/app/(dashboard)/text-to-speech/data/sliders";

// A fixed shape, so the illustration is the same on every render.
const BARS = Array.from({ length: 48 }, (_, i) => {
  const envelope = Math.sin((i / 47) * Math.PI);
  const ripple = 0.55 + 0.45 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6));
  return Math.round((14 + 86 * envelope * ripple) * 10) / 10;
});

const PLAYED = 0.42;

/** Where a slider's default sits on its track, from 0 to 100. */
function position({
  min,
  max,
  defaultValue,
}: {
  min: number;
  max: number;
  defaultValue: number;
}) {
  return ((defaultValue - min) / (max - min)) * 100;
}

/**
 * The text-to-speech screen, drawn in CSS from the app's own slider settings.
 * Not a screenshot, so it follows the theme.
 */
export function StudioPreview() {
  return (
    <div aria-hidden className="w-full max-w-2xl select-none">
      <div className="overflow-hidden rounded-lg border border-muted-foreground/10 bg-card shadow-lg shadow-muted-foreground/5">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-medium">Text to speech</p>
          <span className="inline-flex items-center gap-1.5 text-xs text-success">
            <Check className="size-3" />
            Consent recorded for this voice
          </span>
        </div>

        <div className="grid sm:grid-cols-[1.35fr_1fr]">
          <div className="flex flex-col gap-4 p-5">
            <p className="font-mono text-[0.7rem] uppercase tracking-wider text-muted-foreground">
              Text
            </p>
            <p className="text-[0.95rem] leading-relaxed">
              Welcome back. Your order has shipped and should arrive tomorrow
              morning.
            </p>

            <div className="mt-auto flex items-center gap-3 rounded-lg border bg-muted/40 p-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Play className="size-3.5 translate-x-px fill-current" />
              </span>
              <div className="flex h-10 flex-1 items-center gap-[2px]">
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
              <span className="font-mono text-[0.7rem] text-muted-foreground">
                0:02
              </span>
            </div>
          </div>

          <div className="space-y-5 border-t p-5 sm:border-l sm:border-t-0">
            <p className="font-mono text-[0.7rem] uppercase tracking-wider text-muted-foreground">
              Voice settings
            </p>
            {sliders.map((slider) => (
              <div key={slider.id} className="space-y-1.5">
                <p className="text-xs font-medium">{slider.label}</p>
                <div className="relative h-1 rounded-full bg-muted">
                  <span
                    className="absolute inset-y-0 left-0 rounded-full bg-primary"
                    style={{ width: `${position(slider)}%` }}
                  />
                  <span
                    className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary bg-background"
                    style={{ left: `${position(slider)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[0.65rem] text-muted-foreground">
                  <span>{slider.leftLabel}</span>
                  <span>{slider.rightLabel}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
