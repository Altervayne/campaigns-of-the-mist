// -- Other Library Imports --
import { describe, expect, it } from 'vitest';

// -- Utils Imports --
import { cn } from './utils';

const TITLE_ROLES = ['type-page-title', 'type-document-title', 'type-section-title'];
const TEXT_ROLES = ['type-name', 'type-interface', 'type-detail'];

describe('cn with type roles', () => {
   it.each([...TITLE_ROLES, ...TEXT_ROLES])('keeps %s beside a text colour, in either order', (role) => {
      expect(cn(role, 'text-muted-foreground')).toBe(`${role} text-muted-foreground`);
      expect(cn('text-destructive', role)).toBe(`text-destructive ${role}`);
   });

   it.each([...TITLE_ROLES, ...TEXT_ROLES])('lets the later of %s and a size win', (role) => {
      expect(cn(role, 'text-lg')).toBe('text-lg');
      expect(cn('text-lg leading-none', role)).toBe(role);
   });

   it('drops an earlier weight, tracking and family for a title role', () => {
      expect(cn('font-semibold tracking-tight font-mono', 'type-document-title')).toBe('type-document-title');
   });

   it('keeps a weight beside an Inter role', () => {
      expect(cn('font-semibold', 'type-name')).toBe('font-semibold type-name');
      expect(cn('type-name', 'font-semibold')).toBe('type-name font-semibold');
   });

   it('keeps one role of two', () => {
      expect(cn('type-document-title', 'type-section-title')).toBe('type-section-title');
      expect(cn('type-document-title', 'type-name')).toBe('type-name');
   });
});
