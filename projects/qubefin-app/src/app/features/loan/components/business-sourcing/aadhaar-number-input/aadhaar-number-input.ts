import { NgClass } from '@angular/common';
import { Component, computed, ElementRef, input, model, signal, viewChildren } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';

// 12-digit Aadhaar number typed in 3 groups of 4, with show / hide.
@Component({
  selector: 'qfin-aadhaar-number-input',
  imports: [NgClass, LucideDynamicIcon],
  templateUrl: './aadhaar-number-input.html',
  host: { class: 'block w-full min-w-0' },
})
export class AadhaarNumberInput {
  readonly disabled = input<boolean>(false);
  readonly value = model<string>('');
  readonly visible = signal(true);

  private readonly groups = viewChildren<ElementRef<HTMLInputElement>>('group');

  readonly parts = computed(() => [0, 1, 2].map((i) => this.value().slice(i * 4, i * 4 + 4)));
  readonly complete = computed(() => this.value().length === 12);

  protected onInput(event: Event, index: number) {
    const el = event.target as HTMLInputElement;
    const digits = el.value.replace(/\D/g, '');
    const before = this.value().slice(0, index * 4);
    const after = this.value().slice(index * 4 + 4);
    // Digits beyond 4 (typing on, or a pasted full number) flow into the next groups.
    const next = (before + digits + (digits.length > 4 ? '' : after)).slice(0, 12);
    this.value.set(next);
    this.groups().forEach((g, i) => (g.nativeElement.value = next.slice(i * 4, i * 4 + 4)));
    if (digits.length >= 4) {
      const target = Math.min(Math.floor(Math.min((before + digits).length, 11) / 4), 2);
      if (target !== index) this.groups()[target]?.nativeElement.focus();
    }
  }

  protected onKeydown(event: KeyboardEvent, index: number) {
    const el = event.target as HTMLInputElement;
    if (event.key === 'Backspace' && !el.value && index > 0) {
      event.preventDefault();
      const prev = this.groups()[index - 1]?.nativeElement;
      if (prev) {
        prev.focus();
        this.value.set(this.value().slice(0, index * 4 - 1));
        prev.value = this.parts()[index - 1];
      }
    }
  }

  protected toggle() {
    this.visible.update((v) => !v);
  }
}
