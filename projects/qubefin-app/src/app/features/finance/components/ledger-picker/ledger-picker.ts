import { CommonModule } from '@angular/common';
import { DOCUMENT } from '@angular/common';
import {
  Component,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  MatAutocompleteModule,
  MatAutocompleteSelectedEvent,
  MatAutocompleteTrigger,
} from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInput, MatInputModule } from '@angular/material/input';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  animationFrameScheduler,
  catchError,
  debounceTime,
  distinctUntilChanged,
  filter,
  fromEvent,
  map,
  of,
  Subject,
  switchMap,
  throttleTime,
} from 'rxjs';
import { ILedgerOption, ILedgerSelection } from '../../models/ledger';
import { LedgerService } from '../../services/ledger.service';

/** One searchable ledger dropdown. The list is searched on the server as the user types. */
@Component({
  selector: 'qfin-ledger-picker',
  imports: [CommonModule, MatFormFieldModule, MatInputModule, MatAutocompleteModule, LucideDynamicIcon],
  templateUrl: './ledger-picker.html',
})
export class LedgerPicker {
  label = input.required<string>();
  required = input(false);
  value = input<ILedgerSelection>({ ledgerId: null, ledgerName: null });
  /** Shows the red border when a required ledger is missing. */
  invalid = input(false);

  valueChange = output<ILedgerSelection>();

  private readonly ledgerService = inject(LedgerService);
  private readonly document = inject(DOCUMENT);
  private readonly matInput = viewChild(MatInput);

  private readonly trigger = viewChild(MatAutocompleteTrigger);
  private readonly inputRef = viewChild<ElementRef<HTMLInputElement>>('ledgerInput');
  private readonly search$ = new Subject<string>();

  protected readonly text = signal('');
  protected readonly options = signal<ILedgerOption[]>([]);
  private readonly selectedName = signal('');

  constructor() {
    // No form control is bound, so tell the form field itself when to show its error style
    // (red outline and the message on the border).
    effect(() => {
      const invalid = this.invalid();
      const input = this.matInput();
      if (input) {
        input.errorState = invalid;
        input.stateChanges.next();
      }
    });

    // Show a value that came from outside (the saved mapping).
    effect(() => {
      const v = this.value();
      untracked(() => {
        if (v.ledgerId) {
          this.text.set(v.ledgerName ?? '');
          this.selectedName.set(v.ledgerName ?? '');
        }
      });
    });

    // The page scrolls inside its own container, which the overlay does not watch. Keep the open list under its field.
    fromEvent(this.document, 'scroll', { capture: true, passive: true })
      .pipe(
        filter(() => !!this.trigger()?.panelOpen),
        throttleTime(0, animationFrameScheduler, { leading: true, trailing: true }),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.trigger()?.updatePosition());

    this.search$
      .pipe(
        map((text) => text.trim()),
        debounceTime(300),
        distinctUntilChanged(),
        switchMap((text) => this.ledgerService.getLedgers(text).pipe(catchError(() => of([])))),
        takeUntilDestroyed(),
      )
      .subscribe((options) => this.options.set(options));
  }

  /** Scrolls the field into view and puts the cursor in it (used to point at a missing required ledger). */
  focus() {
    const el = this.inputRef()?.nativeElement;
    if (!el) {
      return;
    }
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.focus({ preventScroll: true });
    // Focusing opens the list, which would cover the field's own error message; it opens again when typing.
    setTimeout(() => this.trigger()?.closePanel());
  }

  protected ledgerLabel(ledger: ILedgerOption): string {
    return `${ledger.code} - ${ledger.description}`;
  }

  protected displayLedger = (ledger: ILedgerOption | string | null): string =>
    typeof ledger === 'string' ? ledger : ledger ? this.ledgerLabel(ledger) : '';

  /** Loads the first rows when the field is focused, so the list is not empty before typing. */
  protected onFocus() {
    if (this.options().length === 0) {
      this.search$.next('');
    }
  }

  protected onInput(text: string) {
    this.text.set(text);
    if (this.value().ledgerId && text !== this.selectedName()) {
      this.selectedName.set('');
      this.valueChange.emit({ ledgerId: null, ledgerName: null });
    }
    this.search$.next(text);
  }

  protected select(event: MatAutocompleteSelectedEvent) {
    const ledger = event.option.value as ILedgerOption;
    const name = this.ledgerLabel(ledger);
    this.text.set(name);
    this.selectedName.set(name);
    this.valueChange.emit({ ledgerId: ledger.id, ledgerName: name });
  }
}
