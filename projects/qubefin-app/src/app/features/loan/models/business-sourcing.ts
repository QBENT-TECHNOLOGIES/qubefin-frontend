// Business Sourcing (Loans): pick a group, then a member, then run the member's KYC
// (Aadhaar eKYC, an additional photo ID, review) and verify the disbursal bank account (penny drop).

// ===========================
// KYC status of a member (GET members/{id}/kyc-status)
// ===========================
export type KycStage =
  | 'ApplicationForm'
  | 'PersonalInfo'
  | 'Aadhaar'
  | 'VoterId'
  | 'BankAccount'
  | 'Completed';

export interface IAadhaarKycState {
  verified: boolean;
  // The saved Aadhaar document number, masked (XXXXXXXX1234)
  number: string | null;
  verifiedOn: string | null;
  remarks: string | null;
}

export interface IVoterIdKycState {
  verified: boolean;
  // The EPIC number
  number: string | null;
  verifiedOn: string | null;
  remarks: string | null;
}

export interface IMemberKycStatus {
  memberId: string;
  memberCode: string | null;
  fullName: string;
  guardianName: string | null;
  groupId: string | null;
  groupName: string | null;
  groupCode: string | null;
  mobileNo: string | null;
  isMobileVerified: boolean;
  applicationFormUploaded: boolean;
  personalInfoSaved: boolean;
  aadhaar: IAadhaarKycState;
  voterId: IVoterIdKycState;
  bankAccount: IMemberBankAccount | null;
  stage: KycStage;
}

// ===========================
// Third-party verification (Voter ID, bank account)
// ===========================
export type VerificationStatus = 'Pending' | 'Valid' | 'Invalid' | 'Failed';

export interface IVerificationResponse {
  id: string;
  provider: string | null;
  verificationType: string | null;
  verificationId: string | null;
  providerReferenceId: string | null;
  status: VerificationStatus;
  providerStatus: string | null;
  inputIdentifier: string | null;
  inputName: string | null;
  resultName: string | null;
  errorMessage: string | null;
  // The provider's JSON as it came back (keys differ per provider, read with the helpers in the pages).
  result: Record<string, any> | null;
  linkedType: string | null;
  linkedId: string | null;
  createdOn: string;
  completedOn: string | null;
}

// ===========================
// Aadhaar eKYC (mock on the backend for now: OTP 123456 succeeds)
// ===========================
export interface IAadhaarOtpRequest {
  aadhaarNumber: string;
  mobileNo: string;
  consent: true;
}

export interface IAadhaarOtpResponse {
  referenceId: string;
  maskedMobile: string;
  expiresInSeconds: number;
  isMock: boolean;
}

export interface IAadhaarVerifyRequest {
  referenceId: string;
  aadhaarNumber: string;
  otp: string;
}

export interface IAadhaarDetails {
  name: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  careOf: string | null;
  address: string | null;
  maskedAadhaar: string | null;
  mobileLinked: boolean | null;
  // Base64 JPEG (without the data: prefix) or a URL.
  photo: string | null;
}

export interface IAadhaarVerifyResponse {
  verified: boolean;
  isMock: boolean;
  message: string | null;
  details: IAadhaarDetails | null;
  documentSaved: boolean;
}

// ===========================
// Voter ID (POST members/{id}/kyc/voter-id)
// ===========================
export interface IVoterIdVerifyResponse {
  verification: IVerificationResponse;
  nameMatches: boolean;
  documentSaved: boolean;
  photoSaved: boolean;
}

// ===========================
// Bank account (penny drop)
// ===========================
export type BankAccountType = 'Savings' | 'Current';

export interface IMemberBankAccount {
  id: string;
  memberId: string;
  maskedAccountNumber: string;
  ifsc: string;
  bankName: string | null;
  branchName: string | null;
  city: string | null;
  accountType: BankAccountType | string;
  accountHolderName: string;
  nameAtBank: string | null;
  nameMatchScore: number | null;
  nameMatchResult: string | null;
  isVerified: boolean;
  verifiedOn: string | null;
  verificationId: string | null;
}

export interface IBankAccountVerifyRequest {
  accountNumber: string;
  ifsc: string;
  accountHolderName: string;
  accountType: BankAccountType;
  phone?: string | null;
}

// Also the answer of the UPI-link status check (POST members/{id}/bank-account/upi-link/{verificationId}/status).
export interface IBankAccountVerifyResponse {
  verification: IVerificationResponse;
  nameMatchScore: number | null;
  nameMatches: boolean;
  saved: boolean;
  bankAccount: IMemberBankAccount | null;
}

// Instant = penny drop (account number + IFSC typed, ₹1 credited). UpiLink = reverse penny drop (the member pays ₹1
// through a UPI link / QR code and the account it came from is saved).
export type BankVerifyMethod = 'Instant' | 'UpiLink';

// POST members/{id}/bank-account/upi-link. qrCode is a base64 PNG without the data: prefix.
export interface IUpiLinkResponse {
  verification: IVerificationResponse;
  upiLink: string | null;
  gpay: string | null;
  phonePe: string | null;
  paytm: string | null;
  bhim: string | null;
  qrCode: string | null;
  paymentPageUrl: string | null;
  expiresInSeconds: number;
}

// ===========================
// Screen helpers
// ===========================
// One member row of the Member List: the group member joined with the member's KYC status.
export interface ISourcingMember {
  id: string;
  code: string | null;
  fullName: string;
  mobileNo: string;
  // From groups/{id}/members (XXXX XXXX 1234): known before eKYC, from the application form
  maskedAadhaarNo: string | null;
  kyc: IMemberKycStatus | null;
  // Only on the Individual list (members/search)
  branchName?: string | null;
  creditOfficerName?: string | null;
  creditOfficerCode?: string | null;
}

export type MemberKycFilter = 'All' | 'Verified' | 'Pending';

// The quick choices of the Additional KYC Document screen. `match` finds the row in kyc-documents.
export const ADDITIONAL_KYC_DOCUMENTS = [
  { key: 'voter', label: 'Voter ID', match: ['voter', 'epic'], pattern: /^[A-Z]{3}[0-9]{7}$/, hint: 'ABC1234567' },
  { key: 'pan', label: 'PAN Card', match: ['pan'], pattern: /^[A-Z]{5}[0-9]{4}[A-Z]$/, hint: 'ABCDE1234F' },
  { key: 'driving', label: 'Driving License', match: ['driving'], pattern: /^[A-Z]{2}[0-9]{13}$/, hint: 'WB7320110012345' },
  { key: 'passport', label: 'Passport', match: ['passport'], pattern: /^[A-Z][0-9]{7}$/, hint: 'A1234567' },
] as const;

export type AdditionalKycDocumentKey = (typeof ADDITIONAL_KYC_DOCUMENTS)[number]['key'];

// The 7 steps of a loan lead. Loan, Bank and Income are built so far.
export const LOAN_LEAD_STEPS = ['Basic', 'Loan', 'Co-app', 'Bank', 'Income', 'Visit', 'Submit'];

export const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const MOBILE_PATTERN = /^[6-9]\d{9}$/;

// KYC counts of a group. A member is KYC verified once Aadhaar and Voter ID are verified.
export interface IGroupKycSummary {
  members: number;
  verified: number;
  pending: number;
}

// One row of POST groups/kyc-summary.
export interface IGroupKycSummaryItem extends IGroupKycSummary {
  groupId: string;
}

export type GroupKycFilter = 'All' | 'HasPending' | 'AllVerified';

// The steps of the KYC workspace (left navigation).
export type KycWorkspaceStep = 'aadhaar' | 'documents' | 'profile' | 'loan' | 'income' | 'credit' | 'application';

// ===========================
// Business Sourcing home: Groups or Individual
// ===========================
export type SourcingMode = 'home' | 'groups' | 'individual';

// GET members/sourcing-summary: the members the user can see and how many are active borrowers
export interface IMemberSourcingSummary {
  members: number;
  activeBorrowers: number;
}

// One row of POST members/search
export interface IMemberSearchRow {
  id: string;
  branchCode: number;
  code: string | null;
  fullName: string;
  guardianName: string | null;
  mobileNo: string;
  branchName: string | null;
  creditOfficerName: string | null;
  creditOfficerCode: string | null;
}

export interface IMemberSearchResponse {
  members: IMemberSearchRow[];
  totalRecords: number;
}

// POST members/{id}/mobile/otp: the SMS OTP that verifies the member's mobile number
export interface IMobileOtpResponse {
  maskedMobile: string;
  expiresInSeconds: number;
}
