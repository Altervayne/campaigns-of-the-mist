/*
 * How much base64 one exported file may carry. The whole file is one string, for `JSON.stringify` on the way out
 * and for the reader on the way in, and the browsers cap a string's length: Chrome at 536 million characters, or
 * 268 million on a 32-bit phone, Firefox and Safari higher. The limit stays under the lowest of them, with a
 * quarter of it left for everything that is not base64.
 */

/** The most base64 characters in one file, images included: about 150 MB of stored bytes. */
export const EMBEDDED_BASE64_LIMIT = 200_000_000;

/** How many characters `byteSize` bytes take as base64. */
export const base64Length = (byteSize: number): number => Math.ceil(byteSize / 3) * 4;

/** The base64 characters already in an export's asset maps or a backup's asset rows. */
export function sumBase64(...embedded: ({ base64: string }[] | Record<string, { base64: string }> | undefined)[]): number {
   return embedded.flatMap((entries) => Object.values(entries ?? {})).reduce((total, { base64 }) => total + base64.length, 0);
}
