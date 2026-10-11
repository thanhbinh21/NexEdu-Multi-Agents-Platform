// Audit-only pure serialization diagnostic. No API, provider, schema or data writes.
import { writeFileSync } from 'node:fs';
import { draftToEditorState, editorStateToInput } from '../../../../apps/web-client/src/components/instructor/goal-pack-structured-editor';

const guide = { objectives: ['Understand request outcomes'], theory: 'A bounded technical fixture.', workedExamples: [], quizCountReason: 'Diagnostic input only.' };
const draft = {
  key: 'AUDIT_SERIALIZATION_ONLY', title: 'Audit pure round trip', description: null,
  goalId: 'FOUNDATION', units: [{ key: 'AUDIT_UNIT', title: 'Audit unit', studyGuide: guide }],
};
const input = editorStateToInput(draftToEditorState(draft as any));
const output = {
  capturedAt: new Date().toISOString(), classification: 'PURE HELPER DIAGNOSTIC; not browser or persisted owner evidence',
  source: 'apps/web-client/src/components/instructor/goal-pack-structured-editor.tsx',
  inputContainsStudyGuide: Boolean(draft.units[0].studyGuide),
  editorContainsStudyGuide: Object.hasOwn(draftToEditorState(draft as any).units[0], 'studyGuide'),
  serializedContainsStudyGuide: Object.hasOwn(input.units[0] as object, 'studyGuide'),
  limit: 'Synthetic serialization input only. No draft created/updated; no published/history row touched. Owner delete/recreate path is source evidence.',
};
writeFileSync('tasks/audits/next-stage/core-audit/editor-roundtrip.json', JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify(output));
