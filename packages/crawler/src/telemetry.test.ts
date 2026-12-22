/**
 * The telemetry of the reads of the watch, and its context gate.
 *
 * Each test runs the command `watch --once` with a fake transport. Thus a read goes through the client of its source
 * and through the host schedule of `polite-crawler`, as in the service. The conventions checks `telemetry-tested` and
 * `context-gated` ask for these tests.
 *
 * The gate sends one id of each common context key of otel-ts with a pass of the watch. The id must be on the span of
 * the read, on the span of the request, and on the span and the log record of the handler. No metric point can have
 * it, because each common key has high cardinality. The seller gets no trace header.
 */
import { appendFileSync } from "node:fs";
import type { Exchange, Pace, Reply, Transport } from "@mark1russell7/market-sources";
import { COMMON_CONTEXT_KEYS, contextValue, withContext } from "@mark1russell7/otel-ts/context";
import { startNodeContext, type NodeLoggerProvider, type NodeMeterProvider } from "@mark1russell7/otel-ts/node/context";
import { exportLoggerProvider, exportMeterProvider } from "@mark1russell7/otel-ts/node/export";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { formatPropagationReport, propagationGate, type PropagationCapture, type PropagationMetricPoint, type PropagationTransport } from "@mark1russell7/rigor-testkit/propagation";
import { SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AggregationTemporality, InMemoryMetricExporter } from "@opentelemetry/sdk-metrics";
import { SimpleSpanProcessor } from "@opentelemetry/sdk-trace";
import { HostScheduler } from "polite-crawler/politeness";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Io } from "./cli.ts";
import { main } from "./command.ts";
import { readKeys } from "./keys.ts";
import { PROBLEM_TYPE, READ_DURATION, READ_SPAN, logStepFailure } from "./telemetry.ts";

const API_KEY = "bestbuy-key-0001";
/** The words of the search of the watch. They are data of the user. Only the URL of the request can have them. */
const WORDS = "zqprivate";
const T0 = Date.parse("2026-11-15T12:00:00.000Z");

/** The common context keys of otel-ts. Each one gets the gate, also a key that a new otel-ts adds. */
const KEYS = [...COMMON_CONTEXT_KEYS.rules.keys()];

const capture = captureTelemetry({ sdk: "external" });
const metricExporter = new InMemoryMetricExporter(AggregationTemporality.DELTA);
let loggers: NodeLoggerProvider | undefined;
let meters: NodeMeterProvider | undefined;
let telemetry: ReturnType<typeof startNodeContext> | undefined;

/** The records of a test. The two providers export in batches, so each read flushes them first. */
const records: PropagationCapture = {
  spans: () => capture.spans(),
  logRecords: async () => {
    await loggers?.forceFlush();
    return capture.logRecords();
  },
  metricPoints: async () => {
    await meters?.forceFlush();
    return metricExporter
      .getMetrics()
      .flatMap((resource) => resource.scopeMetrics.flatMap((scope) => scope.metrics.flatMap((metric) => metric.dataPoints.map((point): PropagationMetricPoint => ({ name: metric.descriptor.name, attributes: point.attributes })))));
  },
  reset: async () => {
    await loggers?.forceFlush();
    await meters?.forceFlush();
    metricExporter.reset();
    capture.spanExporter.reset();
    capture.logExporter.reset();
  },
};

beforeAll(() => {
  const loggerFactory = exportLoggerProvider({ env: {}, exporter: capture.logExporter });
  const meterFactory = exportMeterProvider({ env: {}, exporter: metricExporter });
  telemetry = startNodeContext({
    serviceName: "market-watch",
    env: {},
    spanProcessors: [new SimpleSpanProcessor({ exporter: capture.spanExporter })],
    ...(loggerFactory === undefined ? {} : { loggerProvider: (resource) => (loggers = loggerFactory(resource)) }),
    ...(meterFactory === undefined ? {} : { meterProvider: (resource) => (meters = meterFactory(resource)) }),
  });
});

beforeEach(() => records.reset());

afterAll(async () => {
  await telemetry?.shutdown();
});

const EMPTY_SEARCH: Reply = { status: 200, statusText: "", headers: {}, body: JSON.stringify({ total: 0, products: [] }) };

/** This function runs one pass of a watch with one search of Best Buy. The function `seller` answers each request. */
async function pass(seller: (exchange: Exchange) => Promise<Reply>): Promise<{ code: number; sent: Exchange[] }> {
  const sent: Exchange[] = [];
  const time = (value: number, unit: string) => ({ value, unit });
  const files = new Map([
    ["w.json", JSON.stringify({ slack: time(30, "min"), tick: time(1, "min"), entries: [{ name: "parts", every: time(2, "h"), source: "bestbuy", search: WORDS }] })],
  ]);
  const clock = { now: () => T0, sleep: async () => {} };
  const io: Io = {
    out: () => {},
    err: () => {},
    keys: () => readKeys("bestbuy", `BESTBUY_API_KEY=${API_KEY}\n`),
    transport: (): Transport<AbortSignal> => async (exchange) => {
      sent.push(exchange);
      return seller(exchange);
    },
    pace: (): Pace<AbortSignal> => ({ scheduler: new HostScheduler(clock, 4), now: clock.now }),
    files: {
      read: (path) => {
        const text = files.get(path);
        if (text === undefined) throw Object.assign(new Error(`ENOENT: ${path}`), { code: "ENOENT" });
        return text;
      },
      write: (path, text) => void files.set(path, text),
      replace: (path, text) => void files.set(path, text),
    },
    now: clock.now,
  };
  return { code: await main(["watch", "w.json", "--once"], io, async () => 1), sent };
}

/** This function gives the text of each record of the test: the spans, the log records and the metric points. */
async function recordText(): Promise<string> {
  const spans = (await capture.spans()).map((span) => [span.name, span.attributes, span.events, span.status]);
  const logs = (await records.logRecords()).map((log) => [log.body, log.attributes]);
  return JSON.stringify([spans, logs, await records.metricPoints()]);
}

describe("the telemetry of a read", () => {
  it("is one span with the request as its child, and one point of the duration", async () => {
    expect((await pass(async () => EMPTY_SEARCH)).code).toBe(0);
    const spans = await capture.spans();
    const read = spans.find((span) => span.name === READ_SPAN);
    expect(read?.attributes).toMatchObject({ "market.source": "bestbuy", "market.read.kind": "search", "market.sandbox": false, "market.observations": 0 });
    expect(read?.status.code).toBe(SpanStatusCode.UNSET);
    const requests = spans.filter((span) => span.kind === SpanKind.CLIENT);
    expect(requests.map((span) => [span.name, span.attributes["server.address"], span.parentSpanContext?.spanId])).toEqual([["GET", "api.bestbuy.com", read?.spanContext().spanId]]);
    expect((await records.metricPoints()).filter((point) => point.name === READ_DURATION).map((point) => point.attributes)).toEqual([{ "market.source": "bestbuy" }]);
    expect(await records.logRecords()).toEqual([]);
  });

  it("has the error on its span, its point and one log record when the seller refuses the read", async () => {
    expect((await pass(async () => ({ status: 404, statusText: "Not Found", headers: {}, body: "" }))).code).toBe(1);
    const read = (await capture.spans()).find((span) => span.name === READ_SPAN);
    expect([read?.status.code, read?.attributes["error.type"]]).toEqual([SpanStatusCode.ERROR, PROBLEM_TYPE]);
    const logs = await records.logRecords();
    expect(logs.map((log) => [log.attributes["error.type"], log.spanContext?.traceId])).toEqual([[PROBLEM_TYPE, read?.spanContext().traceId]]);
    expect((await records.metricPoints()).filter((point) => point.name === READ_DURATION).map((point) => point.attributes)).toEqual([{ "market.source": "bestbuy", "error.type": PROBLEM_TYPE }]);
  });

  it("has no key in a record when the request throws with its URL", async () => {
    const run = await pass(async (exchange) => {
      throw new TypeError(`connect failed: ${exchange.url}`);
    });
    expect(run.code).toBe(1);
    expect(run.sent[0]?.url).toContain(API_KEY);
    const logs = await records.logRecords();
    expect(logs).toHaveLength(1);
    expect(String(logs[0]?.attributes["market.problem"])).toContain("connect failed");
    expect(await recordText()).not.toContain(API_KEY);
  });

  it("has no word of the search in the span of the read, a log record or a metric point", async () => {
    const run = await pass(async () => EMPTY_SEARCH);
    expect(run.sent[0]?.url).toContain(WORDS);
    const read = (await capture.spans()).filter((span) => span.name === READ_SPAN);
    expect(read).toHaveLength(1);
    expect(JSON.stringify([read[0]?.attributes, (await records.logRecords()).map((log) => log.attributes), await records.metricPoints()])).not.toContain(WORDS);
  });

  it("writes one log record for a failed step, with no key", async () => {
    logStepFailure(new Error(`EACCES: the board, ${API_KEY}`), 2, [API_KEY]);
    const logs = await records.logRecords();
    expect(logs.map((log) => [log.attributes["error.type"], log.attributes["market.failures"]])).toEqual([["Error", 2]]);
    expect(await recordText()).not.toContain(API_KEY);
  });
});

/** The transport of the gate: one pass of the watch, whose seller is the handler of the gate. */
const viaWatch = (key: string): PropagationTransport => ({
  name: "in_process",
  call: async (run) => {
    const value = contextValue(key);
    const result = await pass(async () => {
      await run();
      return EMPTY_SEARCH;
    });
    if (result.code !== 0 || result.sent.length !== 1) throw new Error(`the pass gave ${String(result.code)} after ${String(result.sent.length)} requests`);
    const headers = Object.keys(result.sent[0]?.headers ?? {}).map((name) => name.toLowerCase());
    if (headers.includes("traceparent") || headers.includes("baggage")) throw new Error("the request has a trace header, and the seller is not one of our hosts");
    const spans = (await capture.spans()).filter((span) => span.name === READ_SPAN || span.kind === SpanKind.CLIENT);
    if (spans.length !== 2) throw new Error(`${String(spans.length)} spans of the read and its request, not 2`);
    for (const span of spans) if (span.attributes[key] !== value) throw new Error(`the span ${span.name} has ${key}=${String(span.attributes[key])}, not ${String(value)}`);
  },
});

describe("the context gate of the watch", () => {
  it("examines the common context keys of otel-ts", () => {
    expect(KEYS).toEqual(expect.arrayContaining(["enduser.id", "session.id", "request.id"]));
  });

  it.each(KEYS)("takes %s to the span of the read, the request and the handler, to the log record, and to no metric point", async (key) => {
    const report = await propagationGate({
      key,
      transports: [viaWatch(key)],
      capture: records,
      withValue: (name, value, fn) => withContext({ [name]: value }, fn),
      readValue: (name) => contextValue(name),
    });
    const summary = process.env["GITHUB_STEP_SUMMARY"];
    if (summary) appendFileSync(summary, `${formatPropagationReport(report)}\n\n`);
    expect(report.lines.map((line) => [line.transport, line.verdict, line.faults])).toEqual([["in_process", "pass", []]]);
  });
});
