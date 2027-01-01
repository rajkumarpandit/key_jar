import type { Worker } from 'tesseract.js';
import type { IdCategory } from '../types/vault.ts';

export interface ParsedCardFields {
  serviceName?: string;
  idNumber?: string;
  issueDate?: string;
  expiryDate?: string;
  details: Record<string, string>;
}

/**
 * Returns a `YYYY-MM-DD` value only if it is a real calendar date, otherwise ''. A date input
 * cannot hold anything else: it shows blank and wipes whatever is typed into it.
 */
export function validIsoDate(value: string): string {
  const time = /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T00:00:00Z`) : NaN;
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value) ? value : '';
}

/**
 * Converts common `DD/MM/YYYY`, `DD-MM-YYYY`, or `MM/YY` date strings into `YYYY-MM-DD`.
 * Impossible dates and years outside 1900–2099 (usually misreads) are rejected.
 */
function toIsoDate(raw: string): string | undefined {
  const full = raw.match(/\b(\d{2})[/-](\d{2})[/-](\d{4})\b/);
  const iso = raw.match(/\b(\d{4})[/-](\d{2})[/-](\d{2})\b/);
  const mmYy = raw.match(/\b(0[1-9]|1[0-2])\/(\d{2})\b/);

  let date = '';
  if (full) date = `${full[3]}-${full[2]}-${full[1]}`;
  else if (iso) date = `${iso[1]}-${iso[2]}-${iso[3]}`;
  else if (mmYy) date = `20${mmYy[2]}-${mmYy[1]}-01`;

  return /^(19|20)/.test(date) ? validIsoDate(date) || undefined : undefined;
}

function extractAllDates(text: string): string[] {
  const matches = text.match(/\b(?:\d{4}[/-]\d{2}[/-]\d{2}|\d{2}[/-]\d{2}[/-]\d{4})\b/g) ?? [];
  return matches
    .map((m) => toIsoDate(m))
    .filter((d): d is string => Boolean(d));
}

function countDetectedFields(parsed: ParsedCardFields): number {
  let count = 0;
  if (parsed.serviceName) count++;
  if (parsed.idNumber) count++;
  if (parsed.issueDate) count++;
  if (parsed.expiryDate) count++;
  count += Object.keys(parsed.details).length;
  return count;
}

/** The capitalised value printed on one of the two lines under a passport field label. */
function wordsBelowLabel(lines: string[], label: RegExp): string | undefined {
  const start = lines.findIndex((l) => label.test(l));
  if (start < 0) return undefined;

  for (const line of lines.slice(start + 1).filter((l) => l.trim()).slice(0, 2)) {
    if (line.includes('<')) break; // reached the machine-readable lines
    // Mixed-case words are labels or noise; single letters are noise.
    const words = line.match(/\b[A-Z]{2,}\b/g) ?? [];
    if (words.some((w) => w.length >= 3)) {
      return words.join(line.includes(',') ? ', ' : ' ');
    }
  }
  return undefined;
}

/**
 * Indian passport numbers start with a letter, which OCR can read as a look-alike digit.
 */
function repairIndianPassportNo(upper: string): string | undefined {
  const lookAlikes: Record<string, string> = { '2': 'Z', '5': 'S', '8': 'B' };
  for (const [token] of upper.matchAll(/\b[258]\d{7}\b/g)) {
    // Skip dates whose slashes were lost.
    if (/^\d{2}(0[1-9]|1[0-2])(19|20)\d{2}$/.test(token)) continue;
    return lookAlikes[token[0]] + token.slice(1);
  }
  return undefined;
}

/** Assigns passport dates by chronology, since OCR does not always read them in order. */
function assignPassportDates(dates: string[]): {
  dob?: string;
  issueDate?: string;
  expiryDate?: string;
} {
  const sorted = [...new Set(dates)].sort();
  if (sorted.length >= 3) {
    return { dob: sorted[0], issueDate: sorted[1], expiryDate: sorted[sorted.length - 1] };
  }
  const [first, second] = sorted;
  if (second) {
    // Passports are valid for 5 or 10 years, less a day.
    const years = Math.round((Date.parse(second) - Date.parse(first)) / (365.25 * 86_400_000));
    if (years === 5 || years === 10) return { issueDate: first, expiryDate: second };
  }
  return { dob: first, issueDate: second };
}

/** The address block: from its "Address" label to the 6-digit PIN code that ends it. */
function addressFromLabel(text: string): string | undefined {
  const match = text.match(/\bAddress\s*[:;]?([\s\S]{10,300}?\b\d{6}\b)/i);
  return match?.[1].replace(/[|_~]/g, '').replace(/\s+/g, ' ').trim();
}

/** The back of an Aadhaar card has a print date and the front an issue date; skip both. */
function aadhaarBirthDate(text: string): string | undefined {
  const lines = text.split('\n');
  const birthLines = lines.filter((l) => /DOB|Birth/i.test(l));
  const otherLines = lines.filter((l) => !/print|issue/i.test(l));
  return extractAllDates([...birthLines, ...otherLines].join('\n'))[0];
}

/**
 * Extracts structured card/ID fields from OCR raw text for the chosen category.
 * Runs 100% locally in memory; no data leaves the device.
 */
export function parseCardText(rawText: string, category: IdCategory): ParsedCardFields {
  const text = rawText.replace(/\r/g, '');
  const upper = text.toUpperCase();
  const details: Record<string, string> = {};
  let serviceName: string | undefined;
  let idNumber: string | undefined;
  let issueDate: string | undefined;
  let expiryDate: string | undefined;

  const dates = extractAllDates(text);

  switch (category) {
    case 'credit_card':
    case 'metro_card': {
      const cardMatch = text.match(/\b(?:\d[ -]*?){13,19}\b/);
      if (cardMatch) {
        const digits = cardMatch[0].replace(/\D/g, '');
        if (digits.length >= 13 && digits.length <= 19) {
          idNumber = digits;
        }
      }
      const expMatch = text.match(/\b(0[1-9]|1[0-2])\/(\d{2})\b/);
      if (expMatch) {
        expiryDate = toIsoDate(expMatch[0]);
      }
      if (category === 'credit_card') {
        if (/VISA/i.test(upper)) details.network = 'Visa';
        else if (/MASTERCARD|WORLD/i.test(upper)) details.network = 'Mastercard';
        else if (/RUPAY/i.test(upper)) details.network = 'RuPay';
        else if (/AMEX|AMERICAN EXPRESS/i.test(upper)) details.network = 'Amex';
      } else {
        const kit = upper.match(/\bMTS[0-9A-Z]{6,14}\b/);
        if (kit) details.kitNo = kit[0];
      }
      break;
    }

    case 'pan': {
      const pan = upper.match(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/);
      if (pan) idNumber = pan[0];
      if (dates[0]) details.dob = dates[0];

      // Extract uppercase name lines (ignoring headers like INCOME TAX / GOVT OF INDIA / PERMANENT ACCOUNT)
      const nameCandidates = text
        .split('\n')
        .map((l) => l.trim())
        .filter(
          (l) =>
            /^[A-Z][A-Z\s.]{3,}$/.test(l) &&
            !/INCOME|TAX|DEPARTMENT|GOVT|INDIA|PERMANENT|ACCOUNT|NUMBER|SIGNATURE|CARD/.test(l) &&
            l !== idNumber,
        );
      // Without a PAN number or DOB, uppercase lines are most likely OCR noise.
      if (idNumber || details.dob) {
        if (nameCandidates[0]) details.fullName = nameCandidates[0];
        if (nameCandidates[1]) details.fathersName = nameCandidates[1];
      }
      break;
    }

    case 'aadhaar': {
      const aadhaar = text.match(/\b\d{4}\s?\d{4}\s?\d{4}\b/);
      if (aadhaar) idNumber = aadhaar[0].replace(/\s/g, '').replace(/\d{4}(?=\d)/g, '$& ');
      const dob = aadhaarBirthDate(text);
      if (dob) details.dob = dob;
      const address = addressFromLabel(text);
      if (address) details.address = address;
      if (/\bFEMALE\b/i.test(upper)) details.gender = 'Female';
      else if (/\bMALE\b/i.test(upper)) details.gender = 'Male';
      break;
    }

    case 'passport': {
      if (/\bIND\b|P<IND/.test(upper)) details.countryCode = 'IND';

      const passNo = upper.match(/\b[A-Z][0-9]{7}\b/);
      if (passNo) idNumber = passNo[0];
      else if (details.countryCode === 'IND') idNumber = repairIndianPassportNo(upper);

      const lines = text.split('\n');
      // The machine-readable line repeats the surname if the printed one is unreadable.
      const surname =
        wordsBelowLabel(lines, /Surname/i) ??
        upper.replace(/ /g, '').match(/(?:P.|<)IND([A-Z]{2,})<</)?.[1];
      const givenNames = wordsBelowLabel(lines, /Given\s*Name/i);
      const fullName = [givenNames, surname].filter(Boolean).join(' ');
      if (fullName) details.fullName = fullName;
      const placeOfBirth = wordsBelowLabel(lines, /Pla\w+ of B/i);
      if (placeOfBirth) details.placeOfBirth = placeOfBirth;
      const placeOfIssue = wordsBelowLabel(lines, /Pla\w+ of Issue/i);
      if (placeOfIssue) details.placeOfIssue = placeOfIssue;

      const passportDates = assignPassportDates(dates);
      if (passportDates.dob) details.dob = passportDates.dob;
      issueDate = passportDates.issueDate;
      expiryDate = passportDates.expiryDate;
      break;
    }

    case 'driving_licence': {
      const dl = upper.match(/\b[A-Z]{2}\d{2}\s?\d{4,11}\b/);
      if (dl) idNumber = dl[0].trim();
      const bg = upper.match(/\b(AB|A|B|O)[+-]\b/);
      if (bg) details.bloodGroup = bg[0];
      if (dates[0]) details.dob = dates[0];
      if (dates[1]) issueDate = dates[1];
      if (dates[2]) expiryDate = dates[2];
      break;
    }

    case 'vehicle_rc': {
      const reg = upper.match(/\b[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{4}\b/);
      if (reg) idNumber = reg[0];
      if (/PETROL/i.test(upper)) details.fuelColour = 'Petrol';
      else if (/DIESEL/i.test(upper)) details.fuelColour = 'Diesel';
      else if (/ELECTRIC/i.test(upper)) details.fuelColour = 'Electric';
      if (dates[0]) issueDate = dates[0];
      if (dates[1]) expiryDate = dates[1];
      break;
    }

    case 'health_card': {
      const hc = upper.match(/\b\d{4}\s*-\s*\d{3}\s*-\s*\d{3}(?:\s*-\s*[A-Z]{2})?\b/);
      if (hc) idNumber = hc[0].replace(/\s+/g, '');
      if (dates[0]) details.dob = dates[0];
      if (dates[1]) issueDate = dates[1];
      if (dates[2]) expiryDate = dates[2];
      break;
    }

    default: {
      if (dates[0]) issueDate = dates[0];
      if (dates[1]) expiryDate = dates[1];
      break;
    }
  }

  return { serviceName, idNumber, issueDate, expiryDate, details };
}

function fillMissingFields(primary: ParsedCardFields, fallback: ParsedCardFields): ParsedCardFields {
  return {
    serviceName: primary.serviceName ?? fallback.serviceName,
    idNumber: primary.idNumber ?? fallback.idNumber,
    issueDate: primary.issueDate ?? fallback.issueDate,
    expiryDate: primary.expiryDate ?? fallback.expiryDate,
    details: { ...fallback.details, ...primary.details },
  };
}

/**
 * Re-encodes the image rotated, and optionally resized so its longer side is `longSide` px.
 * Resized images stay lossless, because JPEG artefacts spoil small print.
 */
async function transformImageBlob(
  source: File | Blob,
  degrees: 0 | 90 | 180 | 270,
  longSide?: number,
): Promise<Blob> {
  const bitmap = await createImageBitmap(source);
  try {
    const scale = longSide ? longSide / Math.max(bitmap.width, bitmap.height) : 1;
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const swap = degrees === 90 || degrees === 270;
    const canvas = document.createElement('canvas');
    canvas.width = swap ? height : width;
    canvas.height = swap ? width : height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return source;

    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((degrees * Math.PI) / 180);
    ctx.drawImage(bitmap, -width / 2, -height / 2, width, height);

    return await new Promise<Blob>((resolve) => {
      canvas.toBlob((b) => resolve(b ?? source), longSide ? 'image/png' : 'image/jpeg', 0.92);
    });
  } finally {
    bitmap.close();
  }
}

const PASSPORT_SCAN_SIZE = 2400;

/**
 * Passport pages carry small, faint print and are often photographed sideways and slightly
 * tilted, so each orientation is read enlarged and deskewed until the key fields are found.
 */
async function scanPassport(worker: Worker, imageFile: File | Blob): Promise<ParsedCardFields> {
  let best = parseCardText('', 'passport');

  for (const angle of [0, 270, 90, 180] as const) {
    const image = await transformImageBlob(imageFile, angle, PASSPORT_SCAN_SIZE);
    const { data } = await worker.recognize(image, { rotateAuto: true });
    const parsed = parseCardText(data.text || '', 'passport');
    // A sideways read can be partial or clipped, so the fuller read takes precedence.
    best =
      countDetectedFields(parsed) > countDetectedFields(best)
        ? fillMissingFields(parsed, best)
        : fillMissingFields(best, parsed);

    const { fullName, dob, placeOfBirth, placeOfIssue } = best.details;
    const complete = [best.idNumber, best.issueDate, best.expiryDate, fullName, dob];
    if ([...complete, placeOfBirth, placeOfIssue].every(Boolean)) {
      break;
    }
  }

  return best;
}

/**
 * Tries 0°, 180°, 90°, and 270° until an ID number is found. Each orientation is read twice:
 * automatic layout with adaptive (Sauvola) thresholding, which copes with shaded cards on pale
 * backgrounds, then single-block layout with global thresholding.
 * Lazy-loads `tesseract.js` and runs OCR on-device.
 */
export async function scanCardImageLocally(
  imageFile: File | Blob,
  category: IdCategory,
  onProgress?: (pct: number) => void,
): Promise<ParsedCardFields> {
  const { createWorker, PSM } = await import('tesseract.js');
  const worker = await createWorker('eng', undefined, {
    logger: (msg: { status?: string; progress?: number }) => {
      if (msg.status === 'recognizing text' && typeof msg.progress === 'number') {
        onProgress?.(Math.round(msg.progress * 100));
      }
    },
  });

  try {
    const passes = [
      { tessedit_pageseg_mode: PSM.AUTO, thresholding_method: '2' },
      { tessedit_pageseg_mode: PSM.SINGLE_BLOCK, thresholding_method: '0' },
    ];
    let best = parseCardText('', category);

    if (category === 'passport') {
      await worker.setParameters(passes[0]);
      return await scanPassport(worker, imageFile);
    }
    for (const angle of [0, 180, 90, 270] as const) {
      const image = angle ? await transformImageBlob(imageFile, angle) : imageFile;
      // Each setting can read fields the other misses, so combine them per orientation.
      let parsed = parseCardText('', category);
      for (const params of passes) {
        await worker.setParameters(params);
        const attempt = await worker.recognize(image);
        parsed = fillMissingFields(parsed, parseCardText(attempt.data.text || '', category));
      }
      if (parsed.idNumber) {
        return parsed;
      }
      if (countDetectedFields(parsed) > countDetectedFields(best)) {
        best = parsed;
      }
    }

    return best;
  } finally {
    await worker.terminate();
  }
}
