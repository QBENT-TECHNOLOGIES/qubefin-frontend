import { Component, inject } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { BusinessSourcingStore } from '../../../stores/business-sourcing-store';

// Business Sourcing home: how to source, Groups (JLG / SHG) or Individual.
@Component({
  selector: 'qfin-sourcing-landing',
  imports: [LucideDynamicIcon],
  templateUrl: './sourcing-landing.html',
})
export class SourcingLanding {
  readonly store = inject(BusinessSourcingStore);
}
