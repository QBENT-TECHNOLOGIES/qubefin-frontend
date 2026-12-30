
import { Routes } from '@angular/router';

/** /secure/loan/* — loan management and loan origination. */
export const LoanRoutes: Routes = [
    {
        path: '',
        children: [
            {
                path: '',
                pathMatch: 'full',
                redirectTo: 'business-sourcing',
            },
            {
                path: 'loan-products',
                loadComponent: () =>
                    import('./pages/loan-products/loan-products').then(
                        (m) => m.LoanProducts
                    ),
                data: {
                    title: 'Loan Products',
                    subTitle: 'Manage loan products and configurations',
                    icon: 'landmark',
                },
            },
            {
                path: 'loan-purposes',
                loadComponent: () =>
                    import('./pages/loan-purpose/loan-purpose').then(
                        (m) => m.LoanPurpose
                    ),
                data: {
                    title: 'Loan Purpose',
                    subTitle: 'Manage loan purpose and configurations',
                    icon: 'landmark',
                },
            },
            {
                path: 'business-sourcing',
                loadComponent: () =>
                    import('./pages/business-sourcing/business-sourcing').then(
                        (m) => m.BusinessSourcingPage
                    ),
                data: {
                    title: 'Business Sourcing',
                    subTitle:
                        'Pick a group, run member KYC, verify the bank account and capture the loan requirement.',
                    icon: 'briefcase',
                },
            },
            {
                path: 'applications',
                loadComponent: () =>
                    import('./pages/loan-applications/loan-applications').then(
                        (m) => m.LoanApplicationsPage
                    ),
                data: {
                    title: 'Loan Applications',
                    subTitle: 'Every loan application with its stage and status.',
                    icon: 'file-text',
                },
            },
        ],
    },
];
