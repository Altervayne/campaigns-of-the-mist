/*
 * The type and version of an export, read from the start of the file. Exports write them before the content, so
 * a file this version cannot open is recognized without parsing all of it.
 */

// -- Local Imports --
import { readFileAsText } from '@/lib/utils/export-import';

/** How much of the file is read. The fields before the content take a few hundred bytes. */
const HEAD_BYTES = 4096;
const TAIL_BYTES = 64;

export interface EnvelopeHead {
   fileType: string;
   version: string;
}

/** One `"key": value` with a plain value, and the comma after it. */
const PLAIN_MEMBER = /\s*("(?:[^"\\]|\\.)*")\s*:\s*("(?:[^"\\]|\\.)*"|-?[\d.eE+-]+|true|false|null)\s*,/y;
const CONTENT_START = /\s*"content"\s*:\s*\{/y;

/** Reads the head out of the text a file starts with, or null when the text does not settle it. */
export function parseEnvelopeHead(text: string): EnvelopeHead | null {
   const open = /^\s*\{/.exec(text);
   if (!open) return null;

   const fields = new Map<unknown, unknown>();
   let position = open[0].length;
   try {
      for (;;) {
         CONTENT_START.lastIndex = position;
         if (CONTENT_START.test(text)) break;
         PLAIN_MEMBER.lastIndex = position;
         const member = PLAIN_MEMBER.exec(text);
         if (!member) return null;
         fields.set(JSON.parse(member[1]), JSON.parse(member[2]));
         position = PLAIN_MEMBER.lastIndex;
      }
   } catch {
      return null;
   }
   const fileType = fields.get('fileType');
   const version = fields.get('version');
   return typeof fileType === 'string' && fileType && typeof version === 'string' ? { fileType, version } : null;
}

/** The head of `file`, or null when only a full parse can tell. A file that breaks off is left to the parse, which refuses it. */
export async function readEnvelopeHead(file: Blob): Promise<EnvelopeHead | null> {
   const head = parseEnvelopeHead(await readFileAsText(file.slice(0, HEAD_BYTES)));
   if (!head) return null;
   const tail = await readFileAsText(file.slice(-TAIL_BYTES));
   return tail.trimEnd().endsWith('}') ? head : null;
}
