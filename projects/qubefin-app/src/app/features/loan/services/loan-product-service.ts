import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ApiPaths, EMPTY_UUID } from 'qubefin-core';
import {
  ILoanProductBasicInfo,
  ILoanProductSteps,
  ILoanWorkflowDocument,
  ILoanWorkflowSave,
  ILoanWorkflowStage,
  IApplicationStep,
  ILoanLedgerMapping,
  ILoanCreditAssessmentRequest,
  ILoanCreditAssessmentResponse,
  ILoanProductRules,
  IPost,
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
  // ---- Rules and eligibility of a product ----
  getRules(id: string) {
    return this.httpClient.get<ILoanProductRules>(`loan-api/loan-products/${id}/rules`);
  }

  saveRules(id: string, payload: ILoanProductRules) {
    return this.httpClient.put(`loan-api/loan-products/${id}/rules`, payload);
  }

  // ---- Credit assessment of a product ----
  getCreditAssessment(id: string, defaults = false) {
    return this.httpClient.get<ILoanCreditAssessmentResponse>(`loan-api/loan-products/${id}/credit-assessment`, {
      params: defaults ? { defaults: true } : {},
    });
  }

  saveCreditAssessment(id: string, payload: ILoanCreditAssessmentRequest) {
    return this.httpClient.put(`loan-api/loan-products/${id}/credit-assessment`, payload);
  }

  // ---- Ledger mapping of a product ----
  getLedgerMapping(id: string) {
    return this.httpClient.get<ILoanLedgerMapping>(`loan-api/loan-products/${id}/ledger-mapping`);
  }

  saveLedgerMapping(id: string, payload: ILoanLedgerMapping) {
    return this.httpClient.put(`loan-api/loan-products/${id}/ledger-mapping`, payload);
  }

  // ---- Application steps of a product ----
  getProductSteps(id: string) {
    return this.httpClient.get<ILoanProductSteps>(`loan-api/loan-products/${id}/application-steps`);
  }

  updateProductSteps(id: string, payload: ILoanProductSteps) {
    return this.httpClient.put(`loan-api/loan-products/${id}/application-steps`, payload);
  }

  // ---- Approval workflow ----
  getWorkflows(productId: string) {
    return this.httpClient.get<ILoanWorkflowStage[]>(`loan-api/loan-products/${productId}/workflows`);
  }

  /** Product steps flagged with the ones selected for the workflow stage (omit the id for a new stage). */
  getWorkflowSteps(productId: string, workflowId?: string) {
    return this.httpClient.get<IApplicationStep[]>(`loan-api/loan-products/${productId}/workflows/steps`, {
      params: workflowId ? { workflowId } : {},
    });
  }

  getWorkflowDocuments(productId: string, workflowId?: string) {
    return this.httpClient.get<ILoanWorkflowDocument[]>(
      `loan-api/loan-products/${productId}/workflows/documents`,
      { params: workflowId ? { workflowId } : {} },
    );
  }

  saveWorkflow(productId: string, workflow: ILoanWorkflowSave) {
    const url = `loan-api/loan-products/${productId}/workflows`;
    return workflow.loanWorkflowId && workflow.loanWorkflowId !== EMPTY_UUID
      ? this.httpClient.put(`${url}/${workflow.loanWorkflowId}`, workflow)
      : this.httpClient.post(url, workflow);
  }

  reorderWorkflows(productId: string, items: { loanWorkflowId: string; sequence: number }[]) {
    return this.httpClient.put(`loan-api/loan-products/${productId}/workflows/reorder`, items);
  }

  deleteWorkflow(productId: string, workflowId: string) {
    return this.httpClient.delete(`loan-api/loan-products/${productId}/workflows/${workflowId}`);
  }

  getPosts() {
    return this.httpClient.get<IPost[]>(`${ApiPaths.HRMS}/posts`);
  }
}
