// The static page the service worker shows when a page cannot load (Isaly App Foundation,
// "Offline and caching"). Bilingual, no session, no user data, noindex. Inline styles only, so
// it needs nothing else from the network.

import { APP_NAME } from "@/lib/app-config";

export function buildOfflinePage(): string {
  return `<!DOCTYPE html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#2f6b4f">
<title>Offline – ${APP_NAME}</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f7f5ee;
    color: #1f2a1f; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 26rem; padding: 2rem 1.5rem; text-align: center; }
  img { width: 64px; height: 64px; border-radius: 16px; }
  h1 { font-size: 1.4rem; margin: 1.25rem 0 0.5rem; }
  p { margin: 0.25rem 0; line-height: 1.5; color: #5c6b58; }
  .en { margin-top: 1.5rem; }
  button { margin-top: 1.5rem; padding: 0.75rem 1.5rem; border: 0; border-radius: 999px;
    background: #2f6b4f; color: #fff; font-size: 1rem; cursor: pointer; }
</style>
</head>
<body>
<main>
  <img src="/icon-192.png" alt="">
  <h1>Du är offline</h1>
  <p>${APP_NAME} behöver internet för att visa och spara dina växter. Försök igen när du har anslutning.</p>
  <div class="en" lang="en">
    <h1>You are offline</h1>
    <p>${APP_NAME} needs the internet to show and save your plants. Try again when you are connected.</p>
  </div>
  <button type="button" onclick="location.reload()">Försök igen / Try again</button>
</main>
</body>
</html>
`;
}
