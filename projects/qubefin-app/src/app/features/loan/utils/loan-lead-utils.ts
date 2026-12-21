import { ILoanEstimate, ILoanTerm } from '../models/loan-lead';

const INR = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

// 125000 → "1,25,000". Null / NaN → "—".
export function inr(value: number | null | undefined): string {
  return value === null || value === undefined || Number.isNaN(value) ? '—' : INR.format(Math.round(value));
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

// Monthly instalment on a reducing balance.
export function calcEmi(principal: number, annualRate: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const r = annualRate / 12 / 100;
  if (r === 0) return round2(principal / months);
  const f = Math.pow(1 + r, months);
  return round2((principal * r * f) / (f - 1));
}

function addMonths(date: Date, months: number) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

// The figures of the Estimated EMI card. Null until product, amount and tenure are set.
export function estimateLoan(
  terms: Pick<ILoanTerm, 'interestRate' | 'processingFeePercent' | 'insuranceCharge'> | undefined,
  amount: number | null,
  months: number | null,
): ILoanEstimate | null {
  if (!terms || !amount || !months || amount <= 0 || months <= 0) return null;
  const emi = calcEmi(amount, terms.interestRate, months);
  const processingFee = round2((amount * terms.processingFeePercent) / 100);
  const insurance = round2(terms.insuranceCharge);
  const firstEmiDate = addMonths(new Date(), 1);
  return {
    emi,
    instalments: months,
    processingFee,
    insurance,
    totalInterest: round2(emi * months - amount),
    netDisbursal: round2(amount - processingFee - insurance),
    firstEmiDate,
    maturityDate: addMonths(firstEmiDate, months - 1),
  };
}

// Digits only from a text input (amount / count fields). Empty → null.
export function digitsFrom(event: Event, maxLength = 9): number | null {
  const input = event.target as HTMLInputElement;
  const digits = input.value.replace(/\D/g, '').slice(0, maxLength);
  if (input.value !== digits) input.value = digits;
  return digits === '' ? null : Number(digits);
}
