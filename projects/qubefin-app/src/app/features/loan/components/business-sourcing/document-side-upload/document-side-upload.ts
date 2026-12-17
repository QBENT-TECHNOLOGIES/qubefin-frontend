import { Component, computed, DestroyRef, inject, input, model, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertService } from 'qubefin-core';

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
const MAX_BYTES = 5 * 1024 * 1024;

// One side (front / back) of a KYC document: capture with the camera or upload a file, preview and remove.
@Component({
  selector: 'qfin-document-side-upload',
  imports: [NgClass, LucideDynamicIcon],
  templateUrl: './document-side-upload.html',
})
export class DocumentSideUpload {
  private readonly alertService = inject(AlertService);

  readonly label = input.required<string>();
  readonly file = model<File | null>(null);
  readonly disabled = input<boolean>(false);
  // Large drop zone (desktop); the small tile otherwise.
  readonly large = input<boolean>(false);
  readonly dragging = signal(false);

  private readonly previewUrl = signal<string | null>(null);
  readonly preview = computed(() => (this.file() && this.isImage() ? this.previewUrl() : null));
  readonly isImage = computed(() => !!this.file()?.type.startsWith('image/'));

  constructor() {
    inject(DestroyRef).onDestroy(() => this.revoke());
  }

  protected onPick(event: Event) {
    const el = event.target as HTMLInputElement;
    const picked = el.files?.[0];
    el.value = '';
    if (picked) this.accept(picked);
  }

  protected onDragOver(event: DragEvent) {
    if (this.disabled()) return;
    event.preventDefault();
    this.dragging.set(true);
  }

  protected onDrop(event: DragEvent) {
    event.preventDefault();
    this.dragging.set(false);
    const dropped = event.dataTransfer?.files?.[0];
    if (dropped && !this.disabled()) this.accept(dropped);
  }

  private accept(picked: File) {
    if (!ALLOWED_TYPES.includes(picked.type)) {
      this.alertService.warning(null, 'Only JPG, PNG or PDF files can be attached.');
      return;
    }
    if (picked.size > MAX_BYTES) {
      this.alertService.warning(null, 'The file is larger than 5 MB.');
      return;
    }
    this.revoke();
    this.previewUrl.set(picked.type.startsWith('image/') ? URL.createObjectURL(picked) : null);
    this.file.set(picked);
  }

  protected remove() {
    this.revoke();
    this.file.set(null);
  }

  private revoke() {
    const url = this.previewUrl();
    if (url) URL.revokeObjectURL(url);
    this.previewUrl.set(null);
  }
}
