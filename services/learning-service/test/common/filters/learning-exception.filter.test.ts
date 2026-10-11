import { ConflictException, InternalServerErrorException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { LearningExceptionFilter } from '../../../src/common/filters/learning-exception.filter.js';

function makeHost() {
  const response = {};
  const reply = vi.fn();
  const filter = new LearningExceptionFilter({ httpAdapter: { reply } } as any);
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ headers: { 'x-trace-id': 'trace-conflict' } }),
      getResponse: () => response,
    }),
  } as any;
  return { filter, host, response, reply };
}

describe('LearningExceptionFilter', () => {
  it('preserves standard Nest conflict status in the ApiResponse envelope', () => {
    const { filter, host, response, reply } = makeHost();

    filter.catch(new ConflictException('Assessment draft changed since it was loaded.'), host);

    expect(reply).toHaveBeenCalledWith(response, {
      success: false,
      code: 409,
      message: 'Assessment draft changed since it was loaded.',
      data: null,
      trace_id: 'trace-conflict',
    }, 409);
  });

  it('keeps unexpected exceptions as generic 500 responses', () => {
    const { filter, host, response, reply } = makeHost();

    filter.catch(new InternalServerErrorException('Database detail must stay hidden'), host);

    expect(reply).toHaveBeenCalledWith(response, expect.objectContaining({
      success: false,
      code: 500,
      message: 'Internal server error',
      trace_id: 'trace-conflict',
    }), 500);
  });
});
