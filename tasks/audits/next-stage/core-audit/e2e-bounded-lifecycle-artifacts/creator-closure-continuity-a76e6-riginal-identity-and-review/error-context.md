# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: creator-closure-continuity.spec.ts >> Closure fixtures are removed and the approved contribution retains its original identity and review
- Location: tests\e2e\creator-closure-continuity.spec.ts:550:5

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 200
Received: 404
```

# Test source

```ts
  453 |     });
  454 |     expect(unreviewed.status()).toBe(409);
  455 |     const first = await reviewAndPublish(firstId);
  456 |     expect((await request.post(`${gateway}/course/api/creator/goal-packs`, { headers: adminHeaders,
  457 |       data: forgedConsentInput })).status()).toBe(403);
  458 |     const correction = await request.post(`${gateway}/course/api/creator/goal-packs`, {
  459 |       headers, data: { ...input, title: 'Development corrected technical lifecycle fixture' },
  460 |     });
  461 |     expect(correction.status()).toBe(201);
  462 |     const secondId = (await correction.json()).data.id;
  463 |     const second = await reviewAndPublish(secondId);
  464 |     const retired = await read(firstId);
  465 |     expect(retired.status).toBe('RETIRED');
  466 |     expect(retired.replacementVersionId).toBe(secondId);
  467 |     expect(retired.units).toEqual(first.units);
  468 |     expect(retired.contributionMetadata).toEqual(first.contributionMetadata);
  469 |     expect(retired.internalReview).toEqual(first.internalReview);
  470 |     const current = await read(secondId);
  471 |     const command = { expectedUpdatedAt: current.updatedAt, reason: 'Development withdrawal without human rights adjudication.', commandId: `${key}-withdraw` };
  472 |     const foreign = await request.post(`${versionUrl(secondId)}/withdraw`, {
  473 |       headers: { Authorization: `Bearer ${learner.accessToken}` }, data: command,
  474 |     });
  475 |     expect(foreign.status()).toBe(403);
  476 |     const withdrawals = await Promise.all([1, 2].map(() => request.post(`${versionUrl(secondId)}/withdraw`, { headers, data: command })));
  477 |     expect(withdrawals.map((response) => response.status())).toEqual([200, 200]);
  478 |     const withdrawn = await read(secondId);
  479 |     expect(withdrawn.lifecycleEvents.filter((event: { commandId: string }) => event.commandId === command.commandId)).toHaveLength(1);
  480 |     const tombstone = await request.get(`${gateway}/course/api/public/learning-units/${second.units[0].id}`);
  481 |     expect(tombstone.status()).toBe(200);
  482 |     const notice = (await tombstone.json()).data;
  483 |     expect(notice.kind).toBe('CONTINUITY_NOTICE');
  484 |     expect(notice.mentalModel).toBeUndefined();
  485 |     expect(notice.practiceItems).toBeUndefined();
  486 |     const old = await request.get(`${gateway}/course/api/public/learning-units/${first.units[0].id}`);
  487 |     const oldUnit = (await old.json()).data;
  488 |     expect(oldUnit.kind).toBe('LEARNING_UNIT');
  489 |     expect(oldUnit.continuityNotice.replacement).toMatchObject({ packVersionId: secondId, contentAvailable: false, href: null });
  490 |     const restoreCommand = { expectedUpdatedAt: withdrawn.updatedAt, reason: 'Development recovery creates a draft requiring new exact review.', commandId: `${key}-restore` };
  491 |     expect((await request.post(`${versionUrl(secondId)}/restore`, { headers: adminHeaders,
  492 |       data: { ...restoreCommand, commandId: `${key}-denied-admin-restore` } })).status()).toBe(403);
  493 |     expect(await read(secondId)).toEqual(withdrawn);
  494 |     const restores = await Promise.all([1, 2].map(() => request.post(`${versionUrl(secondId)}/restore`, { headers, data: restoreCommand })));
  495 |     expect(restores.map((response) => response.status())).toEqual([201, 201]);
  496 |     const restoredIds = await Promise.all(restores.map(async (response) => (await response.json()).data.id));
  497 |     expect(restoredIds[0]).toBe(restoredIds[1]);
  498 |     const restored = await read(restoredIds[0]);
  499 |     expect(restored.status).toBe('DRAFT');
  500 |     expect(restored.internalReview).toEqual({});
  501 |     expect(restored.contributionMetadata).toEqual(second.contributionMetadata);
  502 |     // Commit a real restore command but drop only its browser response. Recovery
  503 |     // must preserve the command across reload and replay it, rather than creating
  504 |     // another draft or treating any changed timestamp as a definite rejection.
  505 |     await page.goto('/login');
  506 |     await page.getByLabel('Email').fill(process.env.E2E_INSTRUCTOR_EMAIL!);
  507 |     await page.getByLabel('Mật khẩu').fill(process.env.E2E_PASSWORD!);
  508 |     await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  509 |     await page.waitForURL((url) => url.pathname.startsWith('/instructor'));
  510 |     await page.goto(`/instructor/learning-packs?versionId=${secondId}`);
  511 |     await expect(page.getByRole('button', { name: 'Khôi phục thành draft', exact: true })).toBeEnabled({ timeout: 30_000 });
  512 |     await page.getByRole('button', { name: 'Khôi phục thành draft', exact: true }).click();
  513 |     const reason = 'Development lost-response restore: retain command intent after confirmed owner commit.';
  514 |     await page.getByLabel('Lý do (tối thiểu 10 ký tự)').fill(reason);
  515 |     let dropped = false;
  516 |     await page.route('**/instructor/learning-packs**', async (route) => {
  517 |       if (!dropped && route.request().method() === 'POST' && route.request().postData()?.includes(reason)) {
  518 |         dropped = true;
  519 |         await route.fetch();
  520 |         await route.abort('failed');
  521 |       } else await route.continue();
  522 |     });
  523 |     await page.getByRole('button', { name: 'Tạo draft mới', exact: true }).click();
  524 |     await expect(page.getByRole('button', { name: 'Tải lại source version', exact: true })).toBeVisible();
  525 |     expect(dropped).toBe(true);
  526 |     const afterCommit = await read(secondId);
  527 |     const committedEvent = afterCommit.lifecycleEvents.find((event: { reason: string }) => event.reason === reason);
  528 |     expect(committedEvent?.createdVersionId).toBeTruthy();
  529 |     await page.unroute('**/instructor/learning-packs**');
  530 |     await page.reload();
  531 |     await expect(page.getByRole('button', { name: 'Gửi lại cùng command', exact: true })).toBeVisible({ timeout: 30_000 });
  532 |     await page.getByRole('button', { name: 'Gửi lại cùng command', exact: true }).click();
  533 |     await expect(page).toHaveURL(new RegExp(`versionId=${committedEvent.createdVersionId}`));
  534 |     await expect(page.getByText(/Đã tạo draft v/)).toBeVisible();
  535 |     const afterReplay = await read(secondId);
  536 |     expect(afterReplay.lifecycleEvents.filter((event: { commandId: string }) => event.commandId === committedEvent.commandId)).toHaveLength(1);
  537 |     expect((await read(committedEvent.createdVersionId)).internalReview).toEqual({});
  538 |   } finally {
  539 |     // Remove only this scenario's Pack after breaking its internal replacement pointers.
  540 |     await db.query('BEGIN');
  541 |     try {
  542 |       await db.query('UPDATE goal_learning_pack_versions SET replacement_version_id = NULL WHERE pack_id IN (SELECT id FROM goal_learning_packs WHERE key = $1 AND owner_id = $2)', [key, creator.user.id]);
  543 |       await db.query('DELETE FROM goal_learning_packs WHERE key = $1 AND owner_id = $2', [key, creator.user.id]);
  544 |       await db.query('COMMIT');
  545 |     } catch (error) { await db.query('ROLLBACK'); throw error; }
  546 |     finally { await db.end(); }
  547 |   }
  548 | });
  549 | 
  550 | test('Closure fixtures are removed and the approved contribution retains its original identity and review', async ({ request }) => {
  551 |   test.setTimeout(120_000);
  552 |   const contribution = await request.get(`${gateway}/course/api/public/goal-packs/CREATOR_MUTATION_OUTCOME_COMPANION?versionId=8fc042bb-0c08-4e53-ab04-c377de38a141`);
> 553 |   expect(contribution.status()).toBe(200);
      |                                 ^ Error: expect(received).toBe(expected) // Object.is equality
  554 |   const pack = (await contribution.json()).data;
  555 |   expect(pack.contributionReview.contentHash).toBe('a33d14efb06d7382515be6616cae2185d63dcec646d61bf414141d7e983081a7');
  556 |   expect(pack.contributionMetadata.author.id).toBe('909d365d-ada1-4c5a-842c-11d9b00b5bc8');
  557 |   expect(pack.units[0].id).toBe(contributionUnitId);
  558 |   expect(pack.isFoundation).toBe(false);
  559 |   const auth = await ownerDb('auth');
  560 |   const course = await ownerDb('course');
  561 |   const learning = await ownerDb('learning');
  562 |   const payment = await ownerDb('payment');
  563 |   try {
  564 |     expect((await auth.query("SELECT count(*)::int AS count FROM users WHERE email LIKE 'm4-closure-%@nexedu.test'")).rows[0].count).toBe(0);
  565 |     const identities = (await auth.query('SELECT u.email,u.status,c.status AS credential FROM users u LEFT JOIN creator_credentials c ON c.user_id=u.id WHERE u.email=ANY($1::text[])', [[process.env.E2E_STUDENT_FREE_EMAIL, process.env.E2E_INSTRUCTOR_EMAIL]])).rows;
  566 |     expect(identities).toHaveLength(2);
  567 |     expect(identities.every((identity) => identity.status === 'ACTIVE')).toBe(true);
  568 |     expect(identities.find((identity) => identity.email === process.env.E2E_INSTRUCTOR_EMAIL)?.credential).toBe('ACTIVE');
  569 |     expect((await course.query("SELECT count(*)::int AS count FROM goal_learning_packs WHERE key LIKE 'M4_TECHNICAL_%'")).rows[0].count).toBe(0);
  570 |     expect((await course.query("SELECT count(*)::int AS count FROM course_versions WHERE completion_policy->'supportPromise'->>'hasDirectSupport'='true'")).rows[0].count).toBe(0);
  571 |     expect((await learning.query("SELECT count(*)::int AS count FROM practical_tasks WHERE title='M4 development project/revision technical fixture'")).rows[0].count).toBe(0);
  572 |     expect((await learning.query("SELECT count(*)::int AS count FROM questions WHERE title='M4 development revision recovery question'")).rows[0].count).toBe(0);
  573 |     expect((await payment.query("SELECT count(*)::int AS count FROM orders WHERE course_title='M4 technical safe-off fixture'")).rows[0].count).toBe(0);
  574 |   } finally { await Promise.all([auth.end(), course.end(), learning.end(), payment.end()]); }
  575 | });
  576 | 
  577 | 
```