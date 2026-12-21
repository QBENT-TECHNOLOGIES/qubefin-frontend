import { IApplicationExtras, ILoanApplicationRow, IOption } from '../models/loan-lead';

// Mock master data for the Income & Expense and Application steps (no API yet). Loan category, product, purpose and terms come from the Loan service.

export const MOCK_OCCUPATIONS: IOption[] = [
  { id: 'occ-agri', name: 'Agriculture' },
  { id: 'occ-dairy', name: 'Dairy / Livestock' },
  { id: 'occ-trade', name: 'Small business / Trade' },
  { id: 'occ-manufacturing', name: 'Manufacturing / Handicraft' },
  { id: 'occ-service', name: 'Salaried / Service' },
  { id: 'occ-wages', name: 'Daily wages' },
  { id: 'occ-other', name: 'Other' },
];

export const MOCK_LENDER_TYPES = ['MFI', 'Bank', 'SHG', 'NBFC', 'Cooperative', 'Moneylender'];

// Mock extras of the application details (co-applicant, nominee, house visit) and the Loan Applications list.
export const MOCK_APPLICATION_EXTRAS: IApplicationExtras = {
  coApplicant: { name: 'Saidul Haque', relation: 'Husband', dateOfBirth: '1984-01-02', occupation: 'Farmer', mobile: '9832055821' },
  nominee: { name: 'Rakib Haque', relation: 'Son', age: 21, sharePercent: 100, mobile: '7001422390' },
  houseVisit: {
    officer: 'Sourav Barman',
    officerCode: 'WGBCLO214',
    visitedOn: '2026-12-08T11:42:00',
    houseType: 'Semi-pucca · Own',
    residingSince: '12 years',
    familyMembers: 5,
    earningMembers: 3,
    gpsMatch: '12 m from address',
    neighbourCheck: 'Positive',
    remarks: 'Well-kept house, 2 milch cows on site. Family supportive; husband confirmed co-applicant role. Recommended for the requested amount.',
  },
};

export const MOCK_APPLICATIONS: ILoanApplicationRow[] = [
  { applicationNo: 'WGLA/26/001238', memberName: 'Rahima Bibi', coApplicant: 'Saidul Haque', groupName: 'Pragati Mahila', groupCode: '97510GA47', amount: 70000, appliedOn: '2026-12-07', status: 'Approved', stage: 5, stageLabel: 'Approval', note: 'Ready to disburse' },
  { applicationNo: 'WGLA/26/001248', memberName: 'Rina Begum', coApplicant: 'Rafiqul Islam', groupName: 'Abutara K', groupCode: '97510GA40', amount: 50000, appliedOn: '2026-12-10', status: 'Submitted', stage: 1, stageLabel: 'Submit', note: 'Awaiting KYC' },
  { applicationNo: 'WGLA/26/001240', memberName: 'Minati Das', coApplicant: 'Gopal Das', groupName: 'Maa Tara SHG', groupCode: '97510GA52', amount: 80000, appliedOn: '2026-12-02', status: 'Disbursed', stage: 6, stageLabel: 'Disbursal', note: 'Paid 06 Dec' },
  { applicationNo: 'WGLA/26/001229', memberName: 'Lakshmi Oraon', coApplicant: 'Mangal Oraon', groupName: 'Sabuj Sathi', groupCode: '97510GA61', amount: 55000, appliedOn: '2026-12-04', status: 'Rejected', stage: 3, stageLabel: 'Credit Bureau', note: 'FOIR above limit' },
  { applicationNo: 'WGLA/26/001250', memberName: 'Sabita Roy', coApplicant: 'Nirmal Roy', groupName: 'Jagaran Group', groupCode: '97510GA33', amount: 30000, appliedOn: '2026-12-11', status: 'Draft', stage: 0, stageLabel: 'Not submitted yet', note: 'Saved 11:20 AM' },
  { applicationNo: 'WGLA/26/001226', memberName: 'Anjali Barman', coApplicant: 'Haren Barman', groupName: 'Pragati Mahila', groupCode: '97510GA47', amount: 50000, appliedOn: '2026-12-03', status: 'Cancelled', stage: 2, stageLabel: 'KYC', note: 'Member withdrew' },
];
