import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { LucideDynamicIcon } from '@lucide/angular';
import { IAadhaarOtpResponse, IAadhaarVerifyResponse } from '../../../models/business-sourcing';
import { BusinessSourcingService } from '../../../services/business-sourcing-service';
import { OtpInput } from '../otp-input/otp-input';

export interface IAadhaarOtpModalData {
  memberId: string;
  aadhaarNumber: string;
  mobileNo: string;
  otp: IAadhaarOtpResponse;
}

// Closed with the verify answer when the OTP is correct, or with undefined (close / Edit) to go back to the form.
export type AadhaarOtpModalResult = IAadhaarVerifyResponse | undefined;

// Aadhaar eKYC, step 2: the member reads the 6-digit code sent to the Aadhaar-linked mobile.
@Component({
  selector: 'qfin-aadhaar-otp-modal',
  imports: [MatDialogModule, LucideDynamicIcon, OtpInput],
  templateUrl: './aadhaar-otp-modal.html',
})
export class AadhaarOtpModal {
  private readonly dialogRef = inject(MatDialogRef<AadhaarOtpModal, AadhaarOtpModalResult>);
  private readonly data = inject<IAadhaarOtpModalData>(MAT_DIALOG_DATA);
  private readonly service = inject(BusinessSourcingService);

  readonly referenceId = signal(this.data.otp.referenceId);
  readonly maskedMobile = signal(this.data.otp.maskedMobile);
  readonly isMock = signal(this.data.otp.isMock);
  readonly otp = signal('');
  readonly secondsLeft = signal(0);
  readonly sending = signal(false);
  readonly verifying = signal(false);
  readonly otpError = signal<string | null>(null);
  readonly countdown = computed(() => {
    const s = this.secondsLeft();
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  });

  private timer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    this.startTimer(this.data.otp.expiresInSeconds || 60);
    inject(DestroyRef).onDestroy(() => clearInterval(this.timer));
  }

  protected close() {
    this.dialogRef.close(undefined);
  }

  protected resendOtp() {
    if (this.secondsLeft() > 0 || this.sending()) return;
    this.sending.set(true);
    this.service
      .sendAadhaarOtp(this.data.memberId, { aadhaarNumber: this.data.aadhaarNumber, mobileNo: this.data.mobileNo, consent: true })
      .subscribe({
        next: (resp) => {
          this.sending.set(false);
          this.referenceId.set(resp.referenceId);
          this.maskedMobile.set(resp.maskedMobile);
          this.isMock.set(resp.isMock);
          this.otp.set('');
          this.otpError.set(null);
          this.startTimer(resp.expiresInSeconds || 60);
        },
        error: () => this.sending.set(false),
      });
  }

  protected verifyOtp() {
    if (this.otp().length !== 6 || this.verifying()) return;
    if (this.secondsLeft() === 0) {
      this.otpError.set('The code has expired. Click Resend OTP.');
      return;
    }
    this.verifying.set(true);
    this.otpError.set(null);
    this.service
      .verifyAadhaar(this.data.memberId, { referenceId: this.referenceId(), aadhaarNumber: this.data.aadhaarNumber, otp: this.otp() })
      .subscribe({
        next: (resp) => {
          this.verifying.set(false);
          if (!resp.verified) {
            this.otpError.set(resp.message || 'The code is not correct. Please try again.');
            this.otp.set('');
            return;
          }
          clearInterval(this.timer);
          this.dialogRef.close(resp);
        },
        error: (err) => {
          this.verifying.set(false);
          this.otpError.set(err?.error?.message ?? 'Verification failed. Please try again.');
        },
      });
  }

  private startTimer(seconds: number) {
    clearInterval(this.timer);
    this.secondsLeft.set(seconds);
    this.timer = setInterval(() => {
      const next = this.secondsLeft() - 1;
      this.secondsLeft.set(Math.max(0, next));
      if (next <= 0) clearInterval(this.timer);
    }, 1000);
  }
}
