import { once } from 'node:events';
import { createServer } from 'node:http';
import { text } from 'node:stream/consumers';
import { expect, it } from 'vitest';
import {
  flushRuntimeOtelForTests,
  initializeRuntimeOtel,
  resetRuntimeOtelForTests,
  withRuntimeSpan,
} from './otel.js';

it('exports runtime spans to the configured OTLP HTTP collector', async () => {
  const bodies: string[] = [];
  const collector = createServer(async (request, response) => {
    bodies.push(await text(request));
    response.writeHead(200, { 'Content-Type': 'application/json' }).end('{}');
  });
  collector.listen(0, '127.0.0.1');
  try {
    await once(collector, 'listening');
    const address = collector.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP address');
    initializeRuntimeOtel({
      enabled: true,
      exporter: 'otlp-http',
      endpoint: `http://127.0.0.1:${address.port}/v1/traces`,
    });
    await withRuntimeSpan('event.dispatch', {}, async () => {});
    await flushRuntimeOtelForTests();

    expect(bodies).toHaveLength(1);
    expect(JSON.parse(bodies[0]).resourceSpans[0].scopeSpans[0].spans[0].name).toBe('event.dispatch');
  } finally {
    await resetRuntimeOtelForTests();
    await new Promise<void>((resolve) => collector.close(() => resolve()));
  }
});
