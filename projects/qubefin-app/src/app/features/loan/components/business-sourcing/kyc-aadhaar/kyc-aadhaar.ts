import { DatePipe, NgClass } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { LucideDynamicIcon } from '@lucide/angular';
import { MOBILE_PATTERN, IAadhaarDetails, IAadhaarOtpResponse } from '../../../models/business-sourcing';
import { AadhaarOtpModal, AadhaarOtpModalResult, IAadhaarOtpModalData } from '../aadhaar-otp-modal/aadhaar-otp-modal';
import { BusinessSourcingService } from '../../../services/business-sourcing-service';
import { BusinessSourcingStore } from '../../../stores/business-sourcing-store';
import { ageFrom, maskAadhaar, photoSrc } from '../../../utils/business-sourcing-utils';
import { AadhaarNumberInput } from '../aadhaar-number-input/aadhaar-number-input';
import { SourcingStepper } from '../sourcing-stepper/sourcing-stepper';

// Step 1 of the KYC workspace, Aadhaar eKYC: Consent (consent, Aadhaar number, mobile → Send OTP),
// OTP (verify the code sent to the Aadhaar-linked mobile), eKYC (the details fetched from UIDAI).
@Component({
  selector: 'qfin-kyc-aadhaar',
  imports: [NgClass, DatePipe, LucideDynamicIcon, SourcingStepper, AadhaarNumberInput],
  templateUrl: './kyc-aadhaar.html',
})
export class KycAadhaar {
  readonly store = inject(BusinessSourcingStore);
  private readonly service = inject(BusinessSourcingService);

  readonly memberId = computed(() => this.store.selectedMemberId());
  readonly member = computed(() => this.store.kycStatus());

  readonly steps = ['Consent', 'OTP', 'eKYC'];
  readonly step = this.store.aadhaarSubStep;
  readonly fetchFields = [
    { icon: 'user', label: 'Name' },
    { icon: 'calendar', label: 'Date of Birth' },
    { icon: 'venus-and-mars', label: 'Gender' },
    { icon: 'map-pin', label: 'Address' },
    { icon: 'image', label: 'Photo' },
  ];

  // Consent
  readonly consent = signal(false);
  readonly consentOn = signal<Date | null>(null);
  readonly aadhaarNumber = signal('');
  readonly mobileNo = signal('');
  readonly verifyVia = signal<'otp' | 'face'>('otp');
  readonly sending = signal(false);

  readonly mobileValid = computed(() => MOBILE_PATTERN.test(this.mobileNo()));
  readonly aadhaarValid = computed(() => /^[2-9]\d{11}$/.test(this.aadhaarNumber()));
  readonly canSendOtp = computed(() => this.consent() && this.mobileValid() && this.aadhaarValid() && !this.sending());

  readonly isMock = signal(false);

  // eKYC result
  readonly details = signal<IAadhaarDetails | null>(null);
  readonly age = computed(() => ageFrom(this.details()?.dateOfBirth));
  readonly photo = computed(() => photoSrc(this.details()?.photo));
  readonly alreadyVerified = computed(() => !!this.member()?.aadhaar?.verified && !this.details());

  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.step.set(0);
    // Prefill the mobile number; an already verified member opens on the eKYC result.
    effect(() => {
      const m = this.member();
      if (!m || m.memberId !== this.memberId()) return;
      untracked(() => {
        if (!this.mobileNo() && m.mobileNo) this.mobileNo.set(m.mobileNo.replace(/\D/g, '').slice(-10));
        const cached = this.store.aadhaarDetails()[m.memberId];
        if (cached) {
          this.details.set(cached);
          this.isMock.set(!!this.store.aadhaarIsMock()[m.memberId]);
        }
        if (m.aadhaar?.verified && this.step() === 0) this.step.set(2);
      });
    });
  }

  protected maskAadhaar = maskAadhaar;

  protected onConsentChange(checked: boolean) {
    this.consent.set(checked);
    this.consentOn.set(checked ? new Date() : null);
  }

  protected onMobileInput(event: Event) {
    const el = event.target as HTMLInputElement;
    this.mobileNo.set(el.value.replace(/\D/g, '').slice(0, 10));
    el.value = this.mobileNo();
  }

  protected sendOtp() {
    if (!this.canSendOtp()) return;
    this.sending.set(true);
    this.service
      .sendAadhaarOtp(this.memberId(), { aadhaarNumber: this.aadhaarNumber(), mobileNo: this.mobileNo(), consent: true })
      .subscribe({
        next: (resp) => {
          this.sending.set(false);
          this.isMock.set(resp.isMock);
          this.openOtpModal(resp);
        },
        error: () => this.sending.set(false),
      });
  }

  // Step 2 (OTP) in a modal. Verified → eKYC result; closed / Edit → back to the form.
  private openOtpModal(otp: IAadhaarOtpResponse) {
    const memberId = this.memberId();
    this.step.set(1);
    this.dialog
      .open<AadhaarOtpModal, IAadhaarOtpModalData, AadhaarOtpModalResult>(AadhaarOtpModal, {
        data: { memberId, aadhaarNumber: this.aadhaarNumber(), mobileNo: this.mobileNo(), otp },
        maxWidth: '95vw',
        panelClass: 'glass-modal',
        disableClose: true,
        autoFocus: false,
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((resp) => {
        if (!resp?.verified) {
          this.step.set(0);
          return;
        }
        this.isMock.set(resp.isMock);
        if (resp.details) {
          this.details.set(resp.details);
          this.store.saveAadhaarDetails(memberId, resp.details, resp.isMock);
        }
        this.store.refreshKycStatus();
        this.step.set(2);
      });
  }

  protected continue() {
    this.store.goToStep('documents');
  }
}
