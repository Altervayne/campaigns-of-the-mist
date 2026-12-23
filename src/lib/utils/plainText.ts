/** A stored text field as a string: `value` itself, or an empty string when the record holds no text there. */
export function plainText(value: unknown): string {
   return typeof value === 'string' ? value : '';
}
