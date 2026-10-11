// Audit metadata only. Notes below are based on actual import/mock prefixes and full extracted hooks read.
const fs=require('node:fs'),path=require('node:path');const base=__dirname;
const setups=JSON.parse(fs.readFileSync(path.join(base,'test-setup-inventory.json')));
const rows=setups.filter(r=>/^services\/(auth|payment|media)-service\/test\//.test(r.file)).map(r=>({
 file:r.file,
 moduleSideEffects:'BOUNDED SOURCE/HOOK REVIEW: import/mock prefix and all extracted hooks read; dependency/body observations in owner addendum and root continuation. Owner/provider/DB integration is not inferred from mocked PASS.',
 evidence:['test-setup-inventory.json#'+r.file,'auth-payment-media-root-continuation.md','identity-commerce-media-test-map.json#'+r.file],
 reviewedSections:'Imports/mock prefix1–60 (Payment1–47), complete hooks from initial AST record; callbacks/assertions preserved in case inventory and semantic owner map. Entire test file semantic read is claimed only by named prior evidence, not this prefix review.',
 effects:r.hooks.length? 'Hooks reset mocks and construct fake dependency state; inspect raw hook for ENV/global mutation and restore.':'No registered hooks; per-case stubs/fixtures remain in raw callbacks.',
 limits:'Transitive third-party package import effects UNKNOWN; generated-client construction can occur through unmocked Payment outbox imports but workers require explicit start. This review does not prove package imports are pure or no network/provider effects under changed test setup.',
 ...(/payout\/payout.controller|storage\/storage.service|auth\/google-auth.service/.test(r.file)?{isolationGap:'No matching afterEach restore found for PAYOUT_CREATION_ENABLED (payout), STORAGE_PROVIDER/CLOUDINARY_URL (storage service), or fetch global (Google auth service). File/process isolation may limit leakage, but per-case/same-worker restoration is not asserted. F08 UPDATE setup contract.'}:{}),
}));
fs.writeFileSync(path.join(base,'icm-setup-review.json'),JSON.stringify({capturedAt:new Date().toISOString(),rows,files:rows.length,limits:'Bounded import/hook review, not whole-file semantic audit or whole-system runtime acceptance.'},null,2)+'\n');console.log(JSON.stringify({files:rows.length}));
