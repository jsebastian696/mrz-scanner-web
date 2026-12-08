import type { ScanErrorCode } from '../core/support';

/** Every text the modal shows. Pass a partial object to override any of them. */
export interface ScannerMessages {
  title: string;
  subtitle: string;
  cardFrame: string;
  passportFrame: string;
  mrzFrame: string;
  searching: string;
  loadingOcr: string;
  torch: string;
  upload: string;
  reading: string;
  cancel: string;
  close: string;
  manual: string;
  retry: string;
  errors: Record<ScanErrorCode, string>;
}

const es: ScannerMessages = {
  title: 'Escanea tu documento',
  subtitle: 'Encuadra el documento; las líneas con <<< deben quedar dentro del marco azul',
  cardFrame: 'Coloca el documento completo aquí',
  passportFrame: 'Coloca la página de datos del pasaporte aquí',
  mrzFrame: 'las líneas con <<< van aquí',
  searching: 'Buscando el código…',
  loadingOcr: 'Preparando el lector…',
  torch: 'Linterna',
  upload: 'Subir foto',
  reading: 'Leyendo la foto…',
  cancel: 'Cancelar',
  close: 'Cerrar',
  manual: 'Ingresar manualmente',
  retry: 'Reintentar',
  errors: {
    unsupported: 'Tu navegador no permite usar la cámara. Prueba con Chrome, Edge o Safari, o sube una foto.',
    'insecure-context': 'La cámara solo funciona en https. Abre la página en una conexión segura.',
    'not-allowed': 'Activa el permiso de cámara en tu navegador para escanear el documento.',
    'not-found': 'No encontramos una cámara en este dispositivo. Puedes subir una foto.',
    'in-use': 'Otra aplicación está usando la cámara. Ciérrala e intenta de nuevo.',
    aborted: '',
    unknown: 'Ocurrió un error con la cámara. Intenta de nuevo.',
    timeout: 'No logramos leer el documento. Acércalo, evita reflejos o sube una foto.',
    'ocr-load-failed': 'No se pudo cargar el lector de texto. Revisa tu conexión.',
    'no-mrz': 'No encontramos las líneas con <<< en la foto. Intenta con otra más nítida.',
  },
};

const en: ScannerMessages = {
  title: 'Scan your document',
  subtitle: 'Frame the document; the lines with <<< must sit inside the blue box',
  cardFrame: 'Place the whole document here',
  passportFrame: 'Place the passport data page here',
  mrzFrame: 'lines with <<< go here',
  searching: 'Looking for the code…',
  loadingOcr: 'Getting the reader ready…',
  torch: 'Flashlight',
  upload: 'Upload photo',
  reading: 'Reading the photo…',
  cancel: 'Cancel',
  close: 'Close',
  manual: 'Enter manually',
  retry: 'Try again',
  errors: {
    unsupported: 'Your browser cannot use the camera. Try Chrome, Edge or Safari, or upload a photo.',
    'insecure-context': 'The camera only works over https. Open the page on a secure connection.',
    'not-allowed': 'Allow camera access in your browser to scan the document.',
    'not-found': 'No camera found on this device. You can upload a photo instead.',
    'in-use': 'Another app is using the camera. Close it and try again.',
    aborted: '',
    unknown: 'Something went wrong with the camera. Please try again.',
    timeout: 'We could not read the document. Move closer, avoid glare or upload a photo.',
    'ocr-load-failed': 'The text reader could not load. Check your connection.',
    'no-mrz': 'No lines with <<< were found in the photo. Try a sharper one.',
  },
};

const pt: ScannerMessages = {
  title: 'Escaneie seu documento',
  subtitle: 'Enquadre o documento; as linhas com <<< devem ficar dentro do quadro azul',
  cardFrame: 'Coloque o documento inteiro aqui',
  passportFrame: 'Coloque a página de dados do passaporte aqui',
  mrzFrame: 'as linhas com <<< ficam aqui',
  searching: 'Procurando o código…',
  loadingOcr: 'Preparando o leitor…',
  torch: 'Lanterna',
  upload: 'Enviar foto',
  reading: 'Lendo a foto…',
  cancel: 'Cancelar',
  close: 'Fechar',
  manual: 'Digitar manualmente',
  retry: 'Tentar novamente',
  errors: {
    unsupported: 'Seu navegador não permite usar a câmera. Use Chrome, Edge ou Safari, ou envie uma foto.',
    'insecure-context': 'A câmera só funciona em https. Abra a página em uma conexão segura.',
    'not-allowed': 'Permita o acesso à câmera no navegador para escanear o documento.',
    'not-found': 'Nenhuma câmera encontrada neste dispositivo. Você pode enviar uma foto.',
    'in-use': 'Outro aplicativo está usando a câmera. Feche-o e tente novamente.',
    aborted: '',
    unknown: 'Ocorreu um erro com a câmera. Tente novamente.',
    timeout: 'Não conseguimos ler o documento. Aproxime-o, evite reflexos ou envie uma foto.',
    'ocr-load-failed': 'Não foi possível carregar o leitor de texto. Verifique sua conexão.',
    'no-mrz': 'Não encontramos as linhas com <<< na foto. Tente uma mais nítida.',
  },
};

export const MESSAGES = { es, en, pt } as const;
export type Locale = keyof typeof MESSAGES;

/** Picks a built-in locale from `navigator.language`, falling back to English. */
export function detectLocale(): Locale {
  const lang = (typeof navigator !== 'undefined' ? navigator.language : 'en').slice(0, 2).toLowerCase();
  return lang in MESSAGES ? (lang as Locale) : 'en';
}

export function resolveMessages(locale?: Locale, overrides?: Partial<ScannerMessages>): ScannerMessages {
  const base = MESSAGES[locale ?? detectLocale()];
  return { ...base, ...overrides, errors: { ...base.errors, ...overrides?.errors } };
}
