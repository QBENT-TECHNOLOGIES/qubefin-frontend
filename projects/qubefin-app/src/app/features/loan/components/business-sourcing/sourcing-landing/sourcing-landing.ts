import { NgClass } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { SourcingMode } from '../../../models/business-sourcing';
import { BusinessSourcingStore } from '../../../stores/business-sourcing-store';

// Business Sourcing home: pick the sourcing type, Groups (JLG / SHG) or Individual, then Open.
@Component({
  selector: 'qfin-sourcing-landing',
  imports: [NgClass, RouterLink, LucideDynamicIcon],
  templateUrl: './sourcing-landing.html',
})
export class SourcingLanding {
  readonly store = inject(BusinessSourcingStore);
  // The highlighted card; Open (or a double click) goes in.
  readonly selected = signal<'groups' | 'individual'>('groups');

  protected open(mode: SourcingMode) {
    this.store.openMode(mode);
  }
}
