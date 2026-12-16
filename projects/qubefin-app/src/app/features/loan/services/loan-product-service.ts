import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ApiPaths } from 'qubefin-core';
import {
  ILoanProductBasicInfo,
  ILoanProductStep,
  ILoanProductView,
  ILoanSettingParameter,
} from '../models/loan-products';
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
  getBasicDetails(id: string) {
    return this.httpClient.get<ILoanProductBasicInfo>(`loan-api/loan-products/basic-details/${id}`);
  }

  createLoanProduct(payload: any) {
    return this.httpClient.post(`loan-api/loan-products`, payload);
  }

  updateBasicDetails(id: string, payload: any) {
    return this.httpClient.put(`loan-api/loan-products/basic/${id}`, payload);
  }
  getParameters(id: string) {
    return this.httpClient.get<ILoanSettingParameter[]>(`loan-api/loan-products/parameters/${id}`);
  }

  updateParameters(id: string, payload: any) {
    return this.httpClient.put(`loan-api/loan-products/parameters/${id}`, payload);
  }
  getProductSteps(id: string) {
    return this.httpClient.get<ILoanProductStep[]>(`loan-api/loan-products/steps/${id}`);
  }

  updateProductSteps(id: string, payload: { applicationStepIds: string[] }) {
    return this.httpClient.put(`loan-api/loan-products/steps/${id}`, payload);
  }
}
