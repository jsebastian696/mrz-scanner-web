/**
 * Synthetic MRZ samples. Every name and number here is made up; check digits
 * are computed with the ICAO 9303 algorithm so the samples are valid.
 */

const VALUES: Record<string, number> = { '<': 0 };
for (let i = 0; i < 10; i++) VALUES[String(i)] = i;
for (let i = 0; i < 26; i++) VALUES[String.fromCharCode(65 + i)] = 10 + i;

/** ICAO 9303 check digit (weights 7, 3, 1). */
export function checkDigit(s: string): string {
  const w = [7, 3, 1];
  let sum = 0;
  for (let i = 0; i < s.length; i++) sum += (VALUES[s[i]!] ?? 0) * w[i % 3]!;
  return String(sum % 10);
}

const pad = (s: string, n: number) => s.padEnd(n, '<').slice(0, n);

/** Builds a valid TD1 (ID card, 3×30). */
export function td1(p: {
  code?: string;
  country: string;
  docNumber: string;
  optional1?: string;
  birth: string;
  sex: 'M' | 'F' | '<';
  expiry: string;
  nationality: string;
  optional2?: string;
  name: string;
}): string[] {
  const doc = pad(p.docNumber, 9);
  const l1 = pad(`${pad(p.code ?? 'I<', 2)}${p.country}${doc}${checkDigit(doc)}${pad(p.optional1 ?? '', 15)}`, 30);
  const head = `${p.birth}${checkDigit(p.birth)}${p.sex}${p.expiry}${checkDigit(p.expiry)}${pad(p.nationality, 3)}${pad(p.optional2 ?? '', 11)}`;
  const composite = l1.slice(5, 30) + head.slice(0, 7) + head.slice(8, 15) + head.slice(18, 29);
  const l2 = head + checkDigit(composite);
  const l3 = pad(p.name, 30);
  return [l1, l2, l3];
}

/** Builds a valid TD3 (passport, 2×44). */
export function td3(p: {
  country: string;
  name: string;
  docNumber: string;
  nationality: string;
  birth: string;
  sex: 'M' | 'F' | '<';
  expiry: string;
  personal?: string;
}): string[] {
  const l1 = pad(`P<${p.country}${p.name}`, 44);
  const doc = pad(p.docNumber, 9);
  const personal = pad(p.personal ?? '', 14);
  const personalCd = p.personal ? checkDigit(personal) : '<';
  const body =
    `${doc}${checkDigit(doc)}${pad(p.nationality, 3)}${p.birth}${checkDigit(p.birth)}${p.sex}` +
    `${p.expiry}${checkDigit(p.expiry)}${personal}${personalCd}`;
  const composite = body.slice(0, 10) + body.slice(13, 20) + body.slice(21, 43);
  return [l1, body + checkDigit(composite)];
}

/** Colombian digital cédula: the NUIP lives in optional2, not in the serial. */
export const COL_CEDULA = td1({
  code: 'IC',
  country: 'COL',
  docNumber: '000000012',
  birth: '880821',
  sex: 'F',
  expiry: '310130',
  nationality: 'COL',
  optional2: '1234567890',
  name: 'VELEZ<RUIZ<<ANA<MARIA',
});

/** A generic ID card from Spain. */
export const ESP_ID = td1({
  code: 'ID',
  country: 'ESP',
  docNumber: 'BAA000589',
  optional1: '99999999R',
  birth: '800101',
  sex: 'M',
  expiry: '310101',
  nationality: 'ESP',
  name: 'GARCIA<LOPEZ<<JUAN<CARLOS',
});

/** A passport from Mexico. */
export const MEX_PASSPORT = td3({
  country: 'MEX',
  name: 'HERNANDEZ<SOTO<<LUCIA',
  docNumber: 'G12345678',
  nationality: 'MEX',
  birth: '950517',
  sex: 'F',
  expiry: '300620',
});
