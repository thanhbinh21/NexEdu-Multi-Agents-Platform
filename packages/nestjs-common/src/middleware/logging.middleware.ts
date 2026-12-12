import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { logger, safeLogTraceId } from '@lms/logger';
import { context, metrics, propagation, ROOT_CONTEXT, SpanKind, SpanStatusCode, trace } from '@opentelemetry/api';

const METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'DELETE', 'CONNECT', 'OPTIONS', 'TRACE', 'PATCH']);
const meter = metrics.getMeter('@lms/nestjs-common');
const duration = meter.createHistogram('http.server.request.duration', { unit: 's' });
const inflight = meter.createUpDownCounter('http.server.active_requests');
const errors = meter.createCounter('http.server.request.errors');

@Injectable()
export class LoggingMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const traceId = safeLogTraceId(req.headers['x-trace-id']);
    const method = METHODS.has(req.method) ? req.method : '_OTHER';
    const probe = process.env.NODE_ENV === 'development' && method === 'GET' && req.originalUrl === '/livez';
    if (!probe) logger.info(
      { event: 'http.request.received', method, ...(traceId ? { traceId } : {}) },
      'Incoming request',
    );
    const parent = propagation.extract(ROOT_CONTEXT, {
      traceparent: req.headers.traceparent, tracestate: req.headers.tracestate,
    });
    const span = trace.getTracer('@lms/nestjs-common').startSpan(`HTTP ${method}`, {
      kind: SpanKind.SERVER,
      attributes: { 'http.request.method': method, ...(traceId ? { 'nexedu.trace_id': traceId } : {}) },
    }, parent);
    const started = performance.now();
    inflight.add(1, { 'http.request.method': method });
    let ended = false;
    const finish = (aborted = false): void => {
      if (ended) return;
      ended = true;
      const route = typeof req.route?.path === 'string' && req.route.path.length <= 160 ? req.route.path : 'unmatched';
      const status = res.statusCode;
      const failed = aborted || status >= 500;
      if (probe && (aborted || status < 200 || status >= 300)) {
        logger.warn({ event: 'http.liveness.failed', status, aborted, ...(traceId ? { traceId } : {}) }, 'Liveness probe failed');
      }
      const attributes = { 'http.request.method': method, 'http.route': route, 'http.response.status_code': status };
      span.updateName(`${method} ${route}`);
      span.setAttributes(attributes);
      if (failed) {
        span.setStatus({ code: SpanStatusCode.ERROR });
        span.setAttribute('error.type', aborted ? 'REQUEST_ABORTED' : 'HTTP_SERVER_ERROR');
        errors.add(1, attributes);
      }
      duration.record((performance.now() - started) / 1000, attributes);
      inflight.add(-1, { 'http.request.method': method });
      span.end();
    };
    res.once?.('finish', () => finish());
    res.once?.('close', () => finish(!res.writableFinished));
    context.with(trace.setSpan(parent, span), () => {
      try { next(); }
      catch (error) { finish(true); throw error; }
    });
  }
}
