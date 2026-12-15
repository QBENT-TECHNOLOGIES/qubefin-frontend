import { HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { from, switchMap } from 'rxjs';
import { ENV_CONFIG } from 'qubefin-core';
import { BUSINESS_SOURCING_REQUEST } from '../services/business-sourcing-service';

/**
 * Answers the Business Sourcing requests (KYC status, Aadhaar eKYC, Voter ID, penny drop, and the group / member
 * reads those screens make) from an in-browser mock when `useBusinessSourcingMocks` is true in the environment.
 * Only requests sent with the BUSINESS_SOURCING_REQUEST context are touched, so Group Master, the Member page
 * and everything else keep using the real global-api.
 *
 * Step-by-step integration: endpoints listed in `businessSourcingLiveEndpoints` (e.g. `'GET members/{id}/kyc-status'`)
 * go to the real backend even while the mock is on. `{x}` matches one path segment; the query string is ignored.
 *
 * Register it after the auth and error interceptors. The mock itself is lazy-loaded.
 * Remove this interceptor (and the mocks folder) once the backend endpoints are live.
 */
export const businessSourcingMockInterceptor: HttpInterceptorFn = (req, next) => {
  const env = inject(ENV_CONFIG);
  if (!env?.useBusinessSourcingMocks || !req.context.get(BUSINESS_SOURCING_REQUEST) || !req.url.includes('global-api/')) {
    return next(req);
  }
  if (isLive(req, env.businessSourcingLiveEndpoints)) return next(req);
  return from(import('./business-sourcing-mock-backend')).pipe(switchMap((m) => m.handleBusinessSourcingRequest(req)));
};

const patternCache = new Map<string, { method: string; regex: RegExp }>();

function isLive(req: HttpRequest<unknown>, endpoints: readonly string[] | undefined): boolean {
  if (!endpoints?.length) return false;
  const path = req.url.split('global-api/')[1].split('?')[0].replace(/\/+$/, '');
  return endpoints.some((e) => {
    let p = patternCache.get(e);
    if (!p) {
      const [method, route = ''] = e.trim().split(/\s+/);
      const body = route
        .replace(/^\/+|\/+$/g, '')
        .split('/')
        .map((s) => (/^\{.+\}$/.test(s) ? '[^/]+' : s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
        .join('/');
      p = { method: method.toUpperCase(), regex: new RegExp(`^${body}$`) };
      patternCache.set(e, p);
    }
    return p.method === req.method && p.regex.test(path);
  });
}
