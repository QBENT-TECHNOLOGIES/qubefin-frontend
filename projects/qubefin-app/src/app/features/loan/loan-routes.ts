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
    ],
  },
];
