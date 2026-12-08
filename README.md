# mrz-scanner-web

[![CI](https://github.com/jsebastian696/mrz-scanner-web/actions/workflows/ci.yml/badge.svg)](https://github.com/jsebastian696/mrz-scanner-web/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/mrz-scanner-web.svg)](https://www.npmjs.com/package/mrz-scanner-web)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Read the **MRZ** (the lines with `<<<`) of ID cards and passports with the browser camera, and fill your form with it.
OCR runs **on the device** with [tesseract.js](https://github.com/naptha/tesseract.js) and an OCR-B model — the image never leaves the browser, no server, no API key.

**[▶ Live demo](https://jsebastian696.github.io/mrz-scanner-web/)** · [Español](#español)

- **Drop-in:** one `<script>` tag and a `<mrz-scanner-button>` element, or `openMrzScanner()` from any framework.
- **Reliable on video:** reads many frames and votes per character; ICAO check digits decide when a reading is right.
- **TD1, TD2 and TD3:** ID cards (3×30), visas/older IDs (2×36) and passports (2×44).
- **Upload fallback:** desktops without a camera can pick a photo instead.
- **Small:** ~35 KB of JS; the OCR engine and the 1.5 MB model load lazily, only when a scan starts.
- **i18n:** Spanish, English and Portuguese built in; override any text.
- **Country quirks handled:** e.g. the Colombian digital cédula keeps the citizen number (NUIP) in an optional field — `idNumber` gives you the right one.

## Install

```bash
npm install mrz-scanner-web
```

Or without a build step:

```html
<script src="https://cdn.jsdelivr.net/npm/mrz-scanner-web/dist/mrz-scanner.global.js"></script>
```

> The camera only works on **https** (or `localhost`).

## Usage

### 1. Web component (any page, no framework)

```html
<script src="https://cdn.jsdelivr.net/npm/mrz-scanner-web/dist/mrz-scanner.global.js"></script>

<mrz-scanner-button fill="#signup" locale="es">Escanear documento</mrz-scanner-button>

<form id="signup">
  <input name="document"  data-mrz="idNumber">
  <input name="surnames"  data-mrz="surnames">
  <input name="names"     data-mrz="givenNames">
  <input name="birthdate" data-mrz="birthDate" type="date">
</form>
```

Fields marked with `data-mrz="<field>"` inside the `fill` target are filled automatically (and fire `input`/`change`, so React/Vue/Angular forms notice).
Listen to events if you prefer:

```js
document.querySelector('mrz-scanner-button')
  .addEventListener('mrz-scan', (e) => console.log(e.detail)); // MrzResult
```

| Attribute   | Values                         | Default            |
|-------------|--------------------------------|--------------------|
| `locale`    | `es` · `en` · `pt`             | browser language   |
| `document`  | `card` · `passport`            | `card`             |
| `fill`      | CSS selector of a form         | —                  |
| `timeout`   | milliseconds                   | `30000`            |
| `no-upload` | hide the "upload photo" button | —                  |
| `debug`     | show the raw OCR text          | —                  |
| `accent`    | frame color                    | `#2dc8ff`          |

Events: `mrz-scan` (detail: `MrzResult`), `mrz-cancel`, `mrz-manual` (the user chose to type the data).
Style the button with `--mrz-button-bg`, `--mrz-button-color`, `--mrz-button-radius`, `--mrz-button-padding` or `::part(button)`.

With a bundler: `import 'mrz-scanner-web/element';`

### 2. Function (any framework)

```ts
import { openMrzScanner } from 'mrz-scanner-web';

const outcome = await openMrzScanner({ locale: 'en', document: 'passport' });
if (outcome.status === 'success') {
  console.log(outcome.result.idNumber, outcome.result.surnames);
}
// outcome.status: 'success' | 'cancelled' | 'manual'
```

### 3. React

```tsx
import { useMrzScanner } from 'mrz-scanner-web/react';

function ScanButton({ onDocument }: { onDocument: (id: string) => void }) {
  const { scan, isOpen } = useMrzScanner({ locale: 'es' });
  return (
    <button disabled={isOpen} onClick={async () => {
      const o = await scan();
      if (o.status === 'success') onDocument(o.result.idNumber);
    }}>
      Escanear cédula
    </button>
  );
}
```

### 4. Your own UI

```ts
import { MrzScanner } from 'mrz-scanner-web';

const scanner = new MrzScanner({
  video: document.querySelector('video')!,
  crop: { x: 0.05, y: 0.6, w: 0.9, h: 0.3 }, // area to read, fractions of the video box
  onProgress: (p) => console.log(p.status, p.attempts),
});
const result = await scanner.start(); // rejects with ScanError: timeout, not-allowed…
```

### 5. From a photo or in Node

```ts
import { scanImage, decodeMrz } from 'mrz-scanner-web';

const result = await scanImage(fileInput.files[0]);  // browser: File, Blob, <img>, canvas or URL

decodeMrz([                                           // anywhere: just parse text
  'P<MEXHERNANDEZ<SOTO<<LUCIA<<<<<<<<<<<<<<<<<<',
  'G123456786MEX9505173F3006209<<<<<<<<<<<<<<<6',
]);
```

## Result

```ts
interface MrzResult {
  format: 'TD1' | 'TD2' | 'TD3';
  documentCode: string;    // 'IC', 'ID', 'P'…
  issuingCountry: string;  // ISO 3166-1 alpha-3
  documentNumber: string;  // serial as printed in the MRZ
  personalNumber: string;  // optional/personal number field
  idNumber: string;        // the number a person would type (country rules applied)
  surnames: string;  givenNames: string;
  lastName1: string; lastName2: string; firstName1: string; firstName2: string;
  birthDate: string;       // 'YYYY-MM-DD'
  expiryDate: string;      // 'YYYY-MM-DD'
  sex: 'M' | 'F' | 'U';
  nationality: string;
  valid: boolean;          // every check digit validated
  lines: string[];
}
```

## How it works

1. The camera frame is cropped to the blue box the user sees (accounting for `object-fit: cover`), upscaled and contrast-stretched.
2. A persistent Tesseract worker reads it with an **OCR-B** LSTM model, restricted to the MRZ alphabet.
3. The text is cleaned into MRZ lines; the format (TD1/TD2/TD3) is inferred from the line lengths.
4. If the frame validates on its own, done. Otherwise it is added to a **per-character vote**; the consensus is decoded with check-digit auto-correction (O↔0, I↔1, B↔8…).
5. A reading is accepted when all check digits validate, or when document number + birth date validate and 8+ frames agree (`minVotes`).

## Self-hosting the OCR model

By default the model `ocrb_int.traineddata` comes from jsDelivr ([Shreeshrii/tessdata_ocrb](https://github.com/Shreeshrii/tessdata_ocrb)) and tesseract.js loads its worker from its CDN.
For offline use or a strict CSP, host those files and pass:

```ts
openMrzScanner({
  ocr: {
    langPath: '/ocr',  // serves /ocr/ocrb_int.traineddata
    workerOptions: { workerPath: '/ocr/worker.min.js', corePath: '/ocr/core' },
  },
});
```

## Privacy

Everything happens in the browser. The library makes no network request other than downloading the OCR engine and model. You decide what to do with the result.

## Browser support

Any browser with `getUserMedia` and WebAssembly: Chrome/Edge 80+, Safari 14.1+, Firefox 90+, on desktop and mobile.

## Contributing

Issues and PRs are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Especially useful: country-specific rules for `idNumber` (with a synthetic sample in the tests) and translations.

## License

[MIT](LICENSE) © Juan Sebastian Nieto

---

## Español

Lee la **MRZ** (las líneas con `<<<`) de cédulas y pasaportes con la cámara del navegador y rellena tu formulario. El OCR corre **en el dispositivo**: la imagen nunca sale del navegador, sin servidor ni API key.

```html
<script src="https://cdn.jsdelivr.net/npm/mrz-scanner-web/dist/mrz-scanner.global.js"></script>

<mrz-scanner-button fill="#registro" locale="es">Escanear cédula</mrz-scanner-button>

<form id="registro">
  <input data-mrz="idNumber">     <!-- número de documento -->
  <input data-mrz="surnames">     <!-- apellidos -->
  <input data-mrz="givenNames">   <!-- nombres -->
  <input data-mrz="birthDate" type="date">
</form>
```

- Funciona con la **cédula digital colombiana**: `idNumber` trae el NUIP (el número que usa la persona), no el serial de la tarjeta.
- También lee pasaportes (`document="passport"`) y cédulas de otros países con MRZ.
- Si el equipo no tiene cámara, el usuario puede **subir una foto**.
- La cámara solo funciona en **https** (o `localhost`).
