/*
 * In-memory stand-in for the Business Sourcing endpoints of global-api.
 *
 * Only used while `useBusinessSourcingMocks` is true in the environment, and only for requests sent by the
 * Business Sourcing screens (BUSINESS_SOURCING_REQUEST context). Changes live for the lifetime of the tab.
 * 8 groups of Cooch Behar (West Bengal) with 12 members each, a mix of KYC verified / Aadhaar only / pending.
 * Every person is fictional. Delete this folder once the backend endpoints are live.
 */
import { IMemberDocument, IMemberPersonalInfo, KycDocument } from '../../Members/models/member-detail';
import { IAadhaarDetails, IMemberBankAccount, IMemberKycStatus, KycStage } from '../models/business-sourcing';
import { IGroupDetail, IGroupMemberItem } from '../models/group';

// Deterministic random numbers so the demo data is the same on every reload.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261215);
const intBetween = (min: number, max: number) => Math.floor(min + rand() * (max - min + 1));
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];
const fixedId = (prefix: string, n: number) => `${prefix}${n.toString(16).padStart(4, '0')}-0000-4000-8000-000000000000`;

export interface MockMember {
  id: string;
  code: string;
  fullName: string;
  guardianName: string;
  relation: 'Husband' | 'Father';
  gender: 'Female';
  dateOfBirth: string;
  mobileNo: string;
  village: string;
  postOffice: string;
  policeStation: string;
  pinCode: string;
  groupId: string;
  aadhaarNumber: string;
  aadhaarVerifiedOn: string | null;
  voterEpic: string | null;
  voterVerifiedOn: string | null;
  bankAccount: IMemberBankAccount | null;
  documents: IMemberDocument[];
  aadhaarDetails: IAadhaarDetails | null;
}

export interface MockOtp {
  referenceId: string;
  memberId: string;
  aadhaarNumber: string;
  expiresAt: number;
}

export interface MockDb {
  groups: IGroupDetail[];
  members: MockMember[];
  kycDocuments: KycDocument[];
  otps: MockOtp[];
}

const GROUPS: [string, string, string, string, string][] = [
  // name, area, police station, post office, pin
  ['Abutara K', 'Bamanhat', 'Dinhata', 'Bamanhat', '736168'],
  ['Maa Tara SHG', 'Bamanhat', 'Dinhata', 'Bamanhat', '736168'],
  ['Pragati Mahila', 'Gitaldaha', 'Dinhata', 'Gitaldaha', '736176'],
  ['Sabuj Sathi', 'Sitai', 'Sitai', 'Sitai', '736167'],
  ['Jagaran Group', 'Okrabari', 'Dinhata', 'Okrabari', '736135'],
  ['Ujjwala SHG', 'Nazirhat', 'Dinhata', 'Nazirhat', '736165'],
  ['Annapurna Mahila', 'Bhetaguri', 'Dinhata', 'Bhetaguri', '736135'],
  ['Ma Durga SHG', 'Sahebganj', 'Dinhata', 'Sahebganj', '736134'],
];
const GROUP_CODES = ['97510GA40', '97510GA41', '97510GA45', '97510GA52', '97510GA58', '97510GA60', '97510GA63', '97510GA67'];

const FIRST_NAMES = [
  'Rina', 'Shahera', 'Minati', 'Rahima', 'Sabita', 'Anjali', 'Mousumi', 'Rupali', 'Jayanti', 'Laxmi', 'Nasima', 'Champa',
  'Sumitra', 'Purnima', 'Kakali', 'Rekha', 'Mamoni', 'Fatema', 'Shefali', 'Gita', 'Bulbuli', 'Archana', 'Tapasi', 'Sharmila',
  'Jharna', 'Putul', 'Sonali', 'Malati', 'Ayesha', 'Rehana', 'Kalpana', 'Dipali',
];
const MUSLIM_FIRST = new Set(['Rina', 'Shahera', 'Rahima', 'Nasima', 'Fatema', 'Bulbuli', 'Ayesha', 'Rehana']);
const HINDU_SURNAMES = ['Das', 'Barman', 'Roy', 'Sarkar', 'Burman', 'Adhikary', 'Ray', 'Pramanik', 'Saha', 'Sen', 'Debnath', 'Mondal'];
const MUSLIM_SURNAMES = ['Begum', 'Banu', 'Bibi', 'Khatun'];
const HUSBANDS_HINDU = ['Subrata', 'Tapan', 'Haripada', 'Nikhil', 'Bimal', 'Gopal', 'Ratan', 'Swapan', 'Dilip', 'Manoj'];
const HUSBANDS_MUSLIM = ['Abdul Rahaman', 'Jamal Hossain', 'Rafiqul Islam', 'Nur Alam', 'Sahidul Haque', 'Anowar Hossain'];
const MOBILE_PREFIX = ['98', '70', '91', '94', '62', '79', '83', '89'];

function verhoeffSafeAadhaar(): string {
  // Starts with 2-9 like a real Aadhaar (no checksum in the mock).
  return `${intBetween(2, 9)}${Array.from({ length: 11 }, () => intBetween(0, 9)).join('')}`;
}

function epicOf(n: number): string {
  return `WBX${String(2045000 + n * 37).padStart(7, '0')}`;
}

export function aadhaarPhoto(name: string): string {
  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="140"><rect width="120" height="140" fill="#f1e7da"/><circle cx="60" cy="56" r="30" fill="#c98b5f"/><path d="M14 140c6-34 26-48 46-48s40 14 46 48z" fill="#d9467a"/><text x="60" y="64" font-family="Arial" font-size="20" font-weight="700" fill="#fff" text-anchor="middle">${initials}</text></svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

export function addressOf(m: MockMember): string {
  return `Vill. ${m.village}, PO ${m.postOffice}, PS ${m.policeStation}, Dist. Cooch Behar, West Bengal - ${m.pinCode}`;
}

export function aadhaarDetailsOf(m: MockMember): IAadhaarDetails {
  return {
    name: m.fullName,
    dateOfBirth: m.dateOfBirth,
    gender: m.gender,
    careOf: `${m.relation === 'Husband' ? 'W/O' : 'D/O'} ${m.guardianName}`,
    address: addressOf(m),
    maskedAadhaar: `XXXXXXXX${m.aadhaarNumber.slice(-4)}`,
    mobileLinked: true,
    photo: aadhaarPhoto(m.fullName),
  };
}

const KYC_DOCUMENTS: KycDocument[] = [
  { id: fixedId('d0c0', 1), name: 'Aadhaar Card', isMandatory: true, isIdentityProof: true, isAddressProof: true, isDateValidate: false, sequence: 1 },
  { id: fixedId('d0c0', 2), name: 'Voter ID Card', isMandatory: false, isIdentityProof: true, isAddressProof: true, isDateValidate: false, sequence: 2 },
  { id: fixedId('d0c0', 3), name: 'PAN Card', isMandatory: false, isIdentityProof: true, isAddressProof: false, isDateValidate: false, sequence: 3 },
  { id: fixedId('d0c0', 4), name: 'Driving License', isMandatory: false, isIdentityProof: true, isAddressProof: true, isDateValidate: true, sequence: 4 },
  { id: fixedId('d0c0', 5), name: 'Passport', isMandatory: false, isIdentityProof: true, isAddressProof: true, isDateValidate: true, sequence: 5 },
];

export function documentOf(m: MockMember, kycDocumentId: string, documentNo: string, isVerify: boolean): IMemberDocument {
  const type = KYC_DOCUMENTS.find((d) => d.id === kycDocumentId);
  return {
    id: fixedId('d0e0', intBetween(1, 60000)),
    memberId: m.id,
    kycDocumentId,
    kycDocumentName: type?.name ?? '',
    documentNo,
    issueDate: null,
    expiryDate: null,
    fontSideFileName: '',
    fontSideFileSequence: '',
    fontSideFileUrl: '',
    backSideFileName: '',
    backSideFileSequence: '',
    backSideFileUrl: '',
    isVerify,
    remarks: '',
  };
}

function seed(): MockDb {
  const groups: IGroupDetail[] = [];
  const members: MockMember[] = [];
  let memberNo = 0;

  GROUPS.forEach(([name, area, ps, po, pin], gi) => {
    const groupId = fixedId('a9b0', gi + 1);
    groups.push({
      id: groupId,
      code: GROUP_CODES[gi],
      surveyId: null,
      surveyAssignmentNo: null,
      branchId: fixedId('b0b0', 1),
      branchName: 'Dinhata',
      designationId: null,
      creditOfficerName: 'Prasenjit Roy',
      name,
      collectionDay: (gi % 6) + 1,
      collectionTime: '10:30:00',
      biweeklyStartDate: null,
      formationDate: `2026-0${(gi % 8) + 1}-1${gi % 9}`,
      mobileNo: `98${String(30000000 + gi * 1234567).slice(0, 8)}`,
      administrativeUnitId: fixedId('a0a0', gi + 1),
      areaName: area,
      pinCode: pin,
      address: `${area}, Cooch Behar`,
      latitude: null,
      longitude: null,
      landMark: null,
      sittingPlace: `${area} Primary School`,
      policeStation: ps,
      postOffice: po,
      status: gi === 7 ? 'Pending' : 'Approved',
      verifiedByName: 'Area Manager',
      verifiedOn: '2026-09-01T10:00:00',
      verifiedRemarks: null,
      createdByName: 'Prasenjit Roy',
      createdOn: '2026-08-15T10:00:00',
      canEdit: false,
      canDecide: false,
    });

    for (let i = 0; i < 12; i++) {
      memberNo++;
      const first = FIRST_NAMES[(gi * 5 + i * 3) % FIRST_NAMES.length];
      const muslim = MUSLIM_FIRST.has(first);
      const surname = muslim ? pick(MUSLIM_SURNAMES) : pick(HINDU_SURNAMES);
      const married = rand() > 0.15;
      const husbandFirst = muslim ? pick(HUSBANDS_MUSLIM) : pick(HUSBANDS_HINDU);
      const guardianSurname = muslim ? (husbandFirst.split(' ')[1] ?? 'Hossain') : surname;
      const mobile = `${pick(MOBILE_PREFIX)}${String(intBetween(10000000, 99999999))}`;
      const year = intBetween(1978, 2001);
      const m: MockMember = {
        id: fixedId('e0e0', memberNo),
        code: `WGM-97510-${String(400 + memberNo).padStart(4, '0')}`,
        fullName: `${first} ${surname}`,
        guardianName: married ? `${husbandFirst.split(' ')[0]} ${guardianSurname}` : `${pick(HUSBANDS_HINDU)} ${surname}`,
        relation: married ? 'Husband' : 'Father',
        gender: 'Female',
        dateOfBirth: `${year}-${String(intBetween(1, 12)).padStart(2, '0')}-${String(intBetween(1, 28)).padStart(2, '0')}`,
        mobileNo: mobile,
        village: area,
        postOffice: po,
        policeStation: ps,
        pinCode: pin,
        groupId,
        aadhaarNumber: verhoeffSafeAadhaar(),
        aadhaarVerifiedOn: null,
        voterEpic: null,
        voterVerifiedOn: null,
        bankAccount: null,
        documents: [],
        aadhaarDetails: null,
      };
      // Roughly 2 of 3 members are verified, a few have Aadhaar only, the rest are pending.
      const roll = (i * 7 + gi) % 12;
      if (roll < 8) {
        m.aadhaarVerifiedOn = '2026-11-20T11:15:00';
        m.aadhaarDetails = aadhaarDetailsOf(m);
        m.documents.push(documentOf(m, KYC_DOCUMENTS[0].id, `XXXXXXXX${m.aadhaarNumber.slice(-4)}`, true));
        if (roll < 7) {
          m.voterEpic = epicOf(memberNo);
          m.voterVerifiedOn = '2026-11-20T11:30:00';
          m.documents.push(documentOf(m, KYC_DOCUMENTS[1].id, m.voterEpic, true));
        }
      }
      members.push(m);
    }
  });

  return { groups, members, kycDocuments: KYC_DOCUMENTS, otps: [] };
}

export const mockDb: MockDb = seed();

export function stageOf(m: MockMember): KycStage {
  if (!m.aadhaarVerifiedOn) return 'Aadhaar';
  if (!m.voterVerifiedOn) return 'VoterId';
  if (!m.bankAccount?.isVerified) return 'BankAccount';
  return 'Completed';
}

export function kycStatusOf(m: MockMember): IMemberKycStatus {
  const group = mockDb.groups.find((g) => g.id === m.groupId);
  return {
    memberId: m.id,
    memberCode: m.code,
    fullName: m.fullName,
    guardianName: m.guardianName,
    groupId: m.groupId,
    groupName: group?.name ?? null,
    groupCode: group?.code ?? null,
    mobileNo: m.mobileNo,
    applicationFormUploaded: true,
    personalInfoSaved: true,
    aadhaar: {
      verified: !!m.aadhaarVerifiedOn,
      // The list shows the last 4 digits even before eKYC (typed on the application form).
      number: `XXXXXXXX${m.aadhaarNumber.slice(-4)}`,
      verifiedOn: m.aadhaarVerifiedOn,
      remarks: null,
    },
    voterId: { verified: !!m.voterVerifiedOn, number: m.voterEpic, verifiedOn: m.voterVerifiedOn, remarks: null },
    bankAccount: m.bankAccount,
    stage: stageOf(m),
  };
}

export function groupMemberOf(m: MockMember): IGroupMemberItem {
  return {
    id: m.id,
    code: m.code,
    fullName: m.fullName,
    guardianName: m.guardianName,
    mobileNo: m.mobileNo,
    maritalStatus: m.relation === 'Husband' ? 'Married' : 'Unmarried',
    maskedAadhaarNo: `XXXX XXXX ${m.aadhaarNumber.slice(-4)}`,
    signedFormUploaded: true,
  };
}

export function personalOf(m: MockMember): IMemberPersonalInfo {
  const group = mockDb.groups.find((g) => g.id === m.groupId);
  const [firstName, ...rest] = m.fullName.split(' ');
  return {
    branchCode: 97510,
    branchName: 'Dinhata',
    groupId: m.groupId,
    groupCode: group?.code ?? '',
    groupName: group?.name ?? '',
    creditOfficerName: 'Prasenjit Roy',
    employeeCode: 'EMP-1021',
    admissionDate: '2026-09-01',
    code: m.code,
    salutation: 'Mrs.',
    firstName,
    middleName: '',
    lastName: rest.join(' '),
    fullName: m.fullName,
    guardianName: m.guardianName,
    motherName: '',
    spouseName: m.relation === 'Husband' ? m.guardianName : '',
    dateOfBirth: m.dateOfBirth,
    age: null,
    gender: m.gender,
    religion: '',
    caste: '',
    nationality: 'Indian',
    maritalStatus: m.relation === 'Husband' ? 'Married' : 'Unmarried',
    educationalQualification: '',
    mobileNo: m.mobileNo,
    alternateMobileNo: '',
  };
}

// IFSC bank code → bank name (the first 4 letters of an IFSC).
export const BANKS: Record<string, string> = {
  UBKG: 'Uttar Banga Kshetriya Gramin Bank',
  SBIN: 'State Bank of India',
  PUNB: 'Punjab National Bank',
  UCBA: 'UCO Bank',
  BKID: 'Bank of India',
  CNRB: 'Canara Bank',
  UTIB: 'Axis Bank',
  HDFC: 'HDFC Bank',
  ICIC: 'ICICI Bank',
  BARB: 'Bank of Baroda',
  CBIN: 'Central Bank of India',
  IDIB: 'Indian Bank',
  BDBL: 'Bandhan Bank',
};

export function randomId(prefix: string): string {
  return fixedId(prefix, intBetween(1, 65535));
}

