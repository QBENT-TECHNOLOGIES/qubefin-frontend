import { NgClass } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService } from 'qubefin-core';
import { catchError, of } from 'rxjs';
import { SourcingStepper } from '../sourcing-stepper/sourcing-stepper';
import {
  BankAccountType,
  BankVerifyMethod,
  IBankAccountVerifyResponse,
  IFSC_PATTERN,
  IMemberBankAccount,
  IUpiLinkResponse,
  IVerificationResponse,
  LOAN_LEAD_STEPS,
} from '../../../models/business-sourcing';
import { BusinessSourcingService } from '../../../services/business-sourcing-service';
import { BusinessSourcingStore } from '../../../stores/business-sourcing-store';
import { maskAccount } from '../../../utils/business-sourcing-utils';

// Step 4 of the KYC workspace (loan lead step 4 of 7): the disbursal bank account, verified one of two ways:
//  - Instant (penny drop): the account number and IFSC are typed, ₹1 is credited and the name at the bank is matched.
//  - UPI link (reverse penny drop): the member pays ₹1 from their bank app (QR / link, 10 minutes) and the account
//    the money came from is saved. The status is polled every few seconds until it is paid, failed or expired.
@Component({
  selector: 'qfin-kyc-bank',
  imports: [NgClass, LucideDynamicIcon, SourcingStepper],
  templateUrl: './kyc-bank.html',
})
export class KycBank {
  readonly store = inject(BusinessSourcingStore);
  private readonly service = inject(BusinessSourcingService);
  private readonly alertService = inject(AlertService);
  private readonly destroyRef = inject(DestroyRef);

  readonly memberId = computed(() => this.store.selectedMemberId());
  readonly member = computed(() => this.store.kycStatus());

  readonly steps = LOAN_LEAD_STEPS;
  readonly bankStep = LOAN_LEAD_STEPS.indexOf('Bank');

  // The saved account (GET bank-account), replaced by the account of a successful verify.
  private readonly accountResource = rxResource({
    params: () => this.memberId() || undefined,
    stream: ({ params }) => this.service.getBankAccount(params).pipe(catchError(() => of(null))),
  });
  readonly verifiedAccount = signal<IMemberBankAccount | null>(null);
  readonly account = computed(() => this.verifiedAccount() ?? (this.accountResource.hasValue() ? this.accountResource.value() : null));
  readonly loadingAccount = computed(() => this.accountResource.isLoading());

  readonly methods: { value: BankVerifyMethod; label: string; hint: string; icon: string }[] = [
    { value: 'Instant', label: 'Penny drop', hint: 'Enter account & IFSC', icon: 'badge-indian-rupee' },
    { value: 'UpiLink', label: 'UPI link', hint: 'Member pays ₹1 by UPI', icon: 'qr-code' },
  ];
  readonly method = signal<BankVerifyMethod>('Instant');

  // Entry form
  readonly holderName = signal('');
  readonly accountNumber = signal('');
  readonly confirmAccountNumber = signal('');
  readonly ifsc = signal('');
  readonly accountType = signal<BankAccountType>('Savings');
  readonly showAccountNumber = signal(false);
  readonly submitted = signal(false);
  readonly verifying = signal(false);

  readonly accountValid = computed(() => /^\d{9,18}$/.test(this.accountNumber()));
  readonly confirmMatches = computed(() => !!this.confirmAccountNumber() && this.confirmAccountNumber() === this.accountNumber());
  readonly ifscValid = computed(() => IFSC_PATTERN.test(this.ifsc()));
  readonly holderValid = computed(() => this.holderName().trim().length >= 2);
  readonly canVerify = computed(
    () => this.holderValid() && this.accountValid() && this.confirmMatches() && this.ifscValid() && !this.verifying(),
  );

  // Result
  readonly failure = signal<IVerificationResponse | null>(null);
  readonly failureMessage = signal<string | null>(null);
  readonly nameMatchScore = signal<number | null>(null);
  readonly nameMatches = signal<boolean | null>(null);

  // UPI link (reverse penny drop)
  readonly upi = signal<IUpiLinkResponse | null>(null);
  readonly creatingLink = signal(false);
  readonly checking = signal(false);
  readonly secondsLeft = signal(0);
  readonly copied = signal(false);
  private timer: ReturnType<typeof setInterval> | null = null;
  readonly waitingForPayment = computed(() => !!this.upi() && this.upi()!.verification?.status === 'Pending');
  readonly qrSrc = computed(() => {
    const qr = this.upi()?.qrCode;
    return qr ? (qr.startsWith('data:') ? qr : `data:image/png;base64,${qr}`) : null;
  });
  readonly countdown = computed(() => {
    const s = Math.max(0, this.secondsLeft());
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });
  readonly upiApps = computed(() => {
    const u = this.upi();
    if (!u) return [];
    return [
      { label: 'GPay', href: u.gpay },
      { label: 'PhonePe', href: u.phonePe },
      { label: 'Paytm', href: u.paytm },
      { label: 'BHIM', href: u.bhim },
    ].filter((a): a is { label: string; href: string } => !!a.href);
  });
  readonly busy = computed(() => this.verifying() || this.creatingLink());

  readonly matchScore = computed(() => this.nameMatchScore() ?? this.account()?.nameMatchScore ?? null);

  constructor() {
    this.destroyRef.onDestroy(() => this.stopTimer());
    effect(() => {
      const name = this.member()?.fullName;
      if (name && !untracked(this.holderName)) this.holderName.set(name);
    });
  }

  protected maskAccount = maskAccount;

  protected digitsInput(event: Event, target: 'account' | 'confirm') {
    const el = event.target as HTMLInputElement;
    const value = el.value.replace(/\D/g, '').slice(0, 18);
    (target === 'account' ? this.accountNumber : this.confirmAccountNumber).set(value);
    el.value = value;
  }

  protected onIfscInput(event: Event) {
    const el = event.target as HTMLInputElement;
    this.ifsc.set(el.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11));
    el.value = this.ifsc();
  }

  protected verify() {
    this.submitted.set(true);
    if (!this.canVerify()) return;
    this.verifying.set(true);
    this.failure.set(null);
    this.failureMessage.set(null);
    this.service
      .verifyBankAccount(this.memberId(), {
        accountNumber: this.accountNumber(),
        ifsc: this.ifsc(),
        accountHolderName: this.holderName().trim(),
        accountType: this.accountType(),
        phone: this.member()?.mobileNo ?? null,
      })
      .subscribe({
        next: (resp) => {
          this.verifying.set(false);
          this.applyResult(resp, 'Instant');
        },
        error: (err) => {
          this.verifying.set(false);
          this.failureMessage.set(errorText(err, 'Penny drop failed. Please retry.'));
        },
      });
  }

  protected setMethod(method: BankVerifyMethod) {
    if (this.busy() || this.method() === method) return;
    this.cancelUpiLink();
    this.method.set(method);
    this.failure.set(null);
    this.failureMessage.set(null);
    this.submitted.set(false);
  }

  protected retry() {
    if (this.method() === 'UpiLink') this.generateUpiLink();
    else this.verify();
  }

  // ---------- UPI link (reverse penny drop) ----------
  protected generateUpiLink() {
    this.submitted.set(true);
    if (!this.holderValid() || this.creatingLink()) return;
    this.cancelUpiLink();
    this.creatingLink.set(true);
    this.failure.set(null);
    this.failureMessage.set(null);
    this.service.createUpiLink(this.memberId(), this.holderName().trim()).subscribe({
      next: (resp) => {
        this.creatingLink.set(false);
        if (resp.verification?.status !== 'Pending' || !(resp.upiLink || resp.qrCode)) {
          this.failure.set(resp.verification);
          this.failureMessage.set(resp.verification?.errorMessage || 'The UPI link could not be created. Please retry.');
          return;
        }
        this.upi.set(resp);
        this.startTimer(resp.expiresInSeconds > 0 ? resp.expiresInSeconds : 600);
      },
      error: (err) => {
        this.creatingLink.set(false);
        this.failureMessage.set(errorText(err, 'The UPI link could not be created. Please retry.'));
      },
    });
  }

  // Reads the payment status (polled every 5 seconds, or on "Check now").
  protected checkUpiStatus(final = false) {
    const link = this.upi();
    if (!link || this.checking()) return;
    this.checking.set(true);
    this.service.getUpiLinkStatus(this.memberId(), link.verification.id).subscribe({
      next: (resp) => {
        this.checking.set(false);
        if (this.upi() !== link) return; // a newer link replaced this one
        if (resp.verification?.status === 'Pending') {
          if (final) this.expireUpiLink();
          return;
        }
        this.stopTimer();
        this.upi.set(null);
        this.applyResult(resp, 'UpiLink');
      },
      error: (err) => {
        this.checking.set(false);
        if (final) this.expireUpiLink();
        else if (err?.status && err.status < 500) {
          this.stopTimer();
          this.upi.set(null);
          this.failureMessage.set(errorText(err, 'The payment status could not be read.'));
        }
      },
    });
  }

  protected cancelUpiLink() {
    this.stopTimer();
    this.upi.set(null);
    this.copied.set(false);
  }

  protected async copyLink() {
    const link = this.upi()?.upiLink;
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      this.alertService.toast('warning', 'Could not copy the link.');
    }
  }

  private startTimer(seconds: number) {
    this.stopTimer();
    this.secondsLeft.set(seconds);
    let tick = 0;
    this.timer = setInterval(() => {
      tick++;
      const left = this.secondsLeft() - 1;
      this.secondsLeft.set(left);
      if (left <= 0) {
        this.stopTimer();
        this.checkUpiStatus(true); // one last read: the payment may have landed just before expiry
      } else if (tick % 5 === 0) {
        this.checkUpiStatus();
      }
    }, 1000);
  }

  private stopTimer() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private expireUpiLink() {
    this.upi.set(null);
    this.failureMessage.set('The UPI link expired before the member paid. Generate a new link.');
  }

  // Shared by both methods: a Valid answer with a saved account shows the bank card.
  private applyResult(resp: IBankAccountVerifyResponse, method: BankVerifyMethod) {
    const status = resp.verification?.status;
    if (status !== 'Valid' || !resp.bankAccount) {
      this.failure.set(resp.verification);
      this.failureMessage.set(
        resp.verification?.errorMessage ||
          (method === 'UpiLink'
            ? 'The payment was not completed. Generate a new link.'
            : status === 'Invalid'
              ? 'The bank could not credit this account. Check the account number and IFSC.'
              : status === 'Pending'
                ? 'The bank has not confirmed yet. Please retry in a moment.'
                : 'Penny drop failed. Please retry.'),
      );
      return;
    }
    this.nameMatchScore.set(resp.nameMatchScore);
    this.nameMatches.set(resp.nameMatches);
    this.verifiedAccount.set(resp.bankAccount);
    this.store.refreshKycStatus();
    if (!resp.nameMatches) {
      this.alertService.toast('warning', 'Account verified, but the name at the bank does not match.');
    } else {
      this.alertService.toast('success', 'Bank account verified');
    }
  }

  protected previous() {
    this.store.goToStep('profile');
  }

  // Income, Visit and Submit are not built yet: back to the group's members.
  protected next() {
    if (!this.account()?.isVerified) return;
    this.alertService.toast('info', 'Bank details saved. The Income step is coming soon.');
    this.store.closeMember();
  }
}

// The server's reason: 400 errors[0], else message / title.
function errorText(err: any, fallback: string): string {
  return err?.error?.errors?.[0] ?? err?.error?.message ?? err?.error?.title ?? fallback;
}
