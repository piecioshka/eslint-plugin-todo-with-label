import { describe, test, expect } from "vitest";
import { FlatESLint } from "eslint/use-at-your-own-risk";

const plugin = require("./index");
const pkg = require("../package.json");

describe("plugin", () => {
  test("exposes meta for flat config", () => {
    expect(plugin.meta).toEqual({ name: pkg.name, version: pkg.version });
  });

  test("configs.recommended works as a flat config", async () => {
    const eslint = new FlatESLint({
      overrideConfigFile: true,
      overrideConfig: [plugin.configs.recommended],
    });
    const [result] = await eslint.lintText("// TODO: fix me\n");
    expect(result.messages).toHaveLength(1);
    expect(result.messages[0].ruleId).toBe("todo-with-label/has-valid-pattern");
  });
});
