import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ApiPaths } from 'qubefin-core';
import { GroupTransferRow, TransferGroupsRequest } from '../models/group-transfer';

/** Group Transfer page calls. Lookups that never page are httpResources in the page. */
@Injectable({ providedIn: 'root' })
export class GroupTransferService {
  private readonly http = inject(HttpClient);
  private readonly basePath = `${ApiPaths.GLOBAL}/group-transfers`;

  /** All groups move or none. The reply is the database message, e.g. "3 group(s) transferred." */
  transfer(req: TransferGroupsRequest) {
    return this.http.post<string>(this.basePath, req);
  }

  /** One page of recent transfers (newest first) for infinite scroll. */
  recent(skip: number, top: number) {
    return this.http.get<GroupTransferRow[]>(`${this.basePath}/recent`, { params: { skip, top } });
  }
}
