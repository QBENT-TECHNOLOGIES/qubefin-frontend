import { HttpContext, HttpContextToken, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { finalize } from 'rxjs';
import { LoaderService } from '../services/loader.service';

/**
 * Set on a request to keep it from showing the global loader (e.g. polling, live tracking):
 *   http.get(url, { context: new HttpContext().set(SKIP_LOADER, true) })
 * or: { context: skipLoader() }
 */
export const SKIP_LOADER = new HttpContextToken<boolean>(() => false);

export const skipLoader = () => new HttpContext().set(SKIP_LOADER, true);

export const LoaderInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.context.get(SKIP_LOADER)) {
    return next(req);
  }

  const loader = inject(LoaderService);
  loader.show();

  // finalize runs on complete, error and unsubscribe (cancelled request)
  return next(req).pipe(finalize(() => loader.hide()));
};
