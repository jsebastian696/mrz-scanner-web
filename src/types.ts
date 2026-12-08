/** MRZ layouts defined by ICAO Doc 9303 that this library reads. */
export type MrzFormat = 'TD1' | 'TD2' | 'TD3';

/** Normalized sex. `U` = unknown / unspecified (`<` or `X` in the MRZ). */
export type MrzSex = 'M' | 'F' | 'U';

/**
 * The result of reading a Machine Readable Zone, normalized so you can fill a
 * form without knowing anything about ICAO 9303.
 */
export interface MrzResult {
  /** `TD1` = ID card (3×30), `TD2` = 2×36, `TD3` = passport (2×44). */
  format: MrzFormat;
  /** Document code as printed, e.g. `IC`, `ID`, `P`. */
  documentCode: string;
  /** Issuing state, ISO 3166-1 alpha-3 (e.g. `COL`, `ESP`, `D` for Germany). */
  issuingCountry: string;
  /** Document (serial) number as printed in the MRZ, without fillers. */
  documentNumber: string;
  /** Optional / personal number field, without fillers. Empty if absent. */
  personalNumber: string;
  /**
   * Best guess of the number a person would type in a form. Usually equals
   * `documentNumber`, but some countries put the citizen number elsewhere —
   * e.g. the Colombian digital cédula keeps the NUIP in the optional field.
   */
  idNumber: string;
  /** All surnames, space separated. */
  surnames: string;
  /** All given names, space separated. */
  givenNames: string;
  /** First surname (handy for Spanish-style forms). */
  lastName1: string;
  /** Remaining surnames. */
  lastName2: string;
  /** First given name. */
  firstName1: string;
  /** Remaining given names. */
  firstName2: string;
  /** ISO date `YYYY-MM-DD`, or `''` if unreadable. */
  birthDate: string;
  /** ISO date `YYYY-MM-DD`, or `''` if unreadable. */
  expiryDate: string;
  sex: MrzSex;
  /** Nationality, ISO 3166-1 alpha-3. */
  nationality: string;
  /** `true` when every check digit validated. */
  valid: boolean;
  /** The MRZ lines that produced this result (after OCR clean-up). */
  lines: string[];
}

/** A rectangle expressed as fractions (0..1) of a container. */
export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
