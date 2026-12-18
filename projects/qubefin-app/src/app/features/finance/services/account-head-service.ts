import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  CreateAccountGroupRequest,
  SaveAccountHeadRequest,
  UpdateAccountGroupRequest,
} from '../models/account-head';

@Injectable({
  providedIn: 'root',
})
export class AccountHeadService {
  private readonly http = inject(HttpClient);

  // TODO: tomar finance api er prefix jodi alada hoy ekhane (ar store e) mil rakho
  private readonly headPath = 'finance-api/account-heads';
  private readonly groupPath = 'finance-api/account-groups';

  saveHead(request: SaveAccountHeadRequest): Observable<unknown> {
    return this.http.post(`${this.headPath}/save`, request);
  }

  createGroup(request: CreateAccountGroupRequest): Observable<unknown> {
    return this.http.post(this.groupPath, request);
  }

  updateGroup(request: UpdateAccountGroupRequest): Observable<unknown> {
    return this.http.put(this.groupPath, request);
  }
}
