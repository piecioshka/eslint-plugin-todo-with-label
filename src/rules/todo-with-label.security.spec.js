import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { Linter } from "eslint";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const todoWithLabelRule = require("./todo-with-label");

const tmpRoot = path.join(__dirname, "..", "..", "tmp");
let repoDir;

function git(...args) {
  execFileSync("git", args, { cwd: repoDir, stdio: "ignore" });
}

function lint(filePath, options = []) {
  const linter = new Linter();
  linter.defineRule("todo-with-label/has-valid-pattern", todoWithLabelRule);
  const code = fs.readFileSync(filePath, "utf8");
  return linter.verifyAndFix(
    code,
    {
      parserOptions: { ecmaVersion: 2015 },
      rules: { "todo-with-label/has-valid-pattern": ["error", ...options] },
    },
    { filename: filePath },
  );
}

beforeAll(() => {
  fs.mkdirSync(tmpRoot, { recursive: true });
  repoDir = fs.mkdtempSync(path.join(tmpRoot, "git-blame-"));
  git("init", "--quiet");
  fs.writeFileSync(
    path.join(repoDir, "x;touch PWNED;.js"),
    "// TODO: fix me\n",
  );
  fs.writeFileSync(path.join(repoDir, "with space.js"), "// TODO: fix me\n");
  git("add", ".");
  git(
    "-c",
    "user.name=Jane",
    "-c",
    "user.email=jane@example.com",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "--quiet",
    "-m",
    "init",
  );
});

afterAll(() => {
  fs.rmSync(repoDir, { recursive: true, force: true });
});

describe("git blame", () => {
  test("does not pass the file name through a shell", () => {
    const result = lint(path.join(repoDir, "x;touch PWNED;.js"));
    expect(fs.existsSync(path.join(repoDir, "PWNED"))).toBe(false);
    expect(fs.existsSync(path.join(process.cwd(), "PWNED"))).toBe(false);
    expect(result.output).toBe("// TODO(jane): fix me\n");
  });

  test("reads the author of a file with a space in its name", () => {
    const result = lint(path.join(repoDir, "with space.js"));
    expect(result.output).toBe("// TODO(jane): fix me\n");
  });
});

describe("custom pattern", () => {
  test("reports without crashing and without a fix", () => {
    const result = lint(path.join(repoDir, "with space.js"), [
      { types: ["TODO"], pattern: "^TODO\\((author:@\\w+)\\)\\: (.*)$" },
    ]);
    expect(result.fixed).toBe(false);
    expect(result.messages).toHaveLength(1);
    expect(result.messages[0].message).toContain("doesn't match the pattern");
  });
});
