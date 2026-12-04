import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ApiPaths } from 'qubefin-core';
import { PagedResult } from '../models/geo';
import { EmployeeGeoTag, EmployeeGeoTagSearchRequest, GeoTag, UpdateGeoTagRequest } from '../models/geo-tag';

@Injectable({ providedIn: 'root' })
export class GeoTagService {
  private readonly http = inject(HttpClient);

  /** Employees for Employee Visit tasks (home geo-tagging), paged. */
  searchEmployees(req: EmployeeGeoTagSearchRequest) {
    return this.http.post<PagedResult<EmployeeGeoTag>>(`${ApiPaths.TRACKING}/geo-tags/employees/search`, req);
  }

  update(geoTagId: string, req: UpdateGeoTagRequest) {
    return this.http.put<GeoTag>(`${ApiPaths.TRACKING}/geo-tags/${geoTagId}`, req);
  }
}
