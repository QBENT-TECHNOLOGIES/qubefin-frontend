import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { SaveLoanPurposeRequest, SaveLoanSubPurposeRequest } from '../models/loan-purpose';

@Injectable({
  providedIn: 'root',
})
export class LoanPurposeService {
  private readonly httpClient = inject(HttpClient);

  private readonly purposeBasePath = 'loan-api/loan-purposes';
  private readonly subPurposeBasePath = 'loan-api/loan-sub-purposes';

  savePurpose(payload: SaveLoanPurposeRequest) {
    return this.httpClient.post(`${this.purposeBasePath}/save`, payload);
  }

  saveSubPurpose(payload: SaveLoanSubPurposeRequest) {
    return this.httpClient.post(`${this.subPurposeBasePath}/save`, payload);
  }
}
