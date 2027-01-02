// App-level identity and contact settings used by foundation UI (footer, legal pages, auth page).
// Shared/isomorphic — safe for client and server. Other Isaly apps keep a file with this same
// shape; only the values differ.

export const APP_NAME = "Plant Care Assistant";

// Support address confirmed by Isaly on 2026-11-03.
export const SUPPORT_EMAIL = "support@isaly.se";

export const SUPPORT_MAILTO = `mailto:${SUPPORT_EMAIL}`;

// Production origin. Canonical URLs, Open Graph URLs, robots.txt and the sitemap use it, so preview
// deployments never compete with production in search results. Isaly has not chosen the isaly.se
// subdomain yet: when it is live, change it here and in public/robots.txt (a test compares them).
export const SITE_URL = "https://plant-care-assistant-ivory.vercel.app";
export const SITE_HOST = new URL(SITE_URL).host;

/** The signed-in entry page: where "/" sends signed-in users and the installed app opens. */
export const SIGNED_IN_HOME = "/idag";
