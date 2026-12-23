import { httpResource } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { ApiPaths, AuthStore } from 'qubefin-core';
import { skipLoader } from '../../../interceptors/loader.interceptor';
import { EmployeeProfileResponse } from '../../../models/employee-profile-response';

@Injectable({
  providedIn: 'root',
})
export class LoggedInUserInfoStore {
  private readonly authStore = inject(AuthStore);

  private readonly basePath = `${ApiPaths.APP}/users`;

  readonly loggedInUserInfoResource = httpResource<EmployeeProfileResponse>(() =>
    this.authStore.isAuthenticated()
      ? { url: `${this.basePath}/login-info`, context: skipLoader() }
      : undefined,
  );

  readonly loggedInUserInfo = computed(() => this.loggedInUserInfoResource.value());

  readonly loading = computed(() => this.loggedInUserInfoResource.isLoading());

  readonly error = computed(() => this.loggedInUserInfoResource.error());

  refresh(): void {
    this.loggedInUserInfoResource.reload();
  }
}
