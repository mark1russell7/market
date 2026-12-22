/**
 * The telemetry of the reads of the crawler. The service of the watch starts the context of OpenTelemetry. Without
 * an SDK, for example in the command `read`, each function here only runs its work.
 */
import { diagnostics } from "@mark1russell7/otel-ts/log";
import { redact, type ParseResult } from "@mark1russell7/market-sources";
import { errorMessage } from "@mark1russell7/text";
import { SpanKind, SpanStatusCode, metrics, trace, type Attributes } from "@opentelemetry/api";

/** The name of the tracer, of the meter and of the logger of the crawler. */
export const TELEMETRY_SCOPE = "@market/crawler";

/** The name of the span of one read. */
export const READ_SPAN = "market.read";

/** The name of the histogram of the durations of the reads, in seconds. */
export const READ_DURATION = "market.read.duration";

/** The `error.type` of a read whose answer has problems, for example a status that is not a 2xx. */
export const PROBLEM_TYPE = "problem";

/** The facts of a read in its telemetry. A caller can give a command: its id and its words do not go to the span. */
export interface ReadFacts {
  readonly source: string;
  readonly search: boolean;
  readonly openBox: boolean;
  readonly sandbox: boolean;
}

const kindOf = (facts: ReadFacts): string => (facts.search ? "search" : facts.openBox ? "open-box" : "id");

/**
 * This function does one read in a span of its own. The request of the read is a child of this span.
 *
 * - The span has the source, the kind of the read and the count of the observations.
 * - The histogram has the duration of each read, by its source and its `error.type`.
 * - A read with a problem, or a read that throws, is an ERROR span and one log record. The record has the problem
 *   with no key of `secrets`.
 */
export function tracedRead(facts: ReadFacts, secrets: readonly string[], read: () => Promise<ParseResult>): Promise<ParseResult> {
  const base: Attributes = { "market.source": facts.source, "market.read.kind": kindOf(facts), "market.sandbox": facts.sandbox };
  return trace.getTracer(TELEMETRY_SCOPE).startActiveSpan(READ_SPAN, { kind: SpanKind.INTERNAL, attributes: base }, async (span) => {
    const start = performance.now();
    const failed = (type: string, problem: string): Attributes => {
      span.setAttribute("error.type", type);
      span.setStatus({ code: SpanStatusCode.ERROR });
      diagnostics(TELEMETRY_SCOPE).warn("A read of a source failed.", {
        "market.source": facts.source,
        "error.type": type,
        "market.problem": redact(problem, secrets),
      });
      return { "error.type": type };
    };
    let failure: Attributes = {};
    try {
      const result = await read();
      if (result.ok) span.setAttribute("market.observations", result.observations.length);
      else failure = failed(PROBLEM_TYPE, result.problems.join(" "));
      return result;
    } catch (error) {
      failure = failed(error instanceof Error ? error.name : "_OTHER", errorMessage(error));
      throw error;
    } finally {
      metrics
        .getMeter(TELEMETRY_SCOPE)
        .createHistogram(READ_DURATION, { unit: "s", description: "The duration of one read of a source." })
        .record((performance.now() - start) / 1000, { "market.source": facts.source, ...failure });
      span.end();
    }
  });
}

/** This function writes one log record for a step of the watch that failed, for example at the save of the board. */
export function logStepFailure(error: unknown, failures: number, secrets: readonly string[]): void {
  diagnostics(TELEMETRY_SCOPE).warn("A step of the watch failed.", {
    "error.type": error instanceof Error ? error.name : "_OTHER",
    "market.problem": redact(errorMessage(error), secrets),
    "market.failures": failures,
  });
}
