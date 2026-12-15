import { HttpErrorResponse, HttpEvent, HttpRequest, HttpResponse } from '@angular/common/http';
import { Observable, delay, of, throwError } from 'rxjs';
import { IMemberDocument } from '../../Members/models/member-detail';
import {
  IAadhaarOtpRequest,
  IAadhaarVerifyRequest,
  IBankAccountVerifyRequest,
  IFSC_PATTERN,
  IVerificationResponse,
  VerificationStatus,
} from '../models/business-sourcing';
import { similarity } from '../utils/business-sourcing-utils';
import {
  BANKS,
  MockMember,
  aadhaarDetailsOf,
  documentOf,
  groupMemberOf,
  kycStatusOf,
  mockDb,
  personalOf,
  randomId,
} from './business-sourcing-mock-db';

const SEGMENT = 'global-api/';
const LATENCY_MS = 350;
// Provider calls (OTP, Voter ID, penny drop) take a little longer, like the real ones.
const PROVIDER_LATENCY_MS = 1100;
export const MOCK_AADHAAR_OTP = '123456';

/**
 * Mock of the Business Sourcing endpoints. Loaded on demand by businessSourcingMockInterceptor, so none of this
 * (or the seed data) is in the main bundle.
 */
export function handleBusinessSourcingRequest(req: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
  const path = req.url.slice(req.url.indexOf(SEGMENT) + SEGMENT.length).split('?')[0].replace(/\/+$/, '');
  try {
    const result = route(req, path);
    if (result === NOT_FOUND) return fail(404, `Business sourcing mock has no handler for ${req.method} ${path}`);
    const latency = /kyc\/|bank-account\/verify/.test(path) ? PROVIDER_LATENCY_MS : LATENCY_MS;
    return of(new HttpResponse({ status: 200, body: result === null ? null : structuredClone(result) })).pipe(delay(latency));
  } catch (e) {
    if (e instanceof MockError) return fail(e.status, e.message);
    throw e;
  }
}

const NOT_FOUND = Symbol('not-found');

class MockError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function fail(status: number, message: string) {
  return throwError(() => new HttpErrorResponse({ status, statusText: 'Mock error', error: { message } })).pipe(delay(LATENCY_MS));
}

function memberOf(id: string): MockMember {
  const m = mockDb.members.find((x) => x.id === id);
  if (!m) throw new MockError(404, 'Member not found.');
  return m;
}

function route(req: HttpRequest<unknown>, path: string): unknown {
  const seg = path.split('/');
  const body = (req.body ?? {}) as any;
  const is = (method: string, pattern: RegExp) => req.method === method && pattern.test(path);

  // ---------- Groups ----------
  if (is('POST', /^groups\/search$/)) {
    const text = String(body.searchText ?? '').trim().toLowerCase();
    const status = String(body.status ?? '');
    const all = mockDb.groups
      .filter((g) => !status || g.status === status)
      .filter((g) => !text || g.name.toLowerCase().includes(text) || g.code.toLowerCase().includes(text));
    const size = Number(body.pageSize ?? 10);
    const index = Number(body.pageIndex ?? 0);
    return {
      totalRecords: all.length,
      results: all.slice(index * size, index * size + size).map((g) => ({
        id: g.id,
        code: g.code,
        name: g.name,
        branchName: g.branchName,
        areaName: g.areaName,
        creditOfficerName: g.creditOfficerName,
        collectionDay: g.collectionDay,
        collectionDayName: ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][g.collectionDay],
        collectionTime: g.collectionTime,
        formationDate: g.formationDate,
        status: g.status,
      })),
    };
  }
  if (is('POST', /^groups\/kyc-summary$/)) {
    const ids = (body.groupIds as string[] | undefined) ?? [];
    return ids.map((groupId) => {
      const statuses = mockDb.members.filter((m) => m.groupId === groupId).map(kycStatusOf);
      const verified = statuses.filter((k) => k.aadhaar.verified && k.voterId.verified).length;
      return { groupId, members: statuses.length, verified, pending: statuses.length - verified };
    });
  }
  if (is('GET', /^groups\/[^/]+\/members\/kyc-status$/)) {
    return mockDb.members.filter((m) => m.groupId === seg[1]).map(kycStatusOf);
  }
  if (is('GET', /^groups\/[^/]+\/members$/)) {
    const all = mockDb.members.filter((m) => m.groupId === seg[1]);
    return { members: all.map(groupMemberOf), totalRecords: all.length, canManage: true };
  }
  // Same as the API: SearchParam body (searchText: name, code, mobile, last 4 Aadhaar digits; pageIndex from 0)
  if (is('POST', /^groups\/[^/]+\/members\/search$/)) {
    const text = String(body?.searchText ?? '').trim().toLowerCase();
    const all = mockDb.members
      .filter((m) => m.groupId === seg[1])
      .filter((m) => !text || [m.fullName, m.code ?? '', m.mobileNo].some((v) => v.toLowerCase().includes(text)) || (/^\d{4}$/.test(text) && m.aadhaarNumber.endsWith(text)));
    const size = Number(body?.pageSize ?? 0);
    if (size < 1 || size > 100) throw new MockError(400, "'Page Size' must be between 1 and 100.");
    const index = Number(body?.pageIndex ?? 0);
    return { members: all.slice(index * size, index * size + size).map(groupMemberOf), totalRecords: all.length, canManage: true };
  }
  if (is('GET', /^groups\/[^/]+$/)) {
    const g = mockDb.groups.find((x) => x.id === seg[1]);
    if (!g) throw new MockError(404, 'Group not found.');
    return g;
  }

  // ---------- Member data ----------
  if (is('GET', /^kyc-documents$/)) return mockDb.kycDocuments;
  if (is('GET', /^members\/personal-details\/[^/]+$/)) return personalOf(memberOf(seg[2]));
  if (is('GET', /^members\/documents\/[^/]+$/)) return memberOf(seg[2]).documents;
  if (is('PUT', /^members\/documents\/[^/]+$/)) return saveDocuments(memberOf(seg[2]), req.body as FormData);
  if (is('GET', /^members\/[^/]+\/kyc-status$/)) return kycStatusOf(memberOf(seg[1]));

  // ---------- Aadhaar eKYC ----------
  if (is('POST', /^members\/[^/]+\/kyc\/aadhaar\/otp$/)) return sendOtp(memberOf(seg[1]), body);
  if (is('POST', /^members\/[^/]+\/kyc\/aadhaar\/verify$/)) return verifyOtp(memberOf(seg[1]), body);

  // ---------- Voter ID ----------
  if (is('POST', /^members\/[^/]+\/kyc\/voter-id$/)) return verifyVoter(memberOf(seg[1]), String(body.epicNumber ?? ''));

  // ---------- Bank account ----------
  if (is('GET', /^members\/[^/]+\/bank-account$/)) return memberOf(seg[1]).bankAccount;
  if (is('POST', /^members\/[^/]+\/bank-account\/verify$/)) return verifyBank(memberOf(seg[1]), body);
  if (is('POST', /^members\/[^/]+\/bank-account\/upi-link$/)) return createUpiLink(memberOf(seg[1]), body?.accountHolderName ?? null);
  if (is('POST', /^members\/[^/]+\/bank-account\/upi-link\/[^/]+\/status$/)) return upiLinkStatus(memberOf(seg[1]), seg[4]);

  return NOT_FOUND;
}

function sendOtp(m: MockMember, req: IAadhaarOtpRequest) {
  if (!req.consent) throw new MockError(400, 'The member consent is required.');
  if (!/^[2-9]\d{11}$/.test(req.aadhaarNumber ?? '')) throw new MockError(400, 'Invalid Aadhaar number.');
  if (!/^[6-9]\d{9}$/.test(req.mobileNo ?? '')) throw new MockError(400, 'Invalid mobile number.');
  const referenceId = randomId('0790');
  mockDb.otps = mockDb.otps.filter((o) => o.memberId !== m.id);
  mockDb.otps.push({ referenceId, memberId: m.id, aadhaarNumber: req.aadhaarNumber, expiresAt: Date.now() + 120_000 });
  const mobile = req.mobileNo;
  return { referenceId, maskedMobile: `${mobile.slice(0, 2)}XXX XX${mobile.slice(-3)}`, expiresInSeconds: 120, isMock: true };
}

function verifyOtp(m: MockMember, req: IAadhaarVerifyRequest) {
  const otp = mockDb.otps.find((o) => o.referenceId === req.referenceId && o.memberId === m.id);
  if (!otp) throw new MockError(400, 'The OTP request was not found. Send the OTP again.');
  if (otp.expiresAt < Date.now()) return { verified: false, isMock: true, message: 'The OTP has expired.', details: null, documentSaved: false };
  if (req.otp !== MOCK_AADHAAR_OTP) {
    return { verified: false, isMock: true, message: 'The OTP is not correct (mock: use 123456).', details: null, documentSaved: false };
  }
  mockDb.otps = mockDb.otps.filter((o) => o !== otp);
  m.aadhaarNumber = otp.aadhaarNumber;
  m.aadhaarVerifiedOn = new Date().toISOString();
  m.aadhaarDetails = aadhaarDetailsOf(m);
  const aadhaarType = mockDb.kycDocuments[0].id;
  m.documents = m.documents.filter((d) => d.kycDocumentId !== aadhaarType);
  m.documents.push(documentOf(m, aadhaarType, `XXXXXXXX${m.aadhaarNumber.slice(-4)}`, true));
  return { verified: true, isMock: true, message: 'Aadhaar verified (mock eKYC).', details: m.aadhaarDetails, documentSaved: true };
}

function verification(
  type: string,
  m: MockMember,
  status: VerificationStatus,
  input: string,
  inputName: string | null,
  resultName: string | null,
  result: Record<string, any> | null,
  errorMessage: string | null,
): IVerificationResponse {
  const now = new Date().toISOString();
  return {
    id: randomId('7e71'),
    provider: 'MockProvider',
    verificationType: type,
    verificationId: randomId('7e72'),
    providerReferenceId: `MOCK-${Math.floor(Math.random() * 1e8)}`,
    status,
    providerStatus: status === 'Valid' ? 'SUCCESS' : status === 'Invalid' ? 'INVALID' : 'ERROR',
    inputIdentifier: input,
    inputName,
    resultName,
    errorMessage,
    result,
    linkedType: 'Member',
    linkedId: m.id,
    createdOn: now,
    completedOn: now,
  };
}

// EPIC ending in 0000000 → Invalid (no record); starting with ERR → Failed (provider down); otherwise Valid.
function verifyVoter(m: MockMember, epic: string) {
  epic = epic.trim().toUpperCase();
  if (!/^[A-Z]{3}[0-9]{7}$/.test(epic)) throw new MockError(400, 'Invalid EPIC number.');
  if (epic.startsWith('ERR')) {
    return { verification: verification('VoterId', m, 'Failed', epic, m.fullName, null, null, 'The Voter ID service is not responding.'), nameMatches: false, documentSaved: false, photoSaved: false };
  }
  if (epic.endsWith('0000000')) {
    return { verification: verification('VoterId', m, 'Invalid', epic, m.fullName, null, null, 'No record found for this EPIC number.'), nameMatches: false, documentSaved: false, photoSaved: false };
  }
  const age = new Date().getFullYear() - Number(m.dateOfBirth.slice(0, 4));
  const result = {
    epic_number: epic,
    name: m.fullName,
    relation_type: m.relation,
    relation_name: m.guardianName,
    age,
    gender: 'F',
    // The electoral roll writes the address a little differently from UIDAI.
    address: `${m.village}, ${m.postOffice}, Cooch Behar, West Bengal ${m.pinCode}`,
    state: 'West Bengal',
    district: 'Cooch Behar',
    assembly_constituency_number: '7',
    assembly_constituency_name: m.policeStation,
    part_number: String(100 + (parseInt(epic.slice(-3), 10) % 90)),
  };
  m.voterEpic = epic;
  m.voterVerifiedOn = new Date().toISOString();
  const voterType = mockDb.kycDocuments[1].id;
  if (!m.documents.some((d) => d.kycDocumentId === voterType)) m.documents.push(documentOf(m, voterType, epic, true));
  return {
    verification: verification('VoterId', m, 'Valid', epic, m.fullName, m.fullName, result, null),
    nameMatches: true,
    documentSaved: true,
    photoSaved: false,
  };
}

// Account number ending 0000 → Invalid; ending 9999 → Failed; otherwise ₹1 credited.
function verifyBank(m: MockMember, req: IBankAccountVerifyRequest) {
  const ifsc = (req.ifsc ?? '').toUpperCase();
  if (!/^\d{9,18}$/.test(req.accountNumber ?? '')) throw new MockError(400, 'Invalid account number.');
  if (!IFSC_PATTERN.test(ifsc)) throw new MockError(400, 'Invalid IFSC.');
  const input = `${req.accountNumber}/${ifsc}`;
  if (req.accountNumber.endsWith('9999')) {
    return { verification: verification('BankAccount', m, 'Failed', input, req.accountHolderName, null, null, 'The bank did not respond. Please retry.'), nameMatchScore: null, nameMatches: false, saved: false, bankAccount: null };
  }
  if (req.accountNumber.endsWith('0000')) {
    return { verification: verification('BankAccount', m, 'Invalid', input, req.accountHolderName, null, null, 'Account does not exist or is closed.'), nameMatchScore: null, nameMatches: false, saved: false, bankAccount: null };
  }
  const nameAtBank = m.fullName.toUpperCase();
  const score = similarity(nameAtBank, req.accountHolderName) ?? 0;
  const bankName = BANKS[ifsc.slice(0, 4)] ?? `${ifsc.slice(0, 4)} Bank`;
  const v = verification('BankAccount', m, 'Valid', input, req.accountHolderName, nameAtBank, { account_exists: true, name_at_bank: nameAtBank, amount_deposited: 1, bank_name: bankName, branch: m.policeStation, city: 'Cooch Behar' }, null);
  m.bankAccount = {
    id: randomId('ba0c'),
    memberId: m.id,
    maskedAccountNumber: `${'X'.repeat(Math.max(0, req.accountNumber.length - 4))}${req.accountNumber.slice(-4)}`,
    ifsc,
    bankName,
    branchName: m.policeStation,
    city: 'Cooch Behar',
    accountType: req.accountType,
    accountHolderName: req.accountHolderName,
    nameAtBank,
    nameMatchScore: score,
    nameMatchResult: score >= 80 ? 'Match' : 'Mismatch',
    isVerified: true,
    verifiedOn: new Date().toISOString(),
    verificationId: v.verificationId,
  };
  return { verification: v, nameMatchScore: score, nameMatches: score >= 80, saved: true, bankAccount: m.bankAccount };
}

// ---------- Reverse penny drop (UPI link) ----------
// The mock "member" pays 15 seconds after the link is created (holder name containing "expire" never pays: the
// link runs out after 60 seconds instead of 10 minutes). No QR image in the mock: the page shows the link.
const upiLinks = new Map<string, { memberId: string; name: string; createdAt: number; verification: IVerificationResponse }>();
const MOCK_PAY_AFTER_MS = 15_000;

function createUpiLink(m: MockMember, accountHolderName: string | null) {
  const name = (accountHolderName ?? '').trim() || m.fullName;
  const expires = /expire/i.test(name);
  const v = verification('ReversePennyDrop', m, 'Pending', '', name, null, null, null);
  v.providerStatus = 'CREATED';
  v.completedOn = null;
  upiLinks.set(v.id, { memberId: m.id, name, createdAt: Date.now(), verification: v });
  const pa = `mock@upi&pn=Cashfree&tn=BAV&am=1.00&cu=INR&tr=${v.providerReferenceId}`;
  return {
    verification: v,
    upiLink: `upi://pay?pa=${pa}`,
    gpay: `tez://upi/pay?pa=${pa}`,
    phonePe: `phonepe://pay?pa=${pa}`,
    paytm: `paytmmp://pay?pa=${pa}`,
    bhim: `bhim://upi://pay?pa=${pa}`,
    qrCode: null,
    paymentPageUrl: null,
    expiresInSeconds: expires ? 60 : 600,
  };
}

function upiLinkStatus(m: MockMember, verificationId: string) {
  const link = upiLinks.get(verificationId);
  if (!link || link.memberId !== m.id) throw new MockError(404, 'Verification not found');
  const v = link.verification;
  if (v.status === 'Valid') return { verification: v, nameMatchScore: m.bankAccount?.nameMatchScore ?? null, nameMatches: true, saved: true, bankAccount: m.bankAccount };
  if (/expire/i.test(link.name) || Date.now() - link.createdAt < MOCK_PAY_AFTER_MS) {
    return { verification: v, nameMatchScore: null, nameMatches: false, saved: false, bankAccount: null };
  }
  // Paid: the account the Rs 1 came from
  const ifsc = 'UBKG0000123';
  const account = String(Math.floor(1e11 + Math.random() * 9e11));
  const nameAtBank = m.fullName.toUpperCase();
  const score = similarity(nameAtBank, link.name) ?? 0;
  Object.assign(v, {
    status: 'Valid',
    providerStatus: 'SUCCESS',
    resultName: nameAtBank,
    completedOn: new Date().toISOString(),
    result: { bank_account: account, ifsc, upi: 'member@upi', name_at_bank: nameAtBank, utr: String(Date.now()).slice(-12), status: 'SUCCESS', name_match_score: String(score), account_type: 'SAVINGS' },
  });
  m.bankAccount = {
    id: randomId('ba0c'),
    memberId: m.id,
    maskedAccountNumber: `${'X'.repeat(account.length - 4)}${account.slice(-4)}`,
    ifsc,
    bankName: null,
    branchName: null,
    city: null,
    accountType: 'Savings',
    accountHolderName: link.name,
    nameAtBank,
    nameMatchScore: score,
    nameMatchResult: null,
    isVerified: true,
    verifiedOn: new Date().toISOString(),
    verificationId: v.verificationId,
  };
  return { verification: v, nameMatchScore: score, nameMatches: score >= 80, saved: true, bankAccount: m.bankAccount };
}

// Reads the same FormData the KYC tab sends (documents[i].field) and keeps attached files as blob URLs.
function saveDocuments(m: MockMember, form: FormData) {
  if (!(form instanceof FormData)) throw new MockError(400, 'Expected form data.');
  const rows = new Map<number, Record<string, FormDataEntryValue>>();
  form.forEach((value, key) => {
    const match = /^documents\[(\d+)\]\.(\w+)$/.exec(key);
    if (!match) return;
    const i = Number(match[1]);
    rows.set(i, { ...(rows.get(i) ?? {}), [match[2]]: value });
  });
  const previous = m.documents;
  m.documents = [...rows.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, r]): IMemberDocument => {
      const old = previous.find((d) => d.id === r['id']);
      const type = mockDb.kycDocuments.find((t) => t.id === r['kycDocumentId']);
      const front = r['fontSideFile'] instanceof File ? (r['fontSideFile'] as File) : null;
      const back = r['backSideFile'] instanceof File ? (r['backSideFile'] as File) : null;
      return {
        ...(old ?? documentOf(m, String(r['kycDocumentId'] ?? ''), '', false)),
        kycDocumentId: String(r['kycDocumentId'] ?? ''),
        kycDocumentName: type?.name ?? '',
        documentNo: String(r['documentNo'] ?? ''),
        isVerify: r['isVerify'] === 'true',
        remarks: String(r['remarks'] ?? ''),
        fontSideFileName: front?.name ?? String(r['fontSideFileName'] ?? ''),
        fontSideFileSequence: front ? String(Date.now()) : String(r['fontSideFileSequence'] ?? old?.fontSideFileSequence ?? ''),
        fontSideFileUrl: front ? URL.createObjectURL(front) : r['fontSideFileName'] ? (old?.fontSideFileUrl ?? '') : '',
        backSideFileName: back?.name ?? String(r['backSideFileName'] ?? ''),
        backSideFileSequence: back ? String(Date.now() + 1) : String(r['backSideFileSequence'] ?? old?.backSideFileSequence ?? ''),
        backSideFileUrl: back ? URL.createObjectURL(back) : r['backSideFileName'] ? (old?.backSideFileUrl ?? '') : '',
      };
    });
  return 'KYC documents saved successfully.';
}
