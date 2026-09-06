/** Thrown when a map write transaction fails, preserving the original cause. Twin of `PdfRepositoryError`. */
export class MapRepositoryError extends Error {
   constructor(message: string, options?: { cause?: unknown }) {
      super(message, options);
      this.name = 'MapRepositoryError';
   }
}

/** Thrown when linking a map into a region would loop the descent graph back onto the host tree. */
export class MapLinkCycleError extends Error {
   constructor(message: string) {
      super(message);
      this.name = 'MapLinkCycleError';
   }
}

/**
 * Thrown when linking over a region that owns a NON-EMPTY child would reap real content without the caller
 * confirming the destructive reap (pass `confirmReap: true` once the user has agreed).
 */
export class MapLinkReapNotConfirmedError extends Error {
   constructor(message: string) {
      super(message);
      this.name = 'MapLinkReapNotConfirmedError';
   }
}
