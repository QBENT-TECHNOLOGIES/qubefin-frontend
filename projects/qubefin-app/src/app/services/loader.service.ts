import { Injectable, computed, signal } from '@angular/core';

/**
 * Global loader state.
 *
 * Multiple sources (route navigation, HTTP requests) can request the loader at the
 * same time, so each source keeps its own counter and the loader stays visible until
 * all of them are done.
 */
@Injectable({ providedIn: 'root' })
export class LoaderService {
  private readonly navigationCount = signal(1); // starts on: initial app load
  private readonly requestCount = signal(0);

  readonly isLoading = computed(() => this.navigationCount() > 0 || this.requestCount() > 0);

  navigationStart(): void {
    this.navigationCount.set(1);
  }

  navigationEnd(): void {
    this.navigationCount.set(0);
  }

  show(): void {
    this.requestCount.update((n) => n + 1);
  }

  hide(): void {
    this.requestCount.update((n) => Math.max(0, n - 1));
  }
}
