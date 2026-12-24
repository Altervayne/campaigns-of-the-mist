// -- Library Imports --
import { Blob as NodeBlob, File as NodeFile } from 'node:buffer';
import { vi } from 'vitest';

// -- Local Imports --
import { APP_VERSION } from '@/lib/config';

/* Test data for the files kept as is, and blobs that really hold bytes in jsdom. Only tests import it. */

/** Reads node blobs the way a browser's `FileReader` does. */
class ByteReader {
   result: string | null = null;
   onload: ((event: { target: ByteReader }) => void) | null = null;
   onerror: ((error: unknown) => void) | null = null;
   private finish(read: Promise<string>): void {
      read.then((result) => {
         this.result = result;
         this.onload?.({ target: this });
      }, (error) => this.onerror?.(error));
   }
   readAsText(blob: Blob): void {
      this.finish(blob.arrayBuffer().then((bytes) => new TextDecoder().decode(bytes)));
   }
   readAsDataURL(blob: Blob): void {
      this.finish(blob.arrayBuffer().then((bytes) => `data:;base64,${Buffer.from(bytes).toString('base64')}`));
   }
}

/** Puts them in place, and returns every file downloaded since, newest last. */
export function installRealBlobs(): { name: string; blob: Blob }[] {
   const downloads: { name: string; blob: Blob }[] = [];
   const urls: Blob[] = [];
   vi.stubGlobal('Blob', NodeBlob);
   vi.stubGlobal('File', NodeFile);
   vi.stubGlobal('FileReader', ByteReader);
   URL.createObjectURL = (blob) => `blob:${urls.push(blob as Blob) - 1}`;
   URL.revokeObjectURL = () => {};
   HTMLAnchorElement.prototype.click = function () { downloads.push({ name: this.download, blob: urls[Number(this.href.slice(5))] }); };
   return downloads;
}

export const bytesOf = async (blob: Blob): Promise<Uint8Array> => new Uint8Array(await blob.arrayBuffer());

/** An export written the way the app writes one. */
export const envelope = (fields: object, name = 'scratch.cotm'): File =>
   new File([JSON.stringify({ fileType: 'WORLD', game: 'NEUTRAL', version: APP_VERSION, content: { id: 'x' }, ...fields }, null, 2)], name);

/** A file of an unknown type with bytes that do not survive being read as text and written again. */
export const oddFile = (name = 'W\u00f6rld \u4e16.cotm', filler = 'odd'): File => {
   const head = '\r\n{\r\n\t"fileType" : "WORLD",\r\n "version":"9.0.0", "content": { "text": "';
   return new File([new Uint8Array([0xef, 0xbb, 0xbf]), head, filler, new Uint8Array([0xff, 0xfe, 0x80, 0x00]), '", "n": 1.0 } }\r\n\r\n'], name);
};
