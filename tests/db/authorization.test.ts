import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { errors } from "@polar-sh/sdk/2026-10";
import { TRPCError } from "@trpc/server";
import { loadPrisma, makeFixtures, skip } from "./helpers";

// Who may call what. Every tRPC procedure is called as each kind of caller,
// against a real database, with a fake Polar. A procedure missing from the
// matrix fails the suite, so a new one can't ship without a rule.

type Access = "org" | "admin";

type Caller = {
  voices: {
    getAll(): Promise<{
      custom: { id: string }[];
      system: { id: string }[];
    }>;
    delete(input: { id: string }): Promise<unknown>;
  };
  generations: {
    getAll(): Promise<{ id: string }[]>;
    getById(input: { id: string }): Promise<unknown>;
    delete(input: { id: string }): Promise<unknown>;
    create(input: { text: string; voiceId: string }): Promise<unknown>;
  };
  audit: {
    list(input: { cursor?: string }): Promise<unknown>;
  };
  billing: {
    getStatus(): Promise<unknown>;
    createCheckout(): Promise<unknown>;
    createPortalSession(): Promise<unknown>;
  };
};

// Input that fails validation. Validation runs after the access checks, so a
// BAD_REQUEST proves the caller got past them without touching any data.
const INVALID_ID = { id: "x".repeat(100) };

const PROCEDURES: Record<
  string,
  { access: Access; call: (caller: Caller) => Promise<unknown> }
> = {
  "voices.getAll": { access: "org", call: (c) => c.voices.getAll() },
  "voices.delete": {
    access: "admin",
    call: (c) => c.voices.delete(INVALID_ID),
  },
  "generations.getAll": {
    access: "org",
    call: (c) => c.generations.getAll(),
  },
  "generations.getById": {
    access: "org",
    call: (c) => c.generations.getById(INVALID_ID),
  },
  "generations.delete": {
    access: "admin",
    call: (c) => c.generations.delete(INVALID_ID),
  },
  "generations.create": {
    access: "org",
    call: (c) => c.generations.create({ text: "", voiceId: "v" }),
  },
  "audit.list": {
    access: "admin",
    call: (c) => c.audit.list({ cursor: "x".repeat(100) }),
  },
  "billing.getStatus": { access: "org", call: (c) => c.billing.getStatus() },
  "billing.createCheckout": {
    access: "admin",
    call: (c) => c.billing.createCheckout(),
  },
  "billing.createPortalSession": {
    access: "admin",
    call: (c) => c.billing.createPortalSession(),
  },
};

const fakePolar = {
  customers: {
    getStateExternal: async () => {
      throw new errors.ResourceNotFound(404, {} as never);
    },
    list: async () => ({ items: [] }),
  },
  checkouts: { create: async () => ({ url: "https://polar.test/checkout" }) },
  customerSessions: {
    create: async () => ({ customer_portal_url: "https://polar.test/portal" }),
  },
};

describe("authorization", { skip }, () => {
  let prisma: Awaited<ReturnType<typeof loadPrisma>>;
  let fixtures: ReturnType<typeof makeFixtures>;
  let procedureNames: string[];
  let callerFor: (session: unknown) => Caller;

  // Workspace A is the one under test; B belongs to someone else.
  let orgA: string;
  let orgB: string;
  const users: Record<string, string> = {};
  const voiceIds: string[] = [];

  before(async () => {
    prisma = await loadPrisma();
    fixtures = makeFixtures(prisma);

    // The routers read settings for services the tests never call.
    process.env.SKIP_ENV_VALIDATION = "1";
    const { createCallerFactory } = await import("@/trpc/init");
    const { createAppRouter } = await import("@/trpc/routers/_apps");
    const { createBillingRouter } = await import("@/trpc/routers/billing");

    const router = createAppRouter({
      billing: createBillingRouter({
        polar: fakePolar as never,
        productId: "prod_test",
        successUrl: "https://app.test",
      }),
    });
    procedureNames = Object.keys(router._def.procedures);
    const factory = createCallerFactory(router);
    callerFor = (session) =>
      factory({ getSession: async () => session as never }) as never;

    orgA = await fixtures.org("A");
    orgB = await fixtures.org("B");

    for (const [name, org, role] of [
      ["member", orgA, "member"],
      ["admin", orgA, "admin"],
      ["owner", orgA, "owner"],
      // Better Auth stores several roles as one comma-separated string.
      ["both", orgA, "member,admin"],
      ["outsider", orgB, "owner"],
      ["ownerB", orgB, "owner"],
    ] as const) {
      users[name] = await fixtures.user();
      await fixtures.member(users[name], org, role);
    }
    users.noWorkspace = await fixtures.user();
  });

  after(async () => {
    await prisma.voice.deleteMany({ where: { id: { in: voiceIds } } });
    await fixtures.cleanup();
    await prisma.$disconnect();
  });

  const sessionOf = (userId: string, activeOrganizationId: string | null) => ({
    session: { activeOrganizationId },
    user: { id: userId, email: `${userId}@example.test`, name: "Test" },
  });

  // Who calls, and what they should be allowed to do.
  const CALLERS: {
    name: string;
    session: () => unknown;
    allowed: (access: Access) => boolean;
    deniedWith?: { code: "UNAUTHORIZED" | "FORBIDDEN"; message?: RegExp };
  }[] = [
    {
      name: "signed out",
      session: () => null,
      allowed: () => false,
      deniedWith: { code: "UNAUTHORIZED" },
    },
    {
      name: "signed in without an active workspace",
      session: () => sessionOf(users.noWorkspace, null),
      allowed: () => false,
      deniedWith: { code: "FORBIDDEN", message: /active organization/ },
    },
    {
      // A session keeps its active workspace after the user is removed.
      name: "not a member of the active workspace",
      session: () => sessionOf(users.outsider, orgA),
      allowed: () => false,
      deniedWith: { code: "FORBIDDEN", message: /not a member/ },
    },
    {
      name: "member",
      session: () => sessionOf(users.member, orgA),
      allowed: (access) => access === "org",
      deniedWith: { code: "FORBIDDEN", message: /owners and admins/ },
    },
    {
      name: "admin",
      session: () => sessionOf(users.admin, orgA),
      allowed: () => true,
    },
    {
      name: "owner",
      session: () => sessionOf(users.owner, orgA),
      allowed: () => true,
    },
    {
      name: "member and admin together",
      session: () => sessionOf(users.both, orgA),
      allowed: () => true,
    },
  ];

  /** The code of the error the call ends in, or null when it succeeds. */
  async function outcome(call: () => Promise<unknown>) {
    try {
      await call();
      return null;
    } catch (err) {
      assert.ok(err instanceof TRPCError, `unexpected error: ${err}`);
      return err;
    }
  }

  test("every procedure has a row in the matrix", () => {
    assert.deepEqual(
      [...procedureNames].sort(),
      Object.keys(PROCEDURES).sort(),
      "Add the new procedure to PROCEDURES with the access it needs (and remove deleted ones).",
    );
  });

  for (const caller of CALLERS) {
    describe(caller.name, () => {
      for (const [name, { access, call }] of Object.entries(PROCEDURES)) {
        const allowed = caller.allowed(access);

        test(`${name} is ${allowed ? "allowed" : "refused"}`, async () => {
          const err = await outcome(() => call(callerFor(caller.session())));

          if (allowed) {
            // It may still fail for another reason (such as invalid input),
            // but never because the caller wasn't permitted.
            assert.ok(
              !err || (err.code !== "UNAUTHORIZED" && err.code !== "FORBIDDEN"),
              `expected access, got ${err?.code}: ${err?.message}`,
            );
          } else {
            assert.ok(err, "expected the call to be refused");
            assert.equal(err.code, caller.deniedWith?.code);
            if (caller.deniedWith?.message) {
              assert.match(err.message, caller.deniedWith.message);
            }
          }
        });
      }
    });
  }

  describe("one workspace never reaches another's data", () => {
    let generationOfB: string;
    let voiceOfB: string;
    let systemVoice: string;

    before(async () => {
      generationOfB = (
        await prisma.generation.create({
          data: {
            orgId: orgB,
            text: "Secret",
            voiceName: "V",
            temperature: 0.8,
            topP: 0.95,
            topK: 1000,
            repetitionPenalty: 1.2,
          },
        })
      ).id;
      voiceOfB = (
        await prisma.voice.create({
          data: { name: "B voice", variant: "CUSTOM", orgId: orgB },
        })
      ).id;
      systemVoice = (
        await prisma.voice.create({
          data: { name: "Shared voice", variant: "SYSTEM" },
        })
      ).id;
      voiceIds.push(voiceOfB, systemVoice);
    });

    const adminOfA = () => callerFor(sessionOf(users.admin, orgA));
    const adminOfB = () => callerFor(sessionOf(users.ownerB, orgB));

    test("another workspace's generation is not found", async () => {
      const err = await outcome(() =>
        adminOfA().generations.getById({ id: generationOfB }),
      );
      assert.equal(err?.code, "NOT_FOUND");
    });

    test("another workspace's generation can't be deleted", async () => {
      const err = await outcome(() =>
        adminOfA().generations.delete({ id: generationOfB }),
      );
      assert.equal(err?.code, "NOT_FOUND");
      assert.ok(
        await prisma.generation.findUnique({ where: { id: generationOfB } }),
      );
    });

    test("lists show only the workspace's own generations", async () => {
      const own = await adminOfB().generations.getAll();
      assert.ok(own.some((g) => g.id === generationOfB));

      const others = await adminOfA().generations.getAll();
      assert.ok(!others.some((g) => g.id === generationOfB));
    });

    test("another workspace's voice can't be deleted", async () => {
      const err = await outcome(() =>
        adminOfA().voices.delete({ id: voiceOfB }),
      );
      assert.equal(err?.code, "NOT_FOUND");
      assert.ok(await prisma.voice.findUnique({ where: { id: voiceOfB } }));
    });

    test("built-in voices can't be deleted by anyone", async () => {
      const err = await outcome(() =>
        adminOfA().voices.delete({ id: systemVoice }),
      );
      assert.equal(err?.code, "NOT_FOUND");
      assert.ok(await prisma.voice.findUnique({ where: { id: systemVoice } }));
    });

    test("the voice list has built-in voices and only one's own custom ones", async () => {
      const mine = await adminOfA().voices.getAll();
      assert.ok(mine.system.some((v) => v.id === systemVoice));
      assert.ok(!mine.custom.some((v) => v.id === voiceOfB));

      const theirs = await adminOfB().voices.getAll();
      assert.ok(theirs.custom.some((v) => v.id === voiceOfB));
    });

    test("a member can't delete their own workspace's generation, an admin can", async () => {
      const own = (
        await prisma.generation.create({
          data: {
            orgId: orgA,
            text: "Mine",
            voiceName: "V",
            temperature: 0.8,
            topP: 0.95,
            topK: 1000,
            repetitionPenalty: 1.2,
          },
        })
      ).id;

      const asMember = callerFor(sessionOf(users.member, orgA));
      const refused = await outcome(() =>
        asMember.generations.delete({ id: own }),
      );
      assert.equal(refused?.code, "FORBIDDEN");
      assert.ok(await prisma.generation.findUnique({ where: { id: own } }));

      await adminOfA().generations.delete({ id: own });
      assert.equal(
        await prisma.generation.findUnique({ where: { id: own } }),
        null,
      );
    });
  });
});
