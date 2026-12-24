import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { EMPTY_UUID } from 'qubefin-core';
import { catchError, of, tap } from 'rxjs';
import { IAccountLedger } from '../../models/ledger';
import { LedgerService } from '../../services/ledger.service';

@Component({
  selector: 'qfin-ledger-view',
  imports: [CommonModule, CurrencyPipe, DatePipe, MatTooltipModule, LucideDynamicIcon],
  templateUrl: './ledger-view.html',
})
export class LedgerView {
  ledgerId = input<string>(EMPTY_UUID);

  onEdit = output<string>();

  private readonly ledgerService = inject(LedgerService);

  readonly ledger = signal<IAccountLedger | null>(null);

  readonly ledgerResource = rxResource({
    params: () => this.ledgerId(),
    stream: ({ params: id }) => {
      if (!id || id === EMPTY_UUID) {
        this.ledger.set(null);
        return of(null);
      }

      return this.ledgerService.getLedgerById(id).pipe(
        tap((resp) => this.ledger.set(resp)),
        catchError(() => {
          this.ledger.set(null);
          return of(null);
        }),
      );
    },
  });
}
