import { Component, signal, ChangeDetectionStrategy, inject } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { LoaderService } from './services/loader.service';
import {
  NavigationStart,
  NavigationEnd,
  NavigationCancel,
  NavigationError,
  Router,
  RouterOutlet,
} from '@angular/router';

function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  if (nav.userAgentData?.mobile) return true;
  const ua = nav.userAgent;
  if (/Android|iPhone|iPad|iPod|Mobile|Windows Phone|BlackBerry|Opera Mini/i.test(ua)) return true;
  // iPadOS reports itself as a Mac but has a touch screen
  if (/Macintosh/i.test(ua) && nav.maxTouchPoints > 1) return true;
  // "Request desktop site" on Android/other phones spoofs the user agent, but the device is
  // still a small touch-first screen (coarse primary pointer, small physical screen).
  const smallScreen = Math.min(screen.width, screen.height) <= 820;
  const touchFirst = nav.maxTouchPoints > 0 && window.matchMedia('(pointer: coarse)').matches;
  return touchFirst && smallScreen;
}

@Component({
  selector: 'qfin-root',
  imports: [RouterOutlet, LucideDynamicIcon],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class App {
  protected readonly title = signal('qubefin-app');
  private readonly loader = inject(LoaderService);
  readonly isLoading = this.loader.isLoading;

  /** Phones/tablets are not supported: show a message instead of the app. */
  readonly isMobileDevice = signal(isMobileDevice());

  constructor(
    private router: Router,
  ) {
    this.router.events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.loader.navigationStart();
      }

      if (
        event instanceof NavigationEnd ||
        event instanceof NavigationCancel ||
        event instanceof NavigationError
      ) {
        this.loader.navigationEnd();
      }
    });
  }
}
