import { BadRequestException, ConflictException, InternalServerErrorException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { logger } from '@lms/logger';
import { LearningExceptionFilter } from '../../../src/common/filters/learning-exception.filter.js';

function makeHost() {
  const response = {};
  const reply = vi.fn();
  const filter = new LearningExceptionFilter({ httpAdapter: { reply } } as any);
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ headers: { 'x-trace-id': 'trace-conflict' }, method: 'POST' }),
      getResponse: () => response,
    }),
  } as any;
  return { filter, host, response, reply };
}

describe('LearningExceptionFilter', () => {
  it('preserves standard Nest conflict status without echoing exception text', () => {
    const { filter, host, response, reply } = makeHost();

    filter.catch(new ConflictException('Assessment draft changed since it was loaded.'), host);

    expect(reply).toHaveBeenCalledWith(response, {
      success: false,
      code: 409,
      message: 'Yêu cầu không thể xử lý. Hãy kiểm tra lại thông tin rồi thử lại.',
      data: null,
      trace_id: 'trace-conflict',
    }, 409);
  });

  it('maps unstructured client errors to a safe message and preserves their status', () => {
    const { filter, host, response, reply } = makeHost();
    const exceptionText = 'Provider returned password=private-token';

    filter.catch(new BadRequestException(exceptionText), host);

    expect(reply).toHaveBeenCalledWith(response, {
      success: false,
      code: 400,
      message: 'Yêu cầu không thể xử lý. Hãy kiểm tra lại thông tin rồi thử lại.',
      data: null,
      trace_id: 'trace-conflict',
    }, 400);
    expect(JSON.stringify(reply.mock.calls)).not.toContain(exceptionText);
  });

  it('keeps unexpected exceptions as generic 500 responses', () => {
    const { filter, host, response, reply } = makeHost();
    const log = vi.spyOn(logger, 'error').mockImplementation(() => undefined);

    try {
      filter.catch(new InternalServerErrorException('Database detail must stay hidden'), host);

      expect(reply).toHaveBeenCalledWith(response, expect.objectContaining({
        success: false,
        code: 500,
        message: 'Không thể hoàn tất yêu cầu lúc này. Vui lòng thử lại sau.',
        trace_id: 'trace-conflict',
      }), 500);
      expect(log).toHaveBeenCalledWith({ errorCode: 'REQUEST_FAILED', statusCode: 500, method: 'POST' }, 'REQUEST_FAILED');
      expect(JSON.stringify(log.mock.calls)).not.toContain('Database detail');
    } finally {
      log.mockRestore();
    }
  });
});
