import { IMemberKycStatus } from '../models/business-sourcing';

// A member is KYC verified once Aadhaar and the additional photo ID (Voter ID) are verified.
export function isKycVerified(kyc: IMemberKycStatus | null | undefined): boolean {
  if (!kyc) return false;
  return (kyc.aadhaar?.verified && kyc.voterId?.verified) || kyc.stage === 'BankAccount' || kyc.stage === 'Completed';
}

export function initials(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return ((parts[0][0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : (parts[0][1] ?? ''))).toUpperCase();
}

// 'XXXX XXXX 1306' from a full number, a masked number or nothing.
export function maskAadhaar(value: string | null | undefined): string {
  const digits = (value ?? '').replace(/\D/g, '');
  if (digits.length < 4) return 'XXXX XXXX ----';
  return `XXXX XXXX ${digits.slice(-4)}`;
}

// '98XXX XX157' (keeps the first 2 and the last 3 digits).
export function maskMobile(value: string | null | undefined): string {
  const digits = (value ?? '').replace(/\D/g, '').slice(-10);
  if (digits.length !== 10) return value || '—';
  return `${digits.slice(0, 2)}XXX XX${digits.slice(-3)}`;
}

// 'XXXX XXXX 2847' from a masked account number like 'XXXXXXXX2847'.
export function maskAccount(value: string | null | undefined): string {
  const digits = (value ?? '').replace(/\D/g, '');
  return `XXXX XXXX ${digits.slice(-4) || '----'}`;
}

// The colour set of a card, picked from its text so the same group always gets the same colour.
export const CARD_TONES = [
  { avatar: 'from-violet-400 to-indigo-500', chip: 'bg-violet-50 text-violet-600 border-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:border-violet-400/20', glow: 'from-violet-200/60' },
  { avatar: 'from-teal-400 to-emerald-500', chip: 'bg-teal-50 text-teal-600 border-teal-200 dark:bg-teal-500/10 dark:text-teal-300 dark:border-teal-400/20', glow: 'from-teal-200/60' },
  { avatar: 'from-amber-400 to-orange-500', chip: 'bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-400/20', glow: 'from-amber-200/60' },
  { avatar: 'from-green-400 to-emerald-600', chip: 'bg-green-50 text-green-700 border-green-200 dark:bg-green-500/10 dark:text-green-300 dark:border-green-400/20', glow: 'from-green-200/60' },
  { avatar: 'from-sky-400 to-blue-500', chip: 'bg-sky-50 text-sky-600 border-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:border-sky-400/20', glow: 'from-sky-200/60' },
  { avatar: 'from-rose-400 to-pink-500', chip: 'bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-400/20', glow: 'from-rose-200/60' },
];

export function toneOf(text: string | null | undefined) {
  let h = 0;
  for (const c of text ?? '') h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return CARD_TONES[h % CARD_TONES.length];
}

// Age in full years on today's date.
export function ageFrom(dateOfBirth: string | Date | null | undefined): number | null {
  if (!dateOfBirth) return null;
  const dob = new Date(dateOfBirth);
  if (isNaN(dob.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  if (now.getMonth() < dob.getMonth() || (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate())) age--;
  return age;
}

// ===========================
// Cross-check (Aadhaar vs Voter ID): a simple normalized string similarity, 0-100.
// ===========================
const STOP_WORDS = new Set(['vill', 'village', 'po', 'ps', 'dist', 'district', 'post', 'office', 'p', 's', 'o', 'w', 'd', 'c', 'of', 'the', 'and']);

function normalize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !STOP_WORDS.has(t));
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = temp;
    }
  }
  return prev[b.length];
}

// Blend of token overlap (order does not matter) and edit distance on the joined text (spelling slips).
export function similarity(a: string | null | undefined, b: string | null | undefined): number | null {
  if (!a?.trim() || !b?.trim()) return null;
  const ta = normalize(a);
  const tb = normalize(b);
  if (!ta.length || !tb.length) return null;
  const setB = new Set(tb);
  const common = ta.filter((t) => setB.has(t)).length;
  const overlap = (2 * common) / (ta.length + tb.length);
  const ja = [...ta].sort().join(' ');
  const jb = [...tb].sort().join(' ');
  const edit = 1 - levenshtein(ja, jb) / Math.max(ja.length, jb.length);
  return Math.round(Math.max(overlap, edit) * 100);
}

// Age match: 100 when equal, 15 points off per year of difference.
export function ageSimilarity(a: number | null, b: number | null): number | null {
  if (a == null || b == null) return null;
  return Math.max(0, 100 - Math.abs(a - b) * 15);
}

// Reads a value from the provider JSON whatever its casing/naming (name, Name, father_name ...).
export function pickResult(result: Record<string, any> | null | undefined, ...keys: string[]): string | null {
  if (!result) return null;
  const flat: Record<string, any> = {};
  const walk = (o: any) => {
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) {
      const key = k.toLowerCase().replace(/[^a-z]/g, '');
      if (v && typeof v === 'object' && !Array.isArray(v)) walk(v);
      else if (!(key in flat)) flat[key] = v;
    }
  };
  walk(result);
  for (const k of keys) {
    const v = flat[k.toLowerCase().replace(/[^a-z]/g, '')];
    if (v !== undefined && v !== null && v !== '') return String(v);
  }
  return null;
}

export function photoSrc(photo: string | null | undefined): string | null {
  if (!photo) return null;
  if (/^(https?:|data:|blob:)/.test(photo)) return photo;
  return `data:image/jpeg;base64,${photo}`;
}
