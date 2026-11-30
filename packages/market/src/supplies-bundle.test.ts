import { normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { rolldown } from "rolldown";
import { describe, expect, it } from "vitest";

// The probe of the class "a light entry pulls in a heavy library" (M2-grow-place-view-size). stack-yields imports the
// catalog and the food energy from `./supplies`, and a browser page bundles them. Those exports need no zod, so the
// bundle must have no zod. The cause of the bug: supplies.ts imports moneyOf from records.ts, and records.ts makes zod
// schemas when it loads. Only "sideEffects": false in package.json lets a bundler drop such a module. The control
// bundles the same exports with each module of market kept for its side effects, as with no flag. So it proves that
// the probe sees the bug. The package field overrides treeshake.moduleSideEffects, so the control sets it in resolveId.
const entry = fileURLToPath(new URL("./supplies-entry.ts", import.meta.url));
const source = normalize(fileURLToPath(new URL(".", import.meta.url)));

/** This function gives the browser bundle of a module that imports the given names, and uses each one. */
async function bundleOf(from: string, names: readonly string[], keepModules = false): Promise<string> {
  const id = "\0probe";
  const bundle = await rolldown({
    input: id,
    platform: "browser",
    logLevel: "silent",
    plugins: [{
      name: "probe",
      async resolveId(spec, importer) {
        if (spec === id) return id;
        if (!keepModules) return null;
        const resolved = await this.resolve(spec, importer);
        return resolved !== null && normalize(resolved.id).startsWith(source) ? { ...resolved, moduleSideEffects: true } : resolved;
      },
      load: (spec) => (spec === id ? `import { ${names.join(", ")} } from ${JSON.stringify(from)};\nexport const used = [${names.join(", ")}];\n` : null),
    }],
  });
  try {
    const { output } = await bundle.generate({ format: "esm" });
    return output.map((chunk) => (chunk.type === "chunk" ? chunk.code : "")).join("\n");
  } finally {
    await bundle.close();
  }
}

const hasZod = (code: string): boolean => /\$?Zod[A-Z][A-Za-z]+/.test(code);

describe("the browser bundle of ./supplies", () => {
  it("has no zod for the exports that stack-yields uses", async () => {
    const code = await bundleOf(entry, ["SUPPLY_CATALOG", "foodEnergyPerMass"]);
    expect(code).toContain("foodEnergyPerMass");
    expect(hasZod(code)).toBe(false);
  }, 60_000);

  it("has zod when each module of market is kept for its side effects (the control of the probe)", async () => {
    const code = await bundleOf(entry, ["SUPPLY_CATALOG", "foodEnergyPerMass"], true);
    expect(hasZod(code)).toBe(true);
  }, 60_000);
});
