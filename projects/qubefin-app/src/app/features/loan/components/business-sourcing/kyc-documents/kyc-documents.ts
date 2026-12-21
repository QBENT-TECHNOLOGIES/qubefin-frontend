import { DatePipe, NgClass } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService } from 'qubefin-core';
import { firstValueFrom } from 'rxjs';
import { IMemberDocument, KycDocument } from '../../../../Members/models/member-detail';
import { ADDITIONAL_KYC_DOCUMENTS, AdditionalKycDocumentKey, IVerificationResponse } from '../../../models/business-sourcing';
import { BusinessSourcingService } from '../../../services/business-sourcing-service';
import { BusinessSourcingStore } from '../../../stores/business-sourcing-store';
import { DocumentSideUpload } from '../document-side-upload/document-side-upload';

// Step 2 of the KYC workspace: the additional photo ID. A Voter ID is verified with the provider (EPIC lookup);
// the other documents are saved with the member's KYC documents (same API as the Member page KYC tab).
@Component({
  selector: 'qfin-kyc-documents',
  providers: [DatePipe],
  imports: [NgClass, LucideDynamicIcon, DocumentSideUpload],
  templateUrl: './kyc-documents.html',
})
export class KycDocuments {
  readonly store = inject(BusinessSourcingStore);
  private readonly service = inject(BusinessSourcingService);
  private readonly alertService = inject(AlertService);
  private readonly datePipe = inject(DatePipe);

  readonly memberId = computed(() => this.store.selectedMemberId());
  readonly member = computed(() => this.store.kycStatus());

  readonly documentTypes = ADDITIONAL_KYC_DOCUMENTS;
  readonly docKey = signal<AdditionalKycDocumentKey>('voter');
  readonly nameOnCard = signal('');
  readonly cardNumber = signal('');
  readonly front = signal<File | null>(null);
  readonly back = signal<File | null>(null);
  readonly submitted = signal(false);
  readonly saving = signal(false);

  // The last failed Voter ID check (Invalid / Failed) or save error, shown with Retry.
  readonly failure = signal<IVerificationResponse | null>(null);
  readonly failureMessage = signal<string | null>(null);

  private readonly kycTypesResource = rxResource({ stream: () => this.service.getKycDocumentTypes() });
  readonly kycTypes = computed<KycDocument[]>(() => (this.kycTypesResource.hasValue() ? (this.kycTypesResource.value() ?? []) : []));

  readonly selected = computed(() => this.documentTypes.find((d) => d.key === this.docKey())!);
  readonly isVoter = computed(() => this.docKey() === 'voter');
  readonly numberValid = computed(() => this.selected().pattern.test(this.cardNumber()));
  readonly nameValid = computed(() => this.nameOnCard().trim().length >= 2);
  readonly canContinue = computed(() => this.nameValid() && this.numberValid() && !!this.front() && !this.saving());

  constructor() {
    // Name on card defaults to the member's name.
    effect(() => {
      const name = this.member()?.fullName;
      if (name && !untracked(this.nameOnCard)) this.nameOnCard.set(name);
    });
  }

  protected selectType(key: AdditionalKycDocumentKey) {
    if (this.docKey() === key) return;
    this.docKey.set(key);
    this.cardNumber.set('');
    this.failure.set(null);
    this.failureMessage.set(null);
    this.submitted.set(false);
  }

  protected onNumberInput(event: Event) {
    const el = event.target as HTMLInputElement;
    this.cardNumber.set(el.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
    el.value = this.cardNumber();
  }

  protected goBack() {
    this.store.goToStep('aadhaar');
  }

  protected async continue() {
    this.submitted.set(true);
    if (!this.canContinue()) return;
    this.saving.set(true);
    this.failure.set(null);
    this.failureMessage.set(null);
    try {
      if (this.isVoter()) {
        await this.verifyVoter();
      } else {
        await this.saveDocument();
        this.alertService.success('Success', `${this.selected().label} saved`);
        this.store.refreshKycStatus();
        this.store.goToStep('profile');
      }
    } catch (err: any) {
      this.failureMessage.set(err?.error?.message ?? err?.message ?? 'Unable to save the document. Please try again.');
    } finally {
      this.saving.set(false);
    }
  }

  private async verifyVoter() {
    const resp = await firstValueFrom(this.service.verifyVoterId(this.memberId(), this.cardNumber()));
    const status = resp.verification?.status;
    if (status !== 'Valid') {
      this.failure.set(resp.verification);
      this.failureMessage.set(
        resp.verification?.errorMessage ||
          (status === 'Invalid' ? 'No voter record was found for this EPIC number.' : 'The Voter ID service did not answer. Please retry.'),
      );
      return;
    }
    // The card images go with the member's documents (the verify call only takes the EPIC number).
    await this.saveDocument().catch(() =>
      this.alertService.warning('Warning', 'Voter ID verified, but the card images could not be uploaded.'),
    );
    this.store.saveVoterResult(this.memberId(), resp, this.front()?.name ?? null, this.back()?.name ?? null);
    this.store.refreshKycStatus();
    if (resp.nameMatches) this.alertService.success('Success', 'Voter ID verified');
    else this.alertService.warning('Warning', 'Voter ID verified, but the name does not match the member.');
    this.store.goToStep('profile');
  }

  // PUT members/documents/{id} replaces the member's document list, so the existing documents are sent back
  // with this one added (or replaced, when the member already has a document of this type).
  private async saveDocument() {
    const type = this.kycTypes().find((t) => this.selected().match.some((m) => t.name.toLowerCase().includes(m)));
    if (!type) throw new Error(`"${this.selected().label}" is not set up in KYC documents.`);

    const resp = await firstValueFrom(this.service.getDocuments(this.memberId()));
    const existing: IMemberDocument[] = Array.isArray(resp) ? resp : (resp?.documents ?? []);
    const current = existing.find((d) => d.kycDocumentId === type.id);
    const others = existing.filter((d) => d !== current);

    const formData = new FormData();
    others.forEach((doc, i) => this.appendDocument(formData, i, doc));
    const index = others.length;
    // After a Cashfree Voter ID check the server has already saved this document as verified, with its
    // "Verified by Cashfree (ref ...)" remark and the voter photo as the front side: keep those unless replaced here.
    const nameRemark = `Name on card: ${this.nameOnCard().trim()}`;
    const remarks = current?.isVerify && current.remarks ? `${current.remarks} · ${nameRemark}` : nameRemark;
    this.appendDocument(formData, index, {
      ...(current ?? {}),
      kycDocumentId: type.id,
      documentNo: this.cardNumber(),
      remarks: remarks.slice(0, 200), // Tbl_MemberDocument.Remarks is nvarchar(200)
      isVerify: current?.isVerify ?? false,
      fontSideFileName: this.front()?.name ?? current?.fontSideFileName ?? '',
      fontSideFileSequence: this.front() ? '' : (current?.fontSideFileSequence ?? ''),
      backSideFileName: this.back()?.name ?? current?.backSideFileName ?? '',
      backSideFileSequence: this.back() ? '' : (current?.backSideFileSequence ?? ''),
    } as Partial<IMemberDocument>);
    if (this.front()) formData.append(`documents[${index}].fontSideFile`, this.front()!);
    if (this.back()) formData.append(`documents[${index}].backSideFile`, this.back()!);

    await firstValueFrom(this.service.updateDocuments(this.memberId(), formData));
  }

  // Same field names as the KYC tab of the Member page (kyc-component.ts).
  private appendDocument(formData: FormData, i: number, doc: Partial<IMemberDocument>) {
    if (doc.id) formData.append(`documents[${i}].id`, doc.id);
    formData.append(`documents[${i}].kycDocumentId`, doc.kycDocumentId || '');
    formData.append(`documents[${i}].documentNo`, doc.documentNo?.trim() || '');
    formData.append(`documents[${i}].isVerify`, String(!!doc.isVerify));
    if (doc.remarks?.trim()) formData.append(`documents[${i}].remarks`, doc.remarks.trim());
    if (doc.issueDate) formData.append(`documents[${i}].issueDate`, this.datePipe.transform(doc.issueDate, 'yyyy-MM-dd') || '');
    if (doc.expiryDate) formData.append(`documents[${i}].expiryDate`, this.datePipe.transform(doc.expiryDate, 'yyyy-MM-dd') || '');
    if (doc.fontSideFileName) formData.append(`documents[${i}].fontSideFileName`, doc.fontSideFileName);
    if (doc.fontSideFileSequence) formData.append(`documents[${i}].fontSideFileSequence`, doc.fontSideFileSequence);
    if (doc.backSideFileName) formData.append(`documents[${i}].backSideFileName`, doc.backSideFileName);
    if (doc.backSideFileSequence) formData.append(`documents[${i}].backSideFileSequence`, doc.backSideFileSequence);
  }
}
