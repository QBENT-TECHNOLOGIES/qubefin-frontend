import { Routes } from '@angular/router';

export const LoanRoutes: Routes = [
  {
    path: '',
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'loan-products',
      },
      {
        path: 'loan-products',
        loadComponent: () =>
          import('./pages/loan-products/loan-products').then((m) => m.LoanProducts),
        data: {
          title: 'Loan Products',
          subTitle: 'Manage loan products and configurations',
          icon: 'landmark',
        },
      },
      {
        path: 'loan-purposes',
        loadComponent: () => import('./pages/loan-purpose/loan-purpose').then((m) => m.LoanPurpose),
        data: {
          title: 'Loan Purpose',
          subTitle: 'Manage loan purpose and configurations',
          icon: 'landmark',
        },
      },
    ],
  },
];
