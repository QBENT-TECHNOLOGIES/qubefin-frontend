import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { ApiPaths } from 'qubefin-core';
import { IAddGroupMemberRequest, IGroupDecisionRequest, IGroupRequest } from '../models/group';

@Service()
export class GroupService {
  private readonly httpClient = inject(HttpClient);
  private readonly basePath = `${ApiPaths.GLOBAL}/groups`;

  create(request: IGroupRequest) {
    return this.httpClient.post(this.basePath, request);
  }

  update(id: string, request: IGroupRequest) {
    return this.httpClient.put(`${this.basePath}/${id}`, request);
  }

  // The Head of the branch or the Area Manager approves or rejects a Pending group.
  decide(id: string, request: IGroupDecisionRequest) {
    return this.httpClient.post(`${this.basePath}/${id}/decision`, request);
  }

  // Only the Credit Officer who owns the group adds a member (initial info).
  addMember(groupId: string, request: IAddGroupMemberRequest) {
    return this.httpClient.post(`${this.basePath}/${groupId}/members`, request);
  }

  // The Member Application Form (PDF) of a member, from the Report service.
  downloadApplicationForm(memberId: string) {
    return this.httpClient.get(`${ApiPaths.REPORT}/member-application/${memberId}`, { responseType: 'blob' });
  }

  // The signed Member Application Form, uploaded by the Credit Officer of the group.
  uploadSignedForm(memberId: string, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return this.httpClient.post(`${ApiPaths.GLOBAL}/members/${memberId}/application-form`, formData);
  }
}
