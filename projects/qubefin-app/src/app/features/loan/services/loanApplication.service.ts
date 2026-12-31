import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ApiPaths } from 'qubefin-core';
import { map, Observable } from 'rxjs';
import {
  ILoanApplicationItem,
  ILoanApplicationRow,
  ILoanApplicationSearch,
  ILoanApplicationSummary,
} from '../models/loan-lead';

@Injectable({
  providedIn: 'root',
})
export class LoanApplicationService {
  private readonly http = inject(HttpClient);
  private readonly loanApi = ApiPaths.LOAN;

  search(request: ILoanApplicationSearch): Observable<{ rows: ILoanApplicationRow[]; totalRecords: number }> {
    return this.http
      .post<{ results: ILoanApplicationItem[]; totalRecords: number }>(`${this.loanApi}/loan-applications/search`, request)
      .pipe(map((response) => ({ rows: response.results.map(toRow), totalRecords: response.totalRecords })));
  }

  getSummary(organizationUnitId: string | null): Observable<ILoanApplicationSummary> {
    const params = organizationUnitId ? new HttpParams().set('organizationUnitId', organizationUnitId) : undefined;
    return this.http.get<ILoanApplicationSummary>(`${this.loanApi}/loan-applications/summary`, { params });
  }
}

const toRow = (item: ILoanApplicationItem): ILoanApplicationRow => ({
  applicationNo: item.applicationNo,
  memberName: item.memberName,
  coApplicant: item.coApplicantName ?? '—',
  groupName: item.groupName ?? '—',
  groupCode: item.groupCode ?? '',
  branchName: item.branchName ?? undefined,
  productName: item.productName,
  amount: item.amount,
  appliedOn: item.applicationDate,
  status: item.status,
  stage: item.stageNo,
  stageCount: item.stageCount,
  stageLabel: item.stageName ?? 'Not submitted yet',
  note: '',
  awaitingMe: item.canAct,
});
