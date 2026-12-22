/**
 * The entry of the command `market-crawler`. An interrupt (Ctrl+C) stops the read in progress. The service of the
 * watch starts here: its `run()` starts the telemetry of `@mark1russell7/otel-ts`.
 */
import { nodeIo } from "./cli.ts";
import { main } from "./command.ts";

const controller = new AbortController();
process.once("SIGINT", () => controller.abort(new Error("The read stopped at an interrupt.")));
process.exitCode = await main(process.argv.slice(2), nodeIo(controller.signal), async (builder) => (await builder.run()).done);
