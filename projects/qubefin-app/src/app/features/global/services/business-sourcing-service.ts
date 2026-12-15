import { HttpClient, HttpContext, HttpContextToken } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { ApiPaths } from 'qubefin-core';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';
import {
  IGroupKycSummaryItem,
  ISourcingMember,
  IAadhaarOtpRequest,
  IAadhaarOtpResponse,
  IAadhaarVerifyRequest,
  IAadhaarVerifyResponse,
  IBankAccountVerifyRequest,
  IBankAccountVerifyResponse,
  IUpiLinkResponse,
  IMemberBankAccount,
  IMemberKycStatus,
  IVoterIdVerifyResponse,
} from '../models/business-sourcing';
import { IGroupDetail, IGroupListItem, IGroupMembers } from '../models/group';
import { IMemberDocument, IMemberPersonalInfo, KycDocument } from '../../Members/models/member-detail';

// Marks the requests of the Business Sourcing screens. Only these are answered by the
// business sourcing mock (environment.useBusinessSourcingMocks), so Group Master and the
// Member page keep using the real global-api. Never sent to the server.
export const BUSINESS_SOURCING_REQUEST = new HttpContextToken<boolean>(() => false);

export function businessSourcingContext() {
  return new HttpContext().set(BUSINESS_SOURCING_REQUEST, true);
}

@Service()
export class BusinessSourcingService {
  private readonly httpClient = inject(HttpClient);
  private readonly basePath = `${ApiPaths.GLOBAL}/members`;

  private get options() {
    return { context: businessSourcingContext() };
  }

  // One page of the user's groups (groups/search: page size 1 to 100).
  searchGroups(pageIndex: number, pageSize: number) {
    return this.httpClient.post<{ results: IGroupListItem[]; totalRecords: number }>(
      `${ApiPaths.GLOBAL}/groups/search`,
      { searchText: '', status: '', sortOn: 'name', sortDirection: 'asc', pageIndex, pageSize },
      this.options,
    );
  }

  getGroup(groupId: string) {
    return this.httpClient.get<IGroupDetail>(`${ApiPaths.GLOBAL}/groups/${groupId}`, this.options);
  }

  getGroupMembers(groupId: string) {
    return this.httpClient.get<IGroupMembers>(`${ApiPaths.GLOBAL}/groups/${groupId}/members`, this.options);
  }

  getKycStatus(memberId: string) {
    return this.httpClient.get<IMemberKycStatus>(`${this.basePath}/${memberId}/kyc-status`, this.options);
  }

  // The KYC status of every member of a group, in one call.
  getGroupMembersKycStatus(groupId: string) {
    return this.httpClient.get<IMemberKycStatus[]>(`${ApiPaths.GLOBAL}/groups/${groupId}/members/kyc-status`, this.options);
  }

  // The KYC counts (members / verified / pending) of many groups, in one call.
  getGroupsKycSummary(groupIds: string[]) {
    return this.httpClient.post<IGroupKycSummaryItem[]>(`${ApiPaths.GLOBAL}/groups/kyc-summary`, { groupIds }, this.options);
  }

  // The members of a group joined with their KYC status: two calls, run together.
  getGroupMembersWithKyc(groupId: string): Observable<ISourcingMember[]> {
    return forkJoin({
      members: this.getGroupMembers(groupId),
      kyc: this.getGroupMembersKycStatus(groupId).pipe(catchError(() => of([] as IMemberKycStatus[]))),
    }).pipe(
      map(({ members, kyc }) => {
        const byId = new Map(kyc.map((k) => [k.memberId, k]));
        return (members?.members ?? []).map((m): ISourcingMember => {
          const status = byId.get(m.id) ?? null;
          return {
            id: m.id,
            code: m.code ?? status?.memberCode ?? null,
            fullName: m.fullName,
            mobileNo: m.mobileNo,
            maskedAadhaarNo: m.maskedAadhaarNo ?? null,
            kyc: status,
          };
        });
      }),
    );
  }

  getPersonalDetails(memberId: string) {
    return this.httpClient.get<IMemberPersonalInfo>(`${this.basePath}/personal-details/${memberId}`, this.options);
  }

  // Aadhaar eKYC: send the OTP to the Aadhaar-linked mobile, then verify it.
  sendAadhaarOtp(memberId: string, request: IAadhaarOtpRequest) {
    return this.httpClient.post<IAadhaarOtpResponse>(`${this.basePath}/${memberId}/kyc/aadhaar/otp`, request, this.options);
  }

  verifyAadhaar(memberId: string, request: IAadhaarVerifyRequest) {
    return this.httpClient.post<IAadhaarVerifyResponse>(`${this.basePath}/${memberId}/kyc/aadhaar/verify`, request, this.options);
  }

  verifyVoterId(memberId: string, epicNumber: string) {
    return this.httpClient.post<IVoterIdVerifyResponse>(`${this.basePath}/${memberId}/kyc/voter-id`, { epicNumber }, this.options);
  }

  // The KYC documents of the member: the same endpoints as the KYC tab of the Member page.
  getKycDocumentTypes() {
    return this.httpClient.get<KycDocument[]>(`${ApiPaths.GLOBAL}/kyc-documents`, this.options);
  }

  getDocuments(memberId: string) {
    return this.httpClient.get<IMemberDocument[] | { documents: IMemberDocument[] }>(
      `${this.basePath}/documents/${memberId}`,
      this.options,
    );
  }

  updateDocuments(memberId: string, formData: FormData) {
    return this.httpClient.put(`${this.basePath}/documents/${memberId}`, formData, this.options);
  }

  // Disbursal bank account, verified by penny drop.
  getBankAccount(memberId: string) {
    return this.httpClient.get<IMemberBankAccount | null>(`${this.basePath}/${memberId}/bank-account`, this.options);
  }

  verifyBankAccount(memberId: string, request: IBankAccountVerifyRequest) {
    return this.httpClient.post<IBankAccountVerifyResponse>(
      `${this.basePath}/${memberId}/bank-account/verify`,
      request,
      this.options,
    );
  }

  // Reverse penny drop: a UPI link / QR code for the member to pay ₹1 from their own account.
  createUpiLink(memberId: string, accountHolderName: string | null) {
    return this.httpClient.post<IUpiLinkResponse>(`${this.basePath}/${memberId}/bank-account/upi-link`, { accountHolderName }, this.options);
  }

  // Pending until the member pays; Valid saves the account the ₹1 came from.
  getUpiLinkStatus(memberId: string, verificationId: string) {
    return this.httpClient.post<IBankAccountVerifyResponse>(
      `${this.basePath}/${memberId}/bank-account/upi-link/${verificationId}/status`,
      {},
      this.options,
    );
  }
}
