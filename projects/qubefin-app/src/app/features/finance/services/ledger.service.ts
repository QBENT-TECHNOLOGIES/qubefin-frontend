import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';
import { ILedgerOption } from '../models/ledger';

/** Every Finance API path used by the app lives here. */
const FINANCE_API = 'finance-api';

export const FINANCE_ENDPOINTS = {
  ledgers: `${FINANCE_API}/account-ledgers`,
} as const;

/** Rows requested for a searchable dropdown. */
const DROPDOWN_LIMIT = 50;

@Injectable({
  providedIn: 'root',
})
export class LedgerService {
  private readonly httpClient = inject(HttpClient);

  /** The first rows with no search text: the same for every dropdown, so it is fetched once and reused. */
  private firstPage$?: Observable<ILedgerOption[]>;

  /** Ledgers by code order; `searchText` matches description, code or alias. Capped for dropdown use. */
  getLedgers(searchText = ''): Observable<ILedgerOption[]> {
    if (!searchText.trim()) {
      this.firstPage$ ??= this.request('').pipe(shareReplay({ bufferSize: 1, refCount: false }));
      return this.firstPage$;
    }
    return this.request(searchText);
  }

  private request(searchText: string) {
    let params = new HttpParams().set('limit', DROPDOWN_LIMIT);
    if (searchText.trim()) {
      params = params.set('searchText', searchText.trim());
    }
    return this.httpClient.get<ILedgerOption[]>(FINANCE_ENDPOINTS.ledgers, { params });
  }
}
