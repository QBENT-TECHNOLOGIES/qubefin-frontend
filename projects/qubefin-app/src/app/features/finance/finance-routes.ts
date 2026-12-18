import { Routes } from '@angular/router';
export const FinanceRoutes: Routes = [
  {
    path: '',
    children: [
      {
        path: 'account-heads',
        loadComponent: () => import('./pages/account-head/account-head').then((m) => m.AccountHead),
        data: {
          title: 'Account Heads',
          subTitle: 'Manage and organize account heads within your organization.',
          icon: 'layers',
        },
      },
    ],
  },
];
