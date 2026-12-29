import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { ApiPaths, EMPTY_UUID } from 'qubefin-core';

@Service()
export class ReportService {
  httpClient = inject(HttpClient);
  getPfReport(month: number, year: number, companyId: string) {
    return this.httpClient.get(
      `${ApiPaths.REPORT}/generate-pf-report/${month}/${year}/${companyId}`,
      {
        responseType: 'blob',
      },
    );
  }
  getPTaxReport(month: number, year: number, companyId: string) {
    return this.httpClient.get(
      `${ApiPaths.REPORT}/generate-ptax-report/${month}/${year}/${companyId}`,
      {
        responseType: 'blob',
      },
    );
  }
  getEsiReport(month: number, year: number, companyId: string) {
    return this.httpClient.get(
      `${ApiPaths.REPORT}/generate-esi-report/${month}/${year}/${companyId}`,
      {
        responseType: 'blob',
      },
    );
  }
  getSalaryDisbursementReport(month: number, year: number, companyId: string) {
    return this.httpClient.get(
      `${ApiPaths.REPORT}/generate-salary-disbursement-report/${month}/${year}/${companyId}`,
      {
        responseType: 'blob',
      },
    );
  }
  getEmployeeSalaryRegisterReport(month: number, year: number, companyId: string) {
    return this.httpClient.get(
      `${ApiPaths.REPORT}/generate-salary-register-report/${month}/${year}/${companyId}`,
      {
        responseType: 'blob',
      },
    );
  }
  getPayslipById(payslipId: string) {
    return this.httpClient.get(`${ApiPaths.REPORT}/payslip/${payslipId}`, {
      responseType: 'blob',
    });
  }
  exportAttendanceHistory(param: any) {
    return this.httpClient.post(`${ApiPaths.REPORT}/generate-attendance-history-report`, param, {
      responseType: 'blob',
    });
  }
  exportLopFinalization(payload: any) {
    return this.httpClient.post(`${ApiPaths.REPORT}/generate-lop-finalization-report`, payload, {
      responseType: 'blob',
    });
  }
  exportEmployeeDetail(year: number, companyId: string) {
    return this.httpClient.get(
      `${ApiPaths.REPORT}/generate-employee-detail-report/${year}/${companyId}`,
      {
        responseType: 'blob',
      },
    );
  }
  // Employee Appoinment Letter After Entry
  getAppoinmentLetter(employeeId: string, companyId: string) {
    return this.httpClient.get(`${ApiPaths.REPORT}/employee/${employeeId}/${companyId}`, {
      responseType: 'blob',
    });
  }
  generateEmployeeLeaveBalanceReport(year: number, month: number, companyId: string) {
    return this.httpClient.get(
      `${ApiPaths.REPORT}/leave-balance-report/${year}/${month}/${companyId}`,
      {
        responseType: 'blob',
      },
    );
  }
  generateEmployeeAttendanceReport(year: number, month: number, companyId: string | null) {
    return this.httpClient.get(
      `${ApiPaths.REPORT}/monthly-attendance-report/${year}/${month}/${!companyId ? EMPTY_UUID : companyId}`,
      {
        responseType: 'blob',
      },
    );
  }
  getLeaveRequestReport() {
    return this.httpClient.get(`${ApiPaths.REPORT}/generate-leave-request-report`, {
      responseType: 'blob',
    });
  }
  getRegularizationReport() {
    return this.httpClient.get(`${ApiPaths.REPORT}/generate-regularization-report`, {
      responseType: 'blob',
    });
  }
  getGeoTagReport(kind: string) {
    return this.httpClient.get(`${ApiPaths.REPORT}/generate-geotag-report/${kind}`, {
      responseType: 'blob',
    });
  }
}
