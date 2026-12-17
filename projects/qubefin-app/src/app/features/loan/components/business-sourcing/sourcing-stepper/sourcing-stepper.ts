import { NgClass } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';

// A horizontal stepper. Steps before `current` (0-based) are done, `current` is active.
// `labelsBelow` puts the labels under the dots (the 7-step loan lead); otherwise they sit beside them.
@Component({
  selector: 'qfin-sourcing-stepper',
  imports: [NgClass, LucideDynamicIcon],
  templateUrl: './sourcing-stepper.html',
})
export class SourcingStepper {
  readonly steps = input.required<string[]>();
  readonly current = input<number>(0);
  readonly labelsBelow = input<boolean>(false);
  readonly showSummary = input<boolean>(false);

  readonly completed = computed(() => Math.min(this.current(), this.steps().length));
}
