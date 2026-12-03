import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ApiPaths } from 'qubefin-core';

@Injectable({
  providedIn: 'root',
})
export class AttendanceService {
  httpClient = inject(HttpClient);
  applyRegularization(data: any) {
    return this.httpClient.post(`${ApiPaths.HRMS}/attendances/regularizations`, data);
  }
  submitRegularization(data: any) {
    return this.httpClient.post(`${ApiPaths.HRMS}/attendances/regularizations/submit`, data);
  }
  actionRegularizationForOthers(data: any) {
    return this.httpClient.post(
      `${ApiPaths.HRMS}/attendances/regularizations/submit-for-others`,
      data,
    );
  }
  getCalendarDaysByEmployee(year: number, month: number) {
    return this.httpClient.get(`${ApiPaths.HRMS}/holidays/calendar?year=${year}&month=${month}`);
  }
  applyRegularizationForOthers(formData: FormData) {
    return this.httpClient.post(
      `${ApiPaths.HRMS}/attendances/regularizations/apply-for-others`,
      formData,
    );
  }
  applyAttendanceForOthers(formData: FormData) {
    return this.httpClient.post(`${ApiPaths.HRMS}/attendances/apply-for-others`, formData);
  }
}
