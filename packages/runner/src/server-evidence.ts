import { Schema } from "effect";

const ServerEvent = Schema.Struct({
  category: Schema.optionalKey(Schema.String),
  id: Schema.optionalKey(Schema.String),
  timestamp: Schema.Number.check(
    Schema.isFinite(),
    Schema.isGreaterThanOrEqualTo(0)
  ),
  type: Schema.String,
}).check(
  Schema.makeFilter(
    (event) => event.type !== "script" || Boolean(event.category && event.id)
  )
);
const decodeEvents = Schema.decodeUnknownSync(Schema.Array(ServerEvent));

/** A declared evidence endpoint must respond successfully with typed events. */
export async function readServerEvidence(endpoint: URL, signal: AbortSignal) {
  const response = await fetch(endpoint, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(2000)]),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(
      `Controlled server evidence returned HTTP ${response.status}`
    );
  }
  return decodeEvents(await response.json());
}

/**
 * Script events the controlled server confirmed by the window end in a
 * category the page did not permit then. Before the input the visitor's
 * starting permissions apply; from the input on, the state the action left.
 */
export function forbiddenServerEgress(
  events: readonly (typeof ServerEvent.Type)[],
  window: { endEpochMs: number; inputEpochMs: number | undefined },
  allowedBeforeInput: readonly string[],
  allowedAfterInput: readonly string[]
): { code: string; message: string }[] {
  const failures: { code: string; message: string }[] = [];
  for (const event of events) {
    if (
      event.type !== "script" ||
      !event.category ||
      event.timestamp > window.endEpochMs
    ) {
      continue;
    }
    const beforeInput =
      window.inputEpochMs === undefined ||
      event.timestamp < window.inputEpochMs;
    const allowed = beforeInput ? allowedBeforeInput : allowedAfterInput;
    if (!allowed.includes(event.category)) {
      failures.push({
        code: "forbidden-server-egress",
        message: `Controlled server confirmed ${event.id} in forbidden category ${event.category}`,
      });
    }
  }
  return failures;
}
