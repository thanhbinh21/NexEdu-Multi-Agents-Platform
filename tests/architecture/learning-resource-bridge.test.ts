import { describe, expect, it } from 'vitest';
import type { LearningBridgeUnit } from '../../apps/web-client/src/lib/learning-resource-bridge';
import { getPublicPrerequisiteUnits, resolvePublicLearningBridge } from '../../apps/web-client/src/lib/learning-resource-bridge';

const units: LearningBridgeUnit[] = [
  {
    id: 'public-race', key: 'WEB_API_REQUEST_RACE', title: 'Giữ kết quả thuộc request mới nhất', order: 3,
    conceptKey: 'REQUEST_RACE', summary: 'Ngăn response cũ ghi đè context mới.', estimatedMinutes: 20,
    courseId: null, prerequisiteKeys: ['WEB_API_UI_STATES'], packKey: 'web-api', packTitle: 'Web/API',
  },
  {
    id: 'public-state', key: 'WEB_API_UI_STATES', title: 'Biến response thành trạng thái giao diện rõ ràng', order: 2,
    conceptKey: 'WEB_API_STATES', summary: 'Tách loading, empty, success và error.', estimatedMinutes: 25,
    courseId: null, prerequisiteKeys: [], packKey: 'web-api', packTitle: 'Web/API',
  },
  {
    id: 'course-race', key: 'ASYNC_REQUEST_RACE', title: 'Request race trong React', order: 4,
    conceptKey: 'REQUEST_RACE', summary: 'Kiểm tra stale response trong Course.', estimatedMinutes: 25,
    courseId: 'course-1', prerequisiteKeys: ['ASYNC_STATE_MACHINE'], packKey: 'frontend-course', packTitle: 'Frontend', access: 'ENROLLMENT_REQUIRED',
  },
];

describe('public learning resource bridge', () => {
  it('requires an exact ID or concept key and keeps Course-bound Units gated', () => {
    const mapped = resolvePublicLearningBridge(units, { conceptKeys: ['REQUEST_RACE'] });
    expect(mapped.available.map((unit) => unit.id)).toEqual(['public-race']);
    expect(mapped.gated.map((unit) => unit.id)).toEqual(['course-race']);
    expect(resolvePublicLearningBridge(units, { conceptKeys: ['request race'] }).available).toEqual([]);
  });

  it('resolves only available exact prerequisite keys', () => {
    const mapped = resolvePublicLearningBridge(units, { unitIds: ['public-race'] });
    expect(getPublicPrerequisiteUnits(mapped.available[0]!, mapped.allAvailable).map((unit) => unit.id)).toEqual(['public-state']);
  });
});
