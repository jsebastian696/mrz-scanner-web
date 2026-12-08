# Contributing

Thanks for helping! Bug reports, translations and country rules are the most useful contributions.

## Setup

```bash
git clone https://github.com/jsebastian696/mrz-scanner-web
cd mrz-scanner-web
npm install
npm test          # unit tests (Node, no camera needed)
npm run typecheck
npm run demo      # builds and serves the demo at http://localhost:5173/
```

## Guidelines

- **Never commit real personal data.** Test samples must be synthetic: build them with the helpers in `test/fixtures.ts`, which compute valid check digits.
- **Country rules** (which field holds the number people actually use) live in `pickIdNumber()` in `src/core/decode.ts`. Each rule needs a synthetic sample and a test.
- **Translations** go in `src/ui/messages.ts`. Add every key.
- Keep the core free of runtime dependencies other than `mrz` and `tesseract.js`.
- Run `npm test` and `npm run typecheck` before opening a PR.

## Reporting a bad read

Open an issue with the browser, device, document type and country. Please **do not** attach photos of real documents; the text shown in debug mode (`debug` attribute) with personal data replaced is enough.
