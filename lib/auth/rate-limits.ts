// Better Auth's request limits. In its own file so tests build an auth
// instance with exactly the settings the app runs with.
export const authRateLimit = {
  // In the database, so every server instance shares one count.
  storage: "database",
  customRules: {
    // Each call can send an email, so keep them from being used to flood one.
    "/request-password-reset": { window: 60, max: 3 },
    "/send-verification-email": { window: 60, max: 3 },
  },
} as const;
