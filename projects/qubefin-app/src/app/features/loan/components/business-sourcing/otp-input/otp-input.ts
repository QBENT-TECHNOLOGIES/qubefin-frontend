import { NgClass } from '@angular/common';
import { Component, computed, ElementRef, input, model, output, viewChildren } from '@angular/core';

// Boxed one-time-code input: one digit per box, moves forward on typing, back on Backspace,
// and fills every box from a pasted code.
@Component({
  selector: 'qfin-otp-input',
  imports: [NgClass],
  templateUrl: './otp-input.html',
})
export class OtpInput {
  readonly length = input<number>(6);
  readonly disabled = input<boolean>(false);
  readonly invalid = input<boolean>(false);
  readonly value = model<string>('');
  readonly completed = output<string>();

  private readonly boxes = viewChildren<ElementRef<HTMLInputElement>>('box');

  readonly slots = computed(() => Array.from({ length: this.length() }, (_, i) => i));
  readonly activeIndex = computed(() => Math.min(this.value().length, this.length() - 1));

  digitAt(i: number): string {
    return this.value()[i] ?? '';
  }

  focus(index = this.activeIndex()) {
    this.boxes()[index]?.nativeElement.focus();
  }

  protected onInput(event: Event, index: number) {
    const el = event.target as HTMLInputElement;
    const digits = el.value.replace(/\D/g, '');
    if (!digits) {
      el.value = this.digitAt(index);
      return;
    }
    // A phone keyboard can insert the whole code into one box.
    this.setFrom(index, digits);
  }

  protected onKeydown(event: KeyboardEvent, index: number) {
    if (event.key === 'Backspace') {
      event.preventDefault();
      const chars = this.value().split('');
      if (chars[index]) {
        this.value.set(chars.slice(0, index).join(''));
      } else if (index > 0) {
        this.value.set(chars.slice(0, index - 1).join(''));
        this.focus(index - 1);
      }
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      this.focus(index - 1);
    } else if (event.key === 'ArrowRight' && index < this.length() - 1) {
      event.preventDefault();
      this.focus(index + 1);
    }
  }

  protected onPaste(event: ClipboardEvent, index: number) {
    event.preventDefault();
    const digits = (event.clipboardData?.getData('text') ?? '').replace(/\D/g, '');
    if (digits) this.setFrom(index, digits);
  }

  // Boxes are filled left to right, so a digit typed in a later box goes to the first empty one.
  private setFrom(index: number, digits: string) {
    const start = Math.min(index, this.value().length);
    const next = (this.value().slice(0, start) + digits).slice(0, this.length());
    this.value.set(next);
    // Re-sync the DOM boxes (the typed box may hold more than one character).
    this.boxes().forEach((b, i) => (b.nativeElement.value = next[i] ?? ''));
    if (next.length >= this.length()) {
      this.boxes()[this.length() - 1]?.nativeElement.blur();
      this.completed.emit(next);
    } else {
      this.focus(next.length);
    }
  }
}
