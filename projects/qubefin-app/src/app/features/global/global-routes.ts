import { Routes } from '@angular/router';

export const GlobalRoutes: Routes = [
  {
    path: '',
    children: [
      {
        path: 'administrative-units',
        loadComponent: () =>
          import('./pages/administrative-unit/administrative-unit').then(
            (m) => m.AdministrativeUnitPage,
          ),
        data: {
          title: 'Administrative Units',
          subTitle: 'Manage and organize administrative units within your organization.',
          icon: 'apartment',
        },
      },
      {
        path: 'organization-units',
        loadComponent: () =>
          import('./pages/organization-unit/organization-unit').then((m) => m.OrganizationUnitPage),
        data: {
          title: 'Organization Units',
          subTitle: 'Manage and organize Organization units within your organization.',
          icon: 'apartment',
        },
      },
      {
        path: 'survey-committees',
        loadComponent: () =>
          import('./pages/survey-committee-unit/survey-committee-unit').then(
            (m) => m.SurveyCommitteeUnit,
          ),
        data: {
          title: 'Survey Committees',
          subTitle: 'Manage and organize surveys within your organization.',
          icon: 'apartment',
        },
      },
      {
        path: 'surveys',
        loadComponent: () => import('./pages/survey-unit/survey-unit').then((m) => m.SurveyUnit),
        data: {
          title: 'Surveys',
          subTitle: 'Manage and organize surveys within your organization.',
          icon: 'apartment',
        },
      },
      {
        path: 'groups',
        loadComponent: () => import('./pages/group/group').then((m) => m.GroupPage),
        data: {
          title: 'Group Master',
          subTitle: 'View, add and update groups.',
          icon: 'groups',
        },
      },
      {
        path: 'members',
        loadComponent: () =>
          import('../Members/pages/member-component/member-component').then(
            (m) => m.MemberComponent,
          ),
        data: {
          title: 'Members',
          subTitle: 'Manage Members',
          icon: 'users',
        },
      },
      {
        path: 'business-sourcing',
        loadComponent: () =>
          import('./pages/business-sourcing/business-sourcing').then((m) => m.BusinessSourcingPage),
        data: {
          title: 'Business Sourcing',
          subTitle: 'Pick a group, run member KYC and verify the bank account.',
          icon: 'briefcase',
        },
      },
      {
        path: 'import',
        loadComponent: () => import('./pages/import/import').then((m) => m.ImportPage),
        data: {
          title: 'Excel Import',
          subTitle: 'Upload an Excel file to import data using a configured import type.',
          icon: 'upload',
        },
      },
    ],
  },
];
