export interface ParsedFbInquiry {
  guestName: string | null;
  phone: string | null;
  email: string | null;
  checkInDate: string | null; // YYYY-MM-DD
  checkOutDate: string | null; // YYYY-MM-DD
  guestCount: number | null;
  unitHint: string | null;
  warnings: string[];
}

const MONTHS: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function toIsoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function resolveYear(month: number, day: number, refDate: Date, explicitYear?: number): number {
  if (explicitYear) return explicitYear;
  const refY = refDate.getUTCFullYear();
  const refM = refDate.getUTCMonth() + 1;
  const refD = refDate.getUTCDate();
  if (month < refM || (month === refM && day < refD - 1)) {
    return refY + 1;
  }
  return refY;
}

/**
 * Deterministic, safe parser for untrusted FB Messenger inquiry text.
 * Supports common PH/EN patterns like:
 * - "Dec 15-17", "Dec 15 to Dec 17", "December 15 - 17, 2026", "2026-12-15 to 2026-12-17", "12/15-12/17"
 * - "8 pax", "for 6 guests", "6 kami", "6 persons"
 * - "+639171234567", "0917-123-4567", "0917 123 4567"
 */
export function parseFbInquiryText(
  rawText: string,
  unitCandidates: Array<{ id: string; name: string; code: string; propertyName?: string }> = [],
  referenceDate: Date = new Date()
): ParsedFbInquiry {
  const text = rawText.slice(0, 4000).trim();
  const warnings: string[] = [];

  // 1. Email
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const email = emailMatch ? emailMatch[0].toLowerCase() : null;

  // 2. Philippine / international phone
  const phoneMatch = text.match(/(?:\+?63|0)\s*9\d{2}[\s-]?\d{3}[\s-]?\d{4}/);
  const phone = phoneMatch
    ? phoneMatch[0].replace(/[\s-]/g, "").replace(/^09/, "+639").replace(/^639/, "+639")
    : null;

  // 3. Guest count (pax / guests / persons / adults / kami)
  let guestCount: number | null = null;
  const paxMatch =
    text.match(/\b(\d{1,2})\s*(?:pax|guests?|persons?|adults?|people|katao|kami)\b/i) ??
    text.match(/\b(?:for|good\s+for)\s+(\d{1,2})\b/i);
  if (paxMatch) {
    const n = Number(paxMatch[1]);
    if (n >= 1 && n <= 100) guestCount = n;
  }

  // 4. Dates
  let checkInDate: string | null = null;
  let checkOutDate: string | null = null;

  // Pattern A: ISO YYYY-MM-DD ... YYYY-MM-DD
  const isoMatches = text.match(/\b\d{4}-\d{2}-\d{2}\b/g);
  if (isoMatches && isoMatches.length >= 2) {
    checkInDate = isoMatches[0];
    checkOutDate = isoMatches[1];
  }

  // Pattern B: Month Name Day - [Month Name] Day [, YYYY]
  if (!checkInDate) {
    const monthNames = Object.keys(MONTHS).join("|");
    const mRange = text.match(
      new RegExp(
        `\\b(${monthNames})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:-|to|–|—|until)\\s*(?:(${monthNames})\\.?\\s+)?(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(20\\d{2}))?\\b`,
        "i"
      )
    );
    if (mRange) {
      const m1 = MONTHS[mRange[1].toLowerCase()];
      const d1 = Number(mRange[2]);
      const m2 = mRange[3] ? MONTHS[mRange[3].toLowerCase()] : m1;
      const d2 = Number(mRange[4]);
      const explicitYear = mRange[5] ? Number(mRange[5]) : undefined;
      const y1 = resolveYear(m1, d1, referenceDate, explicitYear);
      const y2 = m2 < m1 ? y1 + 1 : y1;
      checkInDate = toIsoDate(y1, m1, d1);
      checkOutDate = toIsoDate(y2, m2, d2);
    }
  }

  // Pattern C: MM/DD - MM/DD
  if (!checkInDate) {
    const slashRange = text.match(
      /\b(\d{1,2})\/(\d{1,2})(?:\/(20\d{2}))?\s*(?:-|to|–|—)\s*(\d{1,2})\/(\d{1,2})(?:\/(20\d{2}))?\b/i
    );
    if (slashRange) {
      const m1 = Number(slashRange[1]);
      const d1 = Number(slashRange[2]);
      const y1 = resolveYear(m1, d1, referenceDate, slashRange[3] ? Number(slashRange[3]) : undefined);
      const m2 = Number(slashRange[4]);
      const d2 = Number(slashRange[5]);
      const y2 = slashRange[6] ? Number(slashRange[6]) : m2 < m1 ? y1 + 1 : y1;
      checkInDate = toIsoDate(y1, m1, d1);
      checkOutDate = toIsoDate(y2, m2, d2);
    }
  }

  if (!checkInDate || !checkOutDate || checkOutDate <= checkInDate) {
    warnings.push("Could not confidently detect check-in and check-out dates. Please select dates manually.");
    if (checkInDate && checkOutDate && checkOutDate <= checkInDate) {
      checkOutDate = null;
    }
  }

  // 5. Guest name (labeled or "I'm / My name is / Name:")
  let guestName: string | null = null;
  const nameMatch =
    text.match(/(?:name|guest)\s*[:\-]\s*([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+){0,3})/i) ??
    text.match(/(?:i'm|i am|this is|ako si)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+){0,2})/i);
  if (nameMatch) {
    guestName = nameMatch[1].trim();
  }

  // 6. Unit / property hint
  const lower = text.toLowerCase();
  let unitHint: string | null = null;
  for (const u of unitCandidates) {
    if (
      lower.includes(u.name.toLowerCase()) ||
      (u.code.length >= 3 && lower.includes(u.code.toLowerCase()))
    ) {
      unitHint = u.id;
      break;
    }
  }

  if (!guestCount) warnings.push("Guest count not detected (defaulting to 2).");
  if (!phone && !email) warnings.push("No phone number or email detected in message.");

  return {
    guestName,
    phone,
    email,
    checkInDate,
    checkOutDate,
    guestCount,
    unitHint,
    warnings,
  };
}
