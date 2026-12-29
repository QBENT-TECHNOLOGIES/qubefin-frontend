import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

/** Right-aligned above the value; below it, or on the left edge, when there is no room. */
const POSITIONS: ConnectedPosition[] = [
  { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -6 },
  { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6 },
  { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -6 },
  { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 6 },
];

/**
 * An odometer reading; hovering (or focusing) it previews the photo taken with it. Without a photo it is plain text.
 *
 *   <qfin-trk-mileage-reading label="Start mileage" [value]="d.startMileage" [photo]="d.startMileagePhoto" />
 */
@Component({
  selector: 'qfin-trk-mileage-reading',
  imports: [CdkConnectedOverlay, CdkOverlayOrigin],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (photo(); as src) {
    <span cdkOverlayOrigin #origin="cdkOverlayOrigin" tabindex="0" class="cursor-zoom-in underline decoration-dotted underline-offset-4"
        [attr.aria-label]="label() + ' ' + (value() ?? 'not entered') + ', photo preview'"
        (mouseenter)="show()" (mouseleave)="hide()" (focus)="show()" (blur)="hide()" (keydown.escape)="hide()">{{ value() ?? '–' }}</span>
    <ng-template cdkConnectedOverlay [cdkConnectedOverlayOrigin]="origin" [cdkConnectedOverlayOpen]="open()"
        [cdkConnectedOverlayPositions]="positions" [cdkConnectedOverlayPush]="true">
        <div class="pointer-events-none w-[288px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1 shadow-xl">
            <p class="px-1 pb-1 text-[11px] font-semibold text-slate-500">{{ label() }} photo</p>
            <div class="relative flex h-[210px] items-center justify-center overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-900">
                @if (state() !== 'failed') {
                <img [src]="src" [alt]="label() + ' odometer photo'" class="h-full w-full object-contain" [class.invisible]="state() !== 'loaded'"
                    (load)="loaded.set(src)" (error)="failed.set(src)" />
                }
                @if (state() !== 'loaded') {
                <span class="absolute px-4 text-center text-xs text-slate-500">
                    {{ state() === 'failed' ? 'Photo could not be loaded. If the report is over an hour old, generate it again.' : 'Loading photo…' }}
                </span>
                }
            </div>
        </div>
    </ng-template>
    } @else {
    {{ value() ?? '–' }}
    }
  `,
})
export class TrkMileageReading {
  readonly label = input.required<string>();
  readonly value = input<number | null>(null);
  /** Signed photo link from the GPS service. */
  readonly photo = input<string | null>();

  readonly positions = POSITIONS;
  readonly open = signal(false);
  /** The link that loaded / failed, so a new link starts from "loading" again. */
  readonly loaded = signal<string | null>(null);
  readonly failed = signal<string | null>(null);
  readonly state = computed(() => (this.failed() === this.photo() ? 'failed' : this.loaded() === this.photo() ? 'loaded' : 'loading'));

  show() {
    // Each opening tries again and waits for the new <img> to load.
    this.loaded.set(null);
    this.failed.set(null);
    this.open.set(true);
  }

  hide() {
    this.open.set(false);
  }
}
