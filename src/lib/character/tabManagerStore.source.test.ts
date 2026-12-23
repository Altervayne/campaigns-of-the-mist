// -- Library Imports --
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// -- Local Imports --
import { listWorkspaceKinds } from '@/lib/workspaceKind/registry';

/* What differs between kinds of tab belongs to their descriptors, so the tab store must not branch on a type. */

/** Map features rather than tab lifecycle, so they may name the kind. */
const MAP_FEATURES = ['dropMapTab', 'renameMapTab'];

/** The imports named after a kind that stay, with the reason. */
const ALLOWED_IMPORTS: Record<string, string> = {
   '@/lib/stores/characterStore': 'builds a new character from the game the user picked',
   '@/lib/workspaceKind/characterKind': 'starts a character held in memory, which has no row to open yet',
   './reIdCharacterAggregate': 'gives an imported character its own ids',
   './characterPersistence': 'lifts the loading gate at boot, for every kind',
};

const KINDS: string[] = listWorkspaceKinds().map((kind) => kind.type);
const source = ts.createSourceFile('tabManagerStore.ts', readFileSync(new URL('./tabManagerStore.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);

const EQUALITY = [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken];
const isKindLiteral = (node: ts.Node): boolean => ts.isStringLiteralLike(node) && KINDS.includes(node.text);

/** Every comparison of a value with the name of a kind, outside the map features. */
function kindComparisons(node: ts.Node): string[] {
   if (ts.isPropertyAssignment(node) && MAP_FEATURES.includes(node.name.getText(source))) return [];
   const compares =
      (ts.isBinaryExpression(node) && EQUALITY.includes(node.operatorToken.kind) && (isKindLiteral(node.left) || isKindLiteral(node.right))) ||
      (ts.isCaseClause(node) && isKindLiteral(node.expression));
   const found = compares ? [node.getText(source)] : [];
   node.forEachChild((child) => void found.push(...kindComparisons(child)));
   return found;
}

it('compares no tab type with the name of a kind', () => {
   expect(kindComparisons(source)).toEqual([]);
});

it('imports nothing that belongs to one kind, apart from the listed exceptions', () => {
   const imported = source.statements
      .filter(ts.isImportDeclaration)
      .filter((statement) => !statement.importClause?.isTypeOnly)
      .map((statement) => (statement.moduleSpecifier as ts.StringLiteral).text)
      .filter((path) => new RegExp(KINDS.join('|'), 'i').test(path));
   expect(imported.sort()).toEqual(Object.keys(ALLOWED_IMPORTS).sort());
});
