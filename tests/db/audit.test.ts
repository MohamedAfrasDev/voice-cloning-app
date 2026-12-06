import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { errors } from "@polar-sh/sdk/2026-10";
import { loadPrisma, makeFixtures, skip } from "./helpers";

// The audit log against a real database: what is recorded, who can read it,
// and that one workspace never sees another's events.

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

type Caller = {
  billing: {
    createCheckout(): Promise<unknown>;
    createPortalSession(): Promise<unknown>;
  };
  voices: { delete(input: { id: string }): Promise<unknown> };
  generations: { delete(input: { id: string }): Promise<unknown> };
  audit: {
    list(input: { cursor?: string; action?: string }): Promise<{
      items: { orgId: string; action: string }[];
    }>;
  };
};

describe("audit log", { skip }, () => {
  let prisma: Awaited<ReturnType<typeof loadPrisma>>;
  let fixtures: ReturnType<typeof makeFixtures>;
  let audit: typeof import("@/lib/audit");
  let read: typeof import("@/lib/audit-read");
  let callerFor: (userId: string, orgId: string) => Caller;

  let orgA: string;
  let orgB: string;
  let adminA: string;
  let memberA: string;
  let adminB: string;
  const voiceIds: string[] = [];

  before(async () => {
    prisma = await loadPrisma();
    fixtures = makeFixtures(prisma);
    process.env.SKIP_ENV_VALIDATION = "1";
    audit = await import("@/lib/audit");
    read = await import("@/lib/audit-read");
    const { createCallerFactory } = await import("@/trpc/init");
    const { createAppRouter } = await import("@/trpc/routers/_apps");
    const { createBillingRouter } = await import("@/trpc/routers/billing");

    const factory = createCallerFactory(
      createAppRouter({
        billing: createBillingRouter({
          polar: fakePolar as never,
          productId: "prod_test",
          successUrl: "https://app.test",
        }),
      }),
    );
    callerFor = (userId, orgId) =>
      factory({
        getSession: async () =>
          ({
            session: { activeOrganizationId: orgId },
            user: { id: userId, email: `${userId}@example.test`, name: "T" },
          }) as never,
        getIp: async () => "203.0.113.9",
      }) as never;

    orgA = await fixtures.org("A");
    orgB = await fixtures.org("B");
    adminA = await fixtures.user();
    memberA = await fixtures.user();
    adminB = await fixtures.user();
    await fixtures.member(adminA, orgA, "admin");
    await fixtures.member(memberA, orgA, "member");
    await fixtures.member(adminB, orgB, "owner");
  });

  after(async () => {
    await prisma.voice.deleteMany({ where: { id: { in: voiceIds } } });
    await fixtures.cleanup();
    await prisma.$disconnect();
  });

  const eventsOf = (orgId: string, action?: string) =>
    prisma.auditEvent.findMany({
      where: { orgId, ...(action ? { action } : {}) },
      orderBy: { createdAt: "asc" },
    });

  test("an event is written with who, what, where and when", async () => {
    const written = await audit.recordAudit({
      orgId: orgA,
      actorUserId: adminA,
      action: audit.AUDIT_ACTIONS.memberAdded,
      targetType: "user",
      targetId: memberA,
      metadata: { role: "member" },
      ip: "198.51.100.4",
    });
    assert.equal(written, true);

    const [event] = await eventsOf(orgA, "member.added");
    assert.equal(event.actorUserId, adminA);
    assert.equal(event.targetId, memberA);
    assert.deepEqual(event.metadata, { role: "member" });
    assert.equal(event.ip, "198.51.100.4");
    assert.ok(event.createdAt);
  });

  test("a failed write is reported, not thrown, so the action goes ahead", async () => {
    const written = await audit.recordAudit({
      orgId: "no-such-workspace",
      actorUserId: adminA,
      action: audit.AUDIT_ACTIONS.voiceDeleted,
    });
    assert.equal(written, false);
  });

  test("the log keeps an entry after its actor's account is gone", async () => {
    const leaver = await fixtures.user();
    await audit.recordAudit({
      orgId: orgA,
      actorUserId: leaver,
      action: audit.AUDIT_ACTIONS.voiceCreated,
      targetType: "voice",
      targetId: "x",
    });
    await prisma.user.delete({ where: { id: leaver } });

    const { items } = await read.listAuditEvents(orgA, {
      action: audit.AUDIT_ACTIONS.voiceCreated,
    });
    const event = items.find((e) => e.actorUserId === leaver);
    assert.ok(event);
    assert.equal(event.actorName, null);
  });

  test("starting checkout and opening the portal are each recorded once", async () => {
    const admin = callerFor(adminA, orgA);
    await admin.billing.createCheckout();
    await admin.billing.createPortalSession();

    const checkout = await eventsOf(orgA, "billing.checkout_started");
    const portal = await eventsOf(orgA, "billing.portal_opened");
    assert.equal(checkout.length, 1);
    assert.equal(portal.length, 1);
    assert.equal(checkout[0].actorUserId, adminA);
    assert.equal(checkout[0].ip, "203.0.113.9");
  });

  test("deleting a voice and a generation are each recorded once", async () => {
    const voice = await prisma.voice.create({
      data: { name: "V", variant: "CUSTOM", orgId: orgA },
    });
    voiceIds.push(voice.id);
    const generation = await prisma.generation.create({
      data: {
        orgId: orgA,
        text: "secret words",
        voiceName: "V",
        temperature: 0.8,
        topP: 0.95,
        topK: 1000,
        repetitionPenalty: 1.2,
        status: "COMPLETED",
      },
    });

    const admin = callerFor(adminA, orgA);
    await admin.voices.delete({ id: voice.id });
    await admin.generations.delete({ id: generation.id });

    const voiceEvents = await eventsOf(orgA, "voice.deleted");
    const generationEvents = await eventsOf(orgA, "generation.deleted");
    assert.equal(voiceEvents.length, 1);
    assert.equal(voiceEvents[0].targetId, voice.id);
    assert.equal(generationEvents.length, 1);
    assert.equal(generationEvents[0].targetId, generation.id);
    // The text of the generation is never copied into the log.
    assert.ok(!JSON.stringify(generationEvents).includes("secret words"));
  });

  test("a refused action records nothing", async () => {
    const before = (await eventsOf(orgA, "billing.checkout_started")).length;
    await assert.rejects(callerFor(memberA, orgA).billing.createCheckout());
    assert.equal(
      (await eventsOf(orgA, "billing.checkout_started")).length,
      before,
    );
  });

  test("owners and admins read the log; members are refused", async () => {
    const list = await callerFor(adminA, orgA).audit.list({});
    assert.ok(list.items.length > 0);

    await assert.rejects(
      callerFor(memberA, orgA).audit.list({}),
      (err: { code?: string }) => err.code === "FORBIDDEN",
    );
  });

  test("one workspace never sees another's events", async () => {
    await audit.recordAudit({
      orgId: orgB,
      actorUserId: adminB,
      action: audit.AUDIT_ACTIONS.memberRemoved,
      targetType: "user",
      targetId: "someone",
    });

    const mine = await callerFor(adminA, orgA).audit.list({});
    assert.ok(mine.items.every((e: { orgId: string }) => e.orgId === orgA));
    assert.ok(
      !mine.items.some(
        (e: { action: string }) => e.action === "member.removed",
      ),
    );

    const theirs = await callerFor(adminB, orgB).audit.list({});
    assert.ok(theirs.items.every((e: { orgId: string }) => e.orgId === orgB));
  });

  test("a cursor from another workspace is not a way into its events", async () => {
    const [foreign] = await eventsOf(orgB);
    const result = await callerFor(adminA, orgA).audit.list({
      cursor: foreign.id,
    });
    assert.ok(result.items.every((e: { orgId: string }) => e.orgId === orgA));
  });

  test("pages follow on without gaps or repeats, newest first", async () => {
    const org = await fixtures.org("Pages");
    for (let i = 0; i < 7; i++) {
      await audit.recordAudit({
        orgId: org,
        actorUserId: null,
        action: audit.AUDIT_ACTIONS.voiceCreated,
        targetId: `v${i}`,
      });
    }

    const seen: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const page = await read.listAuditEvents(org, { limit: 3, cursor });
      seen.push(...page.items.map((e) => e.targetId ?? ""));
      cursor = page.nextCursor ?? undefined;
      pages++;
    } while (cursor && pages < 10);

    assert.equal(pages, 3);
    assert.equal(new Set(seen).size, 7);
    assert.deepEqual(seen, ["v6", "v5", "v4", "v3", "v2", "v1", "v0"]);
  });

  test("the list can be narrowed to one action", async () => {
    const { items } = await read.listAuditEvents(orgA, {
      action: audit.AUDIT_ACTIONS.voiceDeleted,
    });
    assert.ok(items.length > 0);
    assert.ok(items.every((e) => e.action === "voice.deleted"));
  });

  test("events go when their workspace is deleted", async () => {
    const org = await fixtures.org("Gone");
    await audit.recordAudit({
      orgId: org,
      actorUserId: null,
      action: audit.AUDIT_ACTIONS.memberAdded,
    });
    await prisma.organization.delete({ where: { id: org } });
    assert.equal(await prisma.auditEvent.count({ where: { orgId: org } }), 0);
  });
});
