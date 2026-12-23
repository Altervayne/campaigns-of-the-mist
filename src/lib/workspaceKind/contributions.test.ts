// -- Library Imports --
import { expect, it } from 'vitest';
import en from '../../../messages/en.json';

// -- Local Imports --
import { listWorkspaceKinds } from './registry';

/* The rules a kind's command list keeps, whichever kind it is. */

const resolve = (key: string): unknown =>
   key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], en);

it.each(listWorkspaceKinds().map((kind) => [kind.type, kind.contributions] as const))('lists the %s commands as plain, translated data', (_type, contributions) => {
   expect(JSON.parse(JSON.stringify(contributions))).toEqual(contributions);
   for (const { label, whenOff } of contributions) {
      expect(resolve(label), label).toEqual(expect.any(String));
      if (whenOff) expect(resolve(whenOff.label), whenOff.label).toEqual(expect.any(String));
   }
});

it.each(listWorkspaceKinds().map((kind) => [kind.type, kind.contributions] as const))('orders the %s commands, one per capability, section by section', (_type, contributions) => {
   expect(new Set(contributions.map(({ capability }) => capability)).size).toBe(contributions.length);
   const ordered = [...contributions].sort((a, b) => a.order - b.order);
   expect(new Set(ordered.map(({ order }) => order)).size).toBe(contributions.length);
   const blocks = ordered.map(({ section }) => section).filter((section, index, all) => section !== all[index - 1]);
   expect(new Set(blocks).size).toBe(blocks.length);
});

it('gives every command an id of its own', () => {
   const ids = listWorkspaceKinds().flatMap((kind) => kind.contributions.map(({ id }) => id));
   expect(new Set(ids).size).toBe(ids.length);
});
