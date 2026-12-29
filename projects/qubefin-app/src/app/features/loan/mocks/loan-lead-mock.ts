import { IApplicationExtras, IOption } from '../models/loan-lead';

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
