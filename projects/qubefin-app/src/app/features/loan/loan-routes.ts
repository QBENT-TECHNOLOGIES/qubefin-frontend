import { Routes } from '@angular/router';

/** /secure/loan/* — loan origination: business sourcing (member KYC, bank, loan requirement, income & expense). */
export const LoanRoutes: Routes = [
  {
    path: '',
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'business-sourcing' },
      {
        path: 'business-sourcing',
        loadComponent: () =>
          import('./pages/business-sourcing/business-sourcing').then((m) => m.BusinessSourcingPage),
        data: {
          title: 'Business Sourcing',
          subTitle: 'Pick a group, run member KYC, verify the bank account and capture the loan requirement.',
          icon: 'briefcase',
        },
      },
      {
        path: 'applications',
        loadComponent: () =>
          import('./pages/loan-applications/loan-applications').then((m) => m.LoanApplicationsPage),
        data: {
          title: 'Loan Applications',
          subTitle: 'Every loan application with its stage and status.',
          icon: 'file-text',
        },
      },
    ],
  },
];
