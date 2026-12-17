import { ILoanCategory, ILoanProduct, ILoanPurpose, IOption } from '../models/loan-lead';

// Mock master data for the Loan Requirement and Income & Expense steps (no API yet).

export const MOCK_LOAN_CATEGORIES: ILoanCategory[] = [
  { id: 'cat-jlg', name: 'JLG Loan' },
  { id: 'cat-ind', name: 'Individual Loan' },
  { id: 'cat-emg', name: 'Emergency Loan' },
];

export const MOCK_LOAN_PRODUCTS: ILoanProduct[] = [
  { id: 'prd-jlg-income', categoryId: 'cat-jlg', code: 'JLG-IG', name: 'JLG Income Generation', interestRate: 24, minAmount: 15000, maxAmount: 75000, minTenure: 12, maxTenure: 24, processingFeePercent: 1, insurancePercent: 0.5 },
  { id: 'prd-jlg-agri', categoryId: 'cat-jlg', code: 'JLG-AG', name: 'JLG Agri Loan', interestRate: 23, minAmount: 20000, maxAmount: 80000, minTenure: 12, maxTenure: 24, processingFeePercent: 1, insurancePercent: 0.5 },
  { id: 'prd-ind-msme', categoryId: 'cat-ind', code: 'IND-MS', name: 'Micro Enterprise Loan', interestRate: 22, minAmount: 50000, maxAmount: 200000, minTenure: 12, maxTenure: 36, processingFeePercent: 1.5, insurancePercent: 0.75 },
  { id: 'prd-ind-home', categoryId: 'cat-ind', code: 'IND-HI', name: 'Home Improvement Loan', interestRate: 21, minAmount: 30000, maxAmount: 150000, minTenure: 12, maxTenure: 36, processingFeePercent: 1.5, insurancePercent: 0.75 },
  { id: 'prd-emg-med', categoryId: 'cat-emg', code: 'EMG-MD', name: 'Medical Emergency Loan', interestRate: 20, minAmount: 5000, maxAmount: 25000, minTenure: 6, maxTenure: 12, processingFeePercent: 0.5, insurancePercent: 0 },
];

export const MOCK_LOAN_PURPOSES: ILoanPurpose[] = [
  { id: 'pur-dairy', name: 'Dairy / Animal husbandry', categoryIds: ['cat-jlg', 'cat-ind'] },
  { id: 'pur-kirana', name: 'Kirana / Small shop', categoryIds: ['cat-jlg', 'cat-ind'] },
  { id: 'pur-tailoring', name: 'Tailoring', categoryIds: ['cat-jlg', 'cat-ind'] },
  { id: 'pur-crop', name: 'Crop cultivation', categoryIds: ['cat-jlg'] },
  { id: 'pur-poultry', name: 'Poultry', categoryIds: ['cat-jlg', 'cat-ind'] },
  { id: 'pur-repair', name: 'House repair', categoryIds: ['cat-ind'] },
  { id: 'pur-equipment', name: 'Business equipment', categoryIds: ['cat-ind'] },
  { id: 'pur-medical', name: 'Medical treatment', categoryIds: ['cat-emg'] },
  { id: 'pur-education', name: 'Education fees', categoryIds: ['cat-emg'] },
];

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
