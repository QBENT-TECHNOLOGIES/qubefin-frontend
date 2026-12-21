import { HttpClient } from '@angular/common/http';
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
  IMobileOtpResponse,
  IMemberSearchResponse,
  IMemberSourcingSummary,
  IVoterIdVerifyResponse,
} from '../models/business-sourcing';
import { IGroupDetail, IGroupListItem, IGroupMembers } from '../../global/models/group';
import { IMemberDocument, IMemberPersonalInfo, KycDocument } from '../../Members/models/member-detail';

@Service()
export class BusinessSourcingService {
  private readonly httpClient = inject(HttpClient);
  private readonly basePath = `${ApiPaths.GLOBAL}/members`;

  // One page of the user's groups (groups/search: page size 1 to 100).
  searchGroups(pageIndex: number, pageSize: number) {
    return this.httpClient.post<{ results: IGroupListItem[]; totalRecords: number }>(
      `${ApiPaths.GLOBAL}/groups/search`,
      { searchText: '', status: '', sortOn: 'name', sortDirection: 'asc', pageIndex, pageSize },
    );
  }

  // The Individual card: members the user can see and active borrowers.
  getMemberSourcingSummary() {
    return this.httpClient.get<IMemberSourcingSummary>(`${this.basePath}/sourcing-summary`);
  }

  // One page of the members the user can see (members/search), with no group needed.
  searchMembers(searchText: string, pageIndex: number, pageSize: number) {
    return this.httpClient.post<IMemberSearchResponse>(`${this.basePath}/search`, {
      searchText,
      sortOn: 'name',
      sortDirection: 'asc',
      pageIndex,
      pageSize,
    });
  }

  getGroup(groupId: string) {
    return this.httpClient.get<IGroupDetail>(`${ApiPaths.GLOBAL}/groups/${groupId}`);
  }

  getGroupMembers(groupId: string) {
    return this.httpClient.get<IGroupMembers>(`${ApiPaths.GLOBAL}/groups/${groupId}/members`);
  }

  getKycStatus(memberId: string) {
    return this.httpClient.get<IMemberKycStatus>(`${this.basePath}/${memberId}/kyc-status`);
  }

  // The KYC status of every member of a group, in one call.
  getGroupMembersKycStatus(groupId: string) {
    return this.httpClient.get<IMemberKycStatus[]>(`${ApiPaths.GLOBAL}/groups/${groupId}/members/kyc-status`);
  }

  // The KYC counts (members / verified / pending) of many groups, in one call.
  getGroupsKycSummary(groupIds: string[]) {
    return this.httpClient.post<IGroupKycSummaryItem[]>(`${ApiPaths.GLOBAL}/groups/kyc-summary`, { groupIds });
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
    return this.httpClient.get<IMemberPersonalInfo>(`${this.basePath}/personal-details/${memberId}`);
  }

  // Mobile verification (before the eKYC): an SMS OTP to the member's mobile; a changed number is saved first.
  sendMobileOtp(memberId: string, mobileNo: string) {
    return this.httpClient.post<IMobileOtpResponse>(`${this.basePath}/${memberId}/mobile/otp`, { mobileNo });
  }

  verifyMobileOtp(memberId: string, otp: string) {
    return this.httpClient.post<string>(`${this.basePath}/${memberId}/mobile/verify`, { otp });
  }

  // Aadhaar eKYC: send the OTP to the Aadhaar-linked mobile, then verify it.
  sendAadhaarOtp(memberId: string, request: IAadhaarOtpRequest) {
    return this.httpClient.post<IAadhaarOtpResponse>(`${this.basePath}/${memberId}/kyc/aadhaar/otp`, request);
  }

  verifyAadhaar(memberId: string, request: IAadhaarVerifyRequest) {
    return this.httpClient.post<IAadhaarVerifyResponse>(`${this.basePath}/${memberId}/kyc/aadhaar/verify`, request);
  }

  // The member's last Valid Voter ID verification (null when none), to show the card details again after a reload.
  getVoterVerification(memberId: string) {
    return this.httpClient.get<IVoterIdVerifyResponse | null>(`${this.basePath}/${memberId}/kyc/voter-id`);
  }

  verifyVoterId(memberId: string, epicNumber: string) {
    return this.httpClient.post<IVoterIdVerifyResponse>(`${this.basePath}/${memberId}/kyc/voter-id`, { epicNumber });
  }

  // The KYC documents of the member: the same endpoints as the KYC tab of the Member page.
  getKycDocumentTypes() {
    return this.httpClient.get<KycDocument[]>(`${ApiPaths.GLOBAL}/kyc-documents`);
  }

  getDocuments(memberId: string) {
    return this.httpClient.get<IMemberDocument[] | { documents: IMemberDocument[] }>(
      `${this.basePath}/documents/${memberId}`,
    );
  }

  updateDocuments(memberId: string, formData: FormData) {
    return this.httpClient.put(`${this.basePath}/documents/${memberId}`, formData);
  }

  // Disbursal bank account, verified by penny drop.
  getBankAccount(memberId: string) {
    return this.httpClient.get<IMemberBankAccount | null>(`${this.basePath}/${memberId}/bank-account`);
  }

  verifyBankAccount(memberId: string, request: IBankAccountVerifyRequest) {
    return this.httpClient.post<IBankAccountVerifyResponse>(
      `${this.basePath}/${memberId}/bank-account/verify`,
      request,
    );
  }

  // Reverse penny drop: a UPI link / QR code for the member to pay ₹1 from their own account.
  createUpiLink(memberId: string, accountHolderName: string | null) {
    return this.httpClient.post<IUpiLinkResponse>(`${this.basePath}/${memberId}/bank-account/upi-link`, { accountHolderName });
  }

  // Pending until the member pays; Valid saves the account the ₹1 came from.
  getUpiLinkStatus(memberId: string, verificationId: string) {
    return this.httpClient.post<IBankAccountVerifyResponse>(
      `${this.basePath}/${memberId}/bank-account/upi-link/${verificationId}/status`,
      {},
    );
  }
}
