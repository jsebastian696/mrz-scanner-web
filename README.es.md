# mrz-scanner-web

[![CI](https://github.com/jsebastian696/mrz-scanner-web/actions/workflows/ci.yml/badge.svg)](https://github.com/jsebastian696/mrz-scanner-web/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/mrz-scanner-web.svg)](https://www.npmjs.com/package/mrz-scanner-web)
[![licencia: MIT](https://img.shields.io/badge/licencia-MIT-blue.svg)](LICENSE)

Lee la **MRZ** (las líneas con `<<<`) de cédulas y pasaportes con la cámara del navegador y rellena tu formulario con esos datos.
El OCR corre **en el dispositivo** con [tesseract.js](https://github.com/naptha/tesseract.js) y un modelo OCR-B: la imagen nunca sale del navegador. Sin servidor ni API key.

**▶ Demo en vivo: [Español](https://jsebastian696.github.io/mrz-scanner-web/?lang=es) · [English](https://jsebastian696.github.io/mrz-scanner-web/?lang=en)** · [Read in English](README.md)

- **Listo para usar:** una etiqueta `<script>` y un elemento `<mrz-scanner-button>`, o `openMrzScanner()` desde cualquier framework.
- **Confiable en video:** lee muchos cuadros y vota carácter por carácter; los dígitos de control ICAO deciden cuándo la lectura es correcta.
- **TD1, TD2 y TD3:** cédulas (3×30), visas y documentos antiguos (2×36) y pasaportes (2×44).
- **Alternativa con foto:** en equipos sin cámara, el usuario puede subir una imagen.
- **Liviano:** ~35 KB de JS; el motor OCR y el modelo de 1,5 MB se cargan solo cuando empieza un escaneo.
- **Idiomas:** español, inglés y portugués incluidos; puedes cambiar cualquier texto.
- **Particularidades por país:** por ejemplo, la cédula digital colombiana guarda el número del ciudadano (NUIP) en un campo opcional — `idNumber` te da el correcto.

## Instalación

```bash
npm install mrz-scanner-web
```

O sin compilar nada:

```html
<script src="https://cdn.jsdelivr.net/npm/mrz-scanner-web/dist/mrz-scanner.global.js"></script>
```

> La cámara solo funciona en **https** (o `localhost`).

## Uso

### 1. Web component (cualquier página, sin framework)

```html
<script src="https://cdn.jsdelivr.net/npm/mrz-scanner-web/dist/mrz-scanner.global.js"></script>

<mrz-scanner-button fill="#registro" locale="es">Escanear documento</mrz-scanner-button>

<form id="registro">
  <input name="documento"  data-mrz="idNumber">
  <input name="apellidos"  data-mrz="surnames">
  <input name="nombres"    data-mrz="givenNames">
  <input name="nacimiento" data-mrz="birthDate" type="date">
</form>
```

Los campos marcados con `data-mrz="<campo>"` dentro del destino de `fill` se rellenan solos (y disparan `input`/`change`, así que los formularios de React, Vue o Angular se enteran).
Si prefieres, escucha los eventos:

```js
document.querySelector('mrz-scanner-button')
  .addEventListener('mrz-scan', (e) => console.log(e.detail)); // MrzResult
```

| Atributo    | Valores                              | Por defecto          |
|-------------|--------------------------------------|----------------------|
| `locale`    | `es` · `en` · `pt`                   | idioma del navegador |
| `document`  | `card` · `passport`                  | `card`               |
| `fill`      | selector CSS de un formulario        | —                    |
| `timeout`   | milisegundos                         | `30000`              |
| `no-upload` | oculta el botón «Subir foto»         | —                    |
| `debug`     | muestra el texto crudo del OCR       | —                    |
| `accent`    | color del marco                      | `#2dc8ff`            |

Eventos: `mrz-scan` (detail: `MrzResult`), `mrz-cancel`, `mrz-manual` (el usuario prefirió escribir los datos).
Personaliza el botón con `--mrz-button-bg`, `--mrz-button-color`, `--mrz-button-radius`, `--mrz-button-padding` o `::part(button)`.

Con un bundler: `import 'mrz-scanner-web/element';`

### 2. Función (cualquier framework)

```ts
import { openMrzScanner } from 'mrz-scanner-web';

const resultado = await openMrzScanner({ locale: 'es', document: 'passport' });
if (resultado.status === 'success') {
  console.log(resultado.result.idNumber, resultado.result.surnames);
}
// resultado.status: 'success' | 'cancelled' | 'manual'
```

### 3. React

```tsx
import { useMrzScanner } from 'mrz-scanner-web/react';

function BotonEscanear({ onDocumento }: { onDocumento: (id: string) => void }) {
  const { scan, isOpen } = useMrzScanner({ locale: 'es' });
  return (
    <button disabled={isOpen} onClick={async () => {
      const o = await scan();
      if (o.status === 'success') onDocumento(o.result.idNumber);
    }}>
      Escanear cédula
    </button>
  );
}
```

### 4. Tu propia interfaz

```ts
import { MrzScanner } from 'mrz-scanner-web';

const scanner = new MrzScanner({
  video: document.querySelector('video')!,
  crop: { x: 0.05, y: 0.6, w: 0.9, h: 0.3 }, // zona a leer, en fracciones del video visible
  onProgress: (p) => console.log(p.status, p.attempts),
});
const resultado = await scanner.start(); // falla con ScanError: timeout, not-allowed…
```

### 5. Desde una foto o en Node

```ts
import { scanImage, decodeMrz } from 'mrz-scanner-web';

const resultado = await scanImage(inputArchivo.files[0]); // navegador: File, Blob, <img>, canvas o URL

decodeMrz([                                                // donde sea: solo interpreta el texto
  'P<MEXHERNANDEZ<SOTO<<LUCIA<<<<<<<<<<<<<<<<<<',
  'G123456786MEX9505173F3006209<<<<<<<<<<<<<<<6',
]);
```

## Resultado

```ts
interface MrzResult {
  format: 'TD1' | 'TD2' | 'TD3';
  documentCode: string;    // 'IC', 'ID', 'P'…
  issuingCountry: string;  // ISO 3166-1 alfa-3
  documentNumber: string;  // serial tal como aparece en la MRZ
  personalNumber: string;  // campo opcional / número personal
  idNumber: string;        // el número que una persona escribiría (con las reglas del país)
  surnames: string;  givenNames: string;
  lastName1: string; lastName2: string; firstName1: string; firstName2: string;
  birthDate: string;       // 'AAAA-MM-DD'
  expiryDate: string;      // 'AAAA-MM-DD'
  sex: 'M' | 'F' | 'U';
  nationality: string;
  valid: boolean;          // todos los dígitos de control validaron
  lines: string[];
}
```

## Cómo funciona

1. Se recorta el cuadro de la cámara al recuadro azul que ve el usuario (teniendo en cuenta `object-fit: cover`), se amplía y se le sube el contraste.
2. Un worker de Tesseract que se reutiliza lo lee con un modelo LSTM **OCR-B**, limitado al alfabeto de la MRZ.
3. El texto se limpia en líneas MRZ; el formato (TD1/TD2/TD3) se deduce del largo de las líneas.
4. Si el cuadro valida por sí solo, listo. Si no, se suma a una **votación por carácter**; el consenso se decodifica con autocorrección por dígitos de control (O↔0, I↔1, B↔8…).
5. Una lectura se acepta cuando validan todos los dígitos de control, o cuando validan el número de documento y la fecha de nacimiento y coinciden 8 o más cuadros (`minVotes`).

## Alojar tú mismo el modelo OCR

Por defecto el modelo `ocrb_int.traineddata` viene de jsDelivr ([Shreeshrii/tessdata_ocrb](https://github.com/Shreeshrii/tessdata_ocrb)) y tesseract.js carga su worker desde su CDN.
Para uso sin internet o con una CSP estricta, aloja esos archivos y pasa:

```ts
openMrzScanner({
  ocr: {
    langPath: '/ocr',  // sirve /ocr/ocrb_int.traineddata
    workerOptions: { workerPath: '/ocr/worker.min.js', corePath: '/ocr/core' },
  },
});
```

## Privacidad

Todo ocurre en el navegador. La librería no hace ninguna petición de red aparte de descargar el motor y el modelo OCR. Tú decides qué hacer con el resultado.

## Navegadores

Cualquier navegador con `getUserMedia` y WebAssembly: Chrome/Edge 80+, Safari 14.1+, Firefox 90+, en escritorio y móvil.

## Contribuir

Issues y PRs son bienvenidos — ver [CONTRIBUTING.md](CONTRIBUTING.md). Lo más útil: reglas por país para `idNumber` (con una muestra sintética en los tests) y traducciones.

## Licencia

[MIT](LICENSE) © Juan Sebastian Nieto
