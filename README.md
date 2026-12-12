# Auto Radar

Personal, zero-cost, serverless car listing aggregator PWA for **Kleinanzeigen**, **AutoScout24**, and **mobile.de** — powered by GitHub Actions, GitHub Pages, and `ntfy.sh` push notifications.

## Features
- **€0/month & Serverless**: Runs every 30 minutes on GitHub Actions and serves a static PWA on GitHub Pages.
- **Easy Filter Editing (`config.json`)**: Edit search profiles directly from your iPhone via the GitHub mobile app or browser.
- **Instant iPhone Push Notifications**: Sends new matches via `ntfy.sh` using your private `NTFY_TOPIC` secret.
- **iPhone PWA**: Installable to iOS Home Screen via Safari, with Favorites and Hide/Dismiss saved locally in `localStorage`.

## `config.json` Reference

```json
{
  "maxAgeDays": 14,
  "maxListings": 500,
  "profiles": [
    {
      "id": "frankfurt-budget",
      "name": "Frankfurt bis 10.000 €",
      "enabled": true,
      "plz": "60311",
      "radiusKm": 50,
      "maxPrice": 10000,
      "minPrice": 1500,
      "maxMileage": 120000,
      "minMileage": null,
      "make": "",
      "model": "",
      "minYear": null,
      "fuel": ""
    }
  ]
}
```

Accepted `fuel` values: `""`, `"petrol"` (`"benzin"`), `"diesel"`, `"electric"` (`"elektro"`), `"hybrid"`, `"lpg"`, `"cng"`.

## Local Commands
- `npm run test:scrapers` — Test all 3 platform adapters against the sample Frankfurt search.
- `SKIP_NOTIFY=1 npm run scrape` — Run the full scraper pipeline without sending notifications.
- `npm run build` — Type-check and build the static PWA into `dist/`.
