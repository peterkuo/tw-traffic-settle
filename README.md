# TW Traffic Claim Sheet (`tw-traffic-settle`)

A clean, offline-first Taiwan traffic accident claim organizer (`v001 · Beta`) for iPhone, iPad, Android, and desktop browsers. Organizes medical receipts, transit fares, caregiver costs, lost wages, property repairs, and Taiwan compulsory auto insurance limits into a printable A4 mediation statement.

- **Region**: Taiwan (`TW`, `data-region="TW"`)
- **UI Languages**: Traditional Chinese (`zh-TW`) and English (`en`), with automatic fallback to `en` (or `zh-TW` for Traditional Chinese tags).
- **Disclaimer**: Calculations follow Taiwan’s Compulsory Automobile Liability Insurance Act (Art. 32) and Benefit Standards (NT$200,000 medical cap, NT$20,000 transit cap, NT$1,200/day × 30 days caregiver cap, NT$1,500/day ward difference, NT$180/day meals). **For local estimation reference only; not formal legal or tax advice.**

## Privacy and page views

All receipts, case notes, and fault ratios stay strictly in your browser’s local storage. Nothing is uploaded.

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/tw-traffic-settle/` with a fixed title and a random cache buster. URL parameters, fragments, user input, and actions are excluded. Local previews, offline launches, and downloaded files skip counting.

## Updates and offline use

Browser tabs check for a new release on open or reload. Installed Home Screen apps keep a separate cache and update only when you tap **? → Check for updates and install**.

With the page focused, press `Ctrl+S` / `⌘S` or open **? → Download offline HTML** to save a standalone single-file `offline.html` copy that works completely offline (`file://`).

## Development

Use Node.js 22.15+ or 24+ and Git. Run from the project root:

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
