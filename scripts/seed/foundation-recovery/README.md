# NexEdu Foundation recovery files

Export a Foundation pack history from Admin → Nền tảng học tập after publishing a reviewed revision. Keep the downloaded JSON here under source control.

`pnpm seed:canonical` verifies the existing development database targets, restores missing Foundation pack versions and units from these files, then runs the normal canonical seed. Existing authored versions are preserved; a newer source version retires an older serving version with a replacement pointer. Learner self-checks and private submissions are never exported.

The files contain canonical product content, review notes, source attribution, version IDs and lifecycle history. Do not add credentials or learner data.
