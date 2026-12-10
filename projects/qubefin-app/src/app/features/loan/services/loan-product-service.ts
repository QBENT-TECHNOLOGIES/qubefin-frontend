import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ApiPaths } from 'qubefin-core';

@Injectable({
  providedIn: 'root',
})
export class LoanProductService {
  httpClient = inject(HttpClient);
  createLoanType(data: any) {
    return this.httpClient.post(`loan-api/loan-types`, data);
  }
}
