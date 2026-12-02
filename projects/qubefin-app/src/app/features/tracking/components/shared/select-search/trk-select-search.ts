import { Component, ElementRef, Injector, afterNextRender, inject, input, model, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatOption } from '@angular/material/core';
import { MatSelect } from '@angular/material/select';
import { LucideDynamicIcon } from '@lucide/angular';

/** True when every word of `query` is found in one of `fields` (case-insensitive). Empty query = match. */
export function matchesWords(query: string, ...fields: (string | null | undefined)[]): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = fields.filter(Boolean).join(' ').toLowerCase();
  return words.every((w) => text.includes(w));
}

/**
 * Search box pinned at the top of a `mat-select` panel. Put it first inside the `<mat-select>`; the parent filters its
 * `<mat-option>`s with `[(query)]` (e.g. with `matchesWords`). The box is emptied and focused each time the panel opens.
 * Letters and space stay in the box (mat-select would use them for typeahead); arrows move through the list; Enter picks
 * the highlighted match, or the first match. Esc / Tab close the panel as usual.
 */
@Component({
  selector: 'qfin-trk-select-search',
  imports: [LucideDynamicIcon],
  template: `
    <div class="trk-select-search">
      <svg lucideIcon="search" class="w-4 h-4 shrink-0"></svg>
      <input #box type="text" autocomplete="off" [placeholder]="placeholder()" [attr.aria-label]="placeholder()"
        [value]="query()" (input)="setQuery($any($event.target).value)" (keydown)="onKeydown($event)">
      @if (query()) {
      <button type="button" class="trk-icon-btn !w-6 !h-6" aria-label="Clear search" (click)="clear()">
        <svg lucideIcon="x" class="w-3.5 h-3.5"></svg>
      </button>
      }
    </div>
    @if (noMatch() && query()) {
    <p class="trk-select-empty">No match for "{{ query() }}".</p>
    }
  `,
})
export class TrkSelectSearch {
  private readonly select = inject(MatSelect);
  private readonly injector = inject(Injector);
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');

  readonly placeholder = input('Search');
  /** The search text (two-way): the parent filters its options with it. */
  readonly query = model('');
  /** Set by the parent when its filtered list is empty. */
  readonly noMatch = input(false);

  constructor() {
    this.select.openedChange.pipe(takeUntilDestroyed()).subscribe((open) => {
      if (!open) return;
      this.query.set('');
      const el = this.box()?.nativeElement;
      if (el) el.value = '';
      setTimeout(() => el?.focus());
    });
  }

  setQuery(q: string) {
    this.query.set(q);
    // Once the list has re-rendered, highlight the first real match (not an "All …" option with a null value).
    afterNextRender(() => this.highlightFirst(), { injector: this.injector });
  }

  clear() {
    this.setQuery('');
    this.box()?.nativeElement.focus();
  }

  onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' || e.key === 'Tab') return;
    e.stopPropagation();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      this.select._handleKeydown(e);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const opts = this.choices();
      const active = this.select._keyManager?.activeItem as MatOption | null | undefined;
      const pick = active && opts.includes(active) ? active : this.query().trim() ? opts.find((o) => o.value != null) : null;
      pick?._selectViaInteraction();
    }
  }

  private choices(): MatOption[] {
    return (this.select.options?.toArray() ?? []).filter((o) => !o.disabled);
  }

  private highlightFirst() {
    const all = this.select.options?.toArray() ?? [];
    const i = this.query().trim() ? all.findIndex((o) => !o.disabled && o.value != null) : -1;
    if (i >= 0) this.select._keyManager?.setActiveItem(i);
  }
}
