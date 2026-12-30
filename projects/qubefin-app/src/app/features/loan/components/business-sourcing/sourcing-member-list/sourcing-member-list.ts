import { CommonModule } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { ISourcingMember, KycStage } from '../../../models/business-sourcing';
import { initials, isKycVerified, maskAadhaar, maskMobile, toneOf } from '../../../utils/business-sourcing-utils';

const STAGE_LABELS: Record<KycStage, { label: string; css: string; dot: string }> = {
  ApplicationForm: { label: 'Application form', css: 'bg-slate-500/10 text-slate-600 dark:text-slate-300', dot: 'bg-slate-400' },
  PersonalInfo: { label: 'Personal info', css: 'bg-slate-500/10 text-slate-600 dark:text-slate-300', dot: 'bg-slate-400' },
  Aadhaar: { label: 'Aadhaar eKYC', css: 'bg-orange-500/10 text-orange-600 dark:text-orange-400', dot: 'bg-orange-500' },
  VoterId: { label: 'Additional ID', css: 'bg-amber-500/10 text-amber-700 dark:text-amber-400', dot: 'bg-amber-500' },
  BankAccount: { label: 'Bank account', css: 'bg-violet-500/10 text-violet-700 dark:text-violet-300', dot: 'bg-violet-500' },
  Completed: { label: 'Completed', css: 'bg-green-500/10 text-green-700 dark:text-green-400', dot: 'bg-green-600' },
};

// The members of the open group with their KYC state (same table pattern as Employee Records).
@Component({
  selector: 'qfin-sourcing-member-list',
  imports: [CommonModule, MatTableModule, MatPaginatorModule, MatSortModule, MatTooltipModule, LucideDynamicIcon],
  templateUrl: './sourcing-member-list.html',
})
export class SourcingMemberList {
  readonly data = input<ISourcingMember[]>([]);
  readonly totalRecords = input(0);
  readonly pageIndex = input(0);
  readonly pageSize = input(10);
  readonly sortOn = input('name');
  readonly sortDirection = input<'asc' | 'desc'>('asc');
  // false for the Individual list: its rows carry no KYC state, so only the member, the mobile and the action show.
  readonly showKyc = input(true);

  pageChanged = output<PageEvent>();
  onOpen = output<ISourcingMember>();
  sortChanged = output<Sort>();

  readonly columns = computed(() => (this.showKyc() ? ['sl', 'member', 'aadhaarNo', 'mobile', 'checks', 'stage', 'action'] : ['sl', 'member', 'mobile', 'branch', 'creditOfficer', 'action']));

  protected initials = initials;
  protected maskMobile = maskMobile;
  protected toneOf = toneOf;

  protected aadhaarOf(m: ISourcingMember) {
    const masked = m.maskedAadhaarNo ?? m.kyc?.aadhaar?.number;
    return masked ? maskAadhaar(masked) : '—';
  }

  protected stageOf(m: ISourcingMember) {
    return STAGE_LABELS[m.kyc?.stage ?? 'Aadhaar'] ?? STAGE_LABELS.Aadhaar;
  }

  protected actionOf(m: ISourcingMember) {
    if (m.kyc?.bankAccount?.isVerified || m.kyc?.stage === 'Completed') return { label: 'View profile', icon: 'user-check' };
    if (isKycVerified(m.kyc) || m.kyc?.aadhaar?.verified) return { label: 'Continue', icon: 'arrow-right' };
    return { label: 'Start KYC', icon: 'shield-check' };
  }
}
