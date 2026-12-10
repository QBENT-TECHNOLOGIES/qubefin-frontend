import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ApiPaths } from 'qubefin-core';
import { ILoanProductView } from '../models/loan-products';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class LoanProductService {
  httpClient = inject(HttpClient);
  createLoanType(data: any) {
    return this.httpClient.post(`loan-api/loan-types`, data);
  }
  getLoanProductById(id: string): Observable<ILoanProductView> {
    return this.httpClient.get<ILoanProductView>(`loan-api/loan-products/${id}`);
  }
}
