# Changelog

## 0.1.1 — 2026-12-09

- Docs: full Spanish README (`README.es.md`), demo links in English and Spanish, bilingual demo. No code changes.

## 0.1.0 — 2026-12-08

First public release.

- Camera MRZ scanner with per-character voting and check-digit validation.
- TD1 (ID cards), TD2 and TD3 (passports).
- Ready-made modal (`openMrzScanner`), web component (`<mrz-scanner-button>`), React hook (`useMrzScanner`).
- `scanImage()` for photos and uploads; `decodeMrz()` for plain text (works in Node).
- `fillForm()` fills `[data-mrz]` fields.
- Spanish, English and Portuguese texts.
- Colombian digital cédula: `idNumber` returns the NUIP from the optional field.
