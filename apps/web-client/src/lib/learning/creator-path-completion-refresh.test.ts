import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import ts from 'typescript';

const source = readFileSync(new URL('../../app/(learning)/learn/[courseId]/lesson/[lessonId]/page.tsx', import.meta.url), 'utf8');
const page = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function declaration(name: string) {
  let initializer: ts.Expression | undefined;
  function visit(node: ts.Node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(page) === name) initializer = node.initializer;
    ts.forEachChild(node, visit);
  }
  visit(page);
  if (!initializer) throw new Error(`Missing reader callback: ${name}`);
  return initializer.getText(page);
}

// Execute the actual page callback without introducing a second implementation.
function fixture(response: unknown) {
  const current = { pathId: 'path-1', pathRevision: 2, unlockedContentIds: ['first'] };
  let state = current;
  const scope = {
    learnerPathId: 'path-1', learnerPathRevision: 2,
    getLearnerCreatorPathManifestAction: vi.fn().mockResolvedValue(response),
    setCompletionError: vi.fn(),
    setCreatorPathContext: (update: (value: typeof current) => typeof current) => { state = update(state); },
  };
  const compiled = ts.transpileModule(`const refresh = ${declaration('refreshCreatorPathProgress')};`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  const refresh = new Function('scope', `with (scope) { ${compiled}; return refresh; }`)(scope) as () => Promise<void>;
  return { scope, refresh, state: () => state };
}

describe('reader completion refresh', () => {
  it('connects the video completion callback to authoritative Path refresh', () => {
    expect(source).toContain('onComplete={handleComplete}');
    expect(declaration('handleComplete')).toContain('refreshCreatorPathProgress()');
    expect(declaration('handleToggleComplete')).toContain('await handleComplete()');
  });

  it('applies the confirmed unlock to the matching pinned Path', async () => {
    const data = { pathId: 'path-1', pathRevision: 2, learningMode: 'SEQUENTIAL',
      contentOrder: ['first', 'next'], unlockedContentIds: ['first', 'next'] };
    const test = fixture({ success: true, data });
    await test.refresh();
    expect(test.scope.getLearnerCreatorPathManifestAction).toHaveBeenCalledWith('path-1', 2);
    expect(test.state().unlockedContentIds).toEqual(['first', 'next']);
    expect(test.scope.setCompletionError).not.toHaveBeenCalled();
  });

  it.each([
    { success: false },
    { success: true, data: { pathId: 'other-path', pathRevision: 2, unlockedContentIds: ['next'] } },
    { success: true, data: { pathId: 'path-1', pathRevision: 3, unlockedContentIds: ['next'] } },
  ])('retains the lock when the manifest is unavailable or mismatched: %j', async response => {
    const test = fixture(response);
    await test.refresh();
    expect(test.state().unlockedContentIds).toEqual(['first']);
    expect(test.scope.setCompletionError).toHaveBeenCalledOnce();
  });
});
