/** Thrown when a map write transaction fails, preserving the original cause. Twin of `PdfRepositoryError`. */
export class MapRepositoryError extends Error {
   constructor(message: string, options?: { cause?: unknown }) {
      super(message, options);
      this.name = 'MapRepositoryError';
   }
}
