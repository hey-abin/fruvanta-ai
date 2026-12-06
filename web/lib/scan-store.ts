"use client";

import { api, type Scan } from "./api";

/** Holds the photo between /scan and /scan/checking, and makes sure it is uploaded only once. */
type ScanState = {
  photo: Blob | null;
  previewUrl: string | null;
  error: string | null;
  pending: Promise<Scan> | null;
};

const state: ScanState = { photo: null, previewUrl: null, error: null, pending: null };

export const scanStore = {
  set(photo: Blob) {
    if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
    state.photo = photo;
    state.previewUrl = URL.createObjectURL(photo);
    state.error = null;
    state.pending = null;
  },
  get: () => state,
  upload(): Promise<Scan> {
    if (!state.photo) return Promise.reject(new Error("No photo"));
    state.pending ??= api.scans.create(state.photo).then((r) => r.scan);
    return state.pending;
  },
  fail(message: string) {
    state.error = message;
    state.pending = null;
  },
  clearError() {
    state.error = null;
  },
  cancel() {
    state.pending = null;
    state.photo = null;
  },
};
