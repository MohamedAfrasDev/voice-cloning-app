// What an uptime monitor needs: is the app up, and can it reach its database.
// No secrets and no counts, because anyone can call it.

export type Health = {
  ok: boolean;
  database: "up" | "down";
  /** Short commit of the running deploy, when the host provides one. */
  version: string | null;
};

const PING_TIMEOUT_MS = 3_000;

export async function checkHealth(
  ping: () => Promise<unknown>,
  version: string | undefined,
  timeoutMs = PING_TIMEOUT_MS,
): Promise<Health> {
  let database: Health["database"] = "down";
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    await Promise.race([
      ping(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
      }),
    ]);
    database = "up";
  } catch {
    // Reported as "down"; the monitor's alert is the signal.
  } finally {
    clearTimeout(timer);
  }

  return {
    ok: database === "up",
    database,
    version: version ? version.slice(0, 7) : null,
  };
}
