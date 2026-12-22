import type { ServiceBuilder } from "@mark1russell7/service";
import { readOrRun, type Io } from "./cli.ts";
import { prepareWatch } from "./watch.ts";

/** This function starts the service of the watch, and gives its exit code at its shutdown. */
export type RunService = (builder: ServiceBuilder) => Promise<number>;

/**
 * This function is the command of the crawler. It gives the exit code of the command `read`, `stores`, `run` or `watch`.
 * The service of the watch starts with `run`, so only the entry `src/main.ts` uses `run()` of `@mark1russell7/service`.
 */
export async function main(argv: readonly string[], io: Io, run: RunService): Promise<number> {
  if (argv[0] !== "watch") return readOrRun(argv, io);
  const start = await prepareWatch(argv.slice(1), io);
  return start.kind === "exit" ? start.code : run(start.builder);
}
