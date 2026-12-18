import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { LucideDynamicIcon } from '@lucide/angular';
import { IMobileOtpResponse } from '../../../models/business-sourcing';
import { BusinessSourcingService } from '../../../services/business-sourcing-service';
import { OtpInput } from '../otp-input/otp-input';

export interface IMobileOtpModalData {
  memberId: string;
  mobileNo: string;
  otp: IMobileOtpResponse;
}

// true when the mobile number was verified; undefined (close / Edit) goes back to the consent form.
export type MobileOtpModalResult = boolean | undefined;

const RESEND_AFTER_SECONDS = 30;

// Step 2 (OTP): the member reads the 6-digit code sent by SMS to the mobile number just entered.
@Component({
  selector: 'qfin-mobile-otp-modal',
  imports: [MatDialogModule, LucideDynamicIcon, OtpInput],
  templateUrl: './mobile-otp-modal.html',
})
export class MobileOtpModal {
  private readonly dialogRef = inject(MatDialogRef<MobileOtpModal, MobileOtpModalResult>);
  private readonly data = inject<IMobileOtpModalData>(MAT_DIALOG_DATA);
  private readonly service = inject(BusinessSourcingService);

  readonly maskedMobile = signal(this.data.otp.maskedMobile);
  readonly otp = signal('');
  readonly expiresIn = signal(0);
  readonly resendIn = signal(0);
  readonly sending = signal(false);
  readonly verifying = signal(false);
  readonly otpError = signal<string | null>(null);
  readonly countdown = computed(() => {
    const s = this.expiresIn();
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  });

  private timer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    this.startTimer(this.data.otp.expiresInSeconds);
    inject(DestroyRef).onDestroy(() => clearInterval(this.timer));
  }

  protected close() {
    this.dialogRef.close(undefined);
  }

  protected resendOtp() {
    if (this.resendIn() > 0 || this.sending()) return;
    this.sending.set(true);
    this.service.sendMobileOtp(this.data.memberId, this.data.mobileNo).subscribe({
      next: (resp) => {
        this.sending.set(false);
        this.maskedMobile.set(resp.maskedMobile);
        this.otp.set('');
        this.otpError.set(null);
        this.startTimer(resp.expiresInSeconds);
      },
      error: (err) => {
        this.sending.set(false);
        this.otpError.set(err?.error?.message ?? 'The OTP could not be sent. Please try again.');
      },
    });
  }

  protected verifyOtp() {
    if (this.otp().length !== 6 || this.verifying()) return;
    if (this.expiresIn() === 0) {
      this.otpError.set('The code has expired. Click Resend OTP.');
      return;
    }
    this.verifying.set(true);
    this.otpError.set(null);
    this.service.verifyMobileOtp(this.data.memberId, this.otp()).subscribe({
      next: () => {
        this.verifying.set(false);
        clearInterval(this.timer);
        this.dialogRef.close(true);
      },
      error: (err) => {
        this.verifying.set(false);
        this.otp.set('');
        this.otpError.set(err?.error?.message ?? 'The code is not correct. Please try again.');
      },
    });
  }

  private startTimer(expirySeconds: number) {
    clearInterval(this.timer);
    this.expiresIn.set(expirySeconds);
    this.resendIn.set(RESEND_AFTER_SECONDS);
    this.timer = setInterval(() => {
      this.expiresIn.update((s) => Math.max(0, s - 1));
      this.resendIn.update((s) => Math.max(0, s - 1));
      if (this.expiresIn() === 0) clearInterval(this.timer);
    }, 1000);
  }
}
