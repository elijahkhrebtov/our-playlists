import type { Page } from "@playwright/test";

// Snapshot tests use imported names even after contributors link Telegram.
export function useImportedProfiles(page: Page) {
  return page.route("**/auth/telegram/session", (route) =>
    route.fulfill({
      json: {
        enabled: true,
        me: null,
        profiles: [],
        marks: [],
        hearts: [],
        notes: [],
      },
    }),
  );
}
