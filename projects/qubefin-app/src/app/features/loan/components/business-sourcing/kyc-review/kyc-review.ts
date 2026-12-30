import { DatePipe, NgClass, NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { LucideDynamicIcon } from '@lucide/angular';
import { DocumentModalService } from 'qubefin-core';
import { catchError, map, of } from 'rxjs';

import { IMemberDocument } from '../../../../Members/models/member-detail';
import { MOBILE_PATTERN } from '../../../models/business-sourcing';
import { BusinessSourcingService } from '../../../services/business-sourcing-service';
import { BusinessSourcingStore } from '../../../stores/business-sourcing-store';
import {
  ageFrom,
  ageSimilarity,
  isKycVerified,
  maskAadhaar,
  maskMobile,
  photoSrc,
  pickResult,
  similarity,
} from '../../../utils/business-sourcing-utils';

// Step 3 of the KYC workspace, Review & confirm: what Aadhaar eKYC and the Voter ID returned, a cross-check of the two and the contact details.
@Component({
  selector: 'qfin-kyc-review',
  imports: [NgClass, NgTemplateOutlet, DatePipe, LucideDynamicIcon],
  templateUrl: './kyc-review.html',
})
export class KycReview {
  readonly store = inject(BusinessSourcingStore);
  private readonly service = inject(BusinessSourcingService);
  private readonly documentModal = inject(DocumentModalService);

  readonly memberId = computed(() => this.store.selectedMemberId());
  readonly member = computed(() => this.store.kycStatus());
  readonly verified = computed(() => isKycVerified(this.member()));

  private readonly personalResource = rxResource({
    params: () => this.memberId() || undefined,
    stream: ({ params }) => this.service.getPersonalDetails(params).pipe(catchError(() => of(null))),
  });
  readonly personal = computed(() => (this.personalResource.hasValue() ? this.personalResource.value() : null));

  private readonly documentsResource = rxResource({
    params: () => this.memberId() || undefined,
    stream: ({ params }) =>
      this.service.getDocuments(params).pipe(
        map((resp) => (Array.isArray(resp) ? resp : (resp?.documents ?? []))),
        catchError(() => of([] as IMemberDocument[])),
      ),
  });
  readonly voterDocument = computed(() =>
    (this.documentsResource.hasValue() ? this.documentsResource.value() : []).find((d) =>
      /voter|epic/i.test(d.kycDocumentName ?? ''),
    ),
  );

  // ===========================
  // Aadhaar (eKYC of this session, else the member's saved data)
  // ===========================
  readonly aadhaar = computed(() => {
    const fetched = this.store.aadhaarDetails()[this.memberId()];
    const p = this.personal();
    return {
      fetched: !!fetched,
      name: fetched?.name ?? p?.fullName ?? this.member()?.fullName ?? null,
      dateOfBirth: fetched?.dateOfBirth ?? (p?.dateOfBirth ? String(p.dateOfBirth) : null),
      gender: fetched?.gender ?? p?.gender ?? null,
      careOf: fetched?.careOf ?? p?.spouseName ?? p?.guardianName ?? this.member()?.guardianName ?? null,
      address: fetched?.address ?? null,
      masked: maskAadhaar(fetched?.maskedAadhaar ?? this.member()?.aadhaar?.number),
      mobile: this.member()?.mobileNo ?? p?.mobileNo ?? null,
      photo: photoSrc(fetched?.photo),
    };
  });
  readonly aadhaarAge = computed(() => ageFrom(this.aadhaar().dateOfBirth));

  // ===========================
  // Voter ID (provider result of this session, else the saved EPIC number)
  // ===========================
  // Verified in an earlier session: the result is not in the store, so it is read back from the saved verification.
  private readonly savedVoterResource = rxResource({
    params: () => (this.memberId() && !this.store.voterResult()[this.memberId()] ? this.memberId() : undefined),
    stream: ({ params }) => this.service.getVoterVerification(params).pipe(catchError(() => of(null))),
  });

  readonly voter = computed(() => {
    const resp = this.store.voterResult()[this.memberId()] ?? (this.savedVoterResource.hasValue() ? this.savedVoterResource.value() : null);
    const r = resp?.verification?.result ?? null;
    const relationType = pickResult(r, 'relation_type', 'relationType', 'rln_type');
    const relationName = pickResult(r, 'relation_name', 'relationName', 'father_name', 'fatherName', 'rln_name', 'husband_name');
    const acNumber = pickResult(r, 'assembly_constituency_number', 'ac_no', 'acNumber');
    const acName = pickResult(r, 'assembly_constituency_name', 'assembly_constituency', 'ac_name');
    const age = pickResult(r, 'age');
    return {
      fromProvider: !!resp,
      verified: !!this.member()?.voterId?.verified || resp?.verification?.status === 'Valid',
      nameMatches: resp?.nameMatches ?? null,
      epic: resp?.verification?.inputIdentifier ?? this.member()?.voterId?.number ?? this.voterDocument()?.documentNo ?? null,
      name: resp?.verification?.resultName ?? pickResult(r, 'name', 'name_on_card', 'full_name'),
      relation: [relationType, relationName].filter(Boolean).join(' · ') || null,
      age: age ? Number(age) : null,
      gender: pickResult(r, 'gender'),
      address: pickResult(r, 'address', 'full_address', 'permanent_address'),
      constituency: [acNumber, acName].filter(Boolean).join(' – ') || null,
      partNo: pickResult(r, 'part_number', 'part_no', 'partNumber'),
      photo: photoSrc(pickResult(r, 'photo', 'image')),
      frontName: this.store.voterFiles()[this.memberId()]?.front ?? this.voterDocument()?.fontSideFileName ?? null,
      backName: this.store.voterFiles()[this.memberId()]?.back ?? this.voterDocument()?.backSideFileName ?? null,
      frontUrl: this.voterDocument()?.fontSideFileUrl || null,
      backUrl: this.voterDocument()?.backSideFileUrl || null,
    };
  });

  // ===========================
  // Cross-check, client side
  // ===========================
  readonly crossCheck = computed(() => {
    const a = this.aadhaar();
    const v = this.voter();
    return [
      { label: 'Name', score: similarity(a.name, v.name) },
      { label: 'Date of birth / Age', score: ageSimilarity(this.aadhaarAge(), v.age) },
      { label: 'Address', score: similarity(a.address, v.address) },
    ];
  });

  readonly headerPhoto = computed(() => this.aadhaar().photo ?? this.voter().photo);

  // ===========================
  // Contact + confirmation
  // ===========================
  readonly mobile = signal('');
  readonly email = signal('');
  readonly confirmed = signal(!!this.store.reviewConfirmed()[this.store.selectedMemberId()]);
  readonly mobileValid = computed(() => MOBILE_PATTERN.test(this.mobile()));
  readonly emailValid = computed(() => !this.email() || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(this.email()));
  readonly canContinue = computed(() => this.confirmed() && this.mobileValid() && this.emailValid());

  constructor() {
    effect(() => {
      const m = this.member()?.mobileNo;
      if (m && !untracked(this.mobile)) this.mobile.set(m.replace(/\D/g, '').slice(-10));
    });
  }

  protected maskMobile = maskMobile;

  protected scoreTone(score: number | null) {
    if (score === null) return 'bg-slate-300';
    if (score >= 90) return 'bg-green-600';
    if (score >= 70) return 'bg-orange-500';
    return 'bg-red-500';
  }

  protected scoreText(score: number | null) {
    if (score === null) return 'text-slate-400';
    if (score >= 90) return 'text-green-700 dark:text-green-400';
    if (score >= 70) return 'text-orange-600';
    return 'text-red-600';
  }

  protected onMobileInput(event: Event) {
    const el = event.target as HTMLInputElement;
    this.mobile.set(el.value.replace(/\D/g, '').slice(0, 10));
    el.value = this.mobile();
  }

  protected openFile(url: string | null, name: string | null) {
    if (!url) return;
    this.documentModal.open({
      url,
      documentName: name || 'Voter ID',
      extension: (name || url).split('.').pop()?.toLowerCase() || '',
      downloadAccess: true,
    });
  }

  protected continue() {
    if (!this.canContinue()) return;
    this.store.confirmReview(this.memberId());
    this.store.goToStep('loan');
  }
}
