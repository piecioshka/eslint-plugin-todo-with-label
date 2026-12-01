import { describe, test, expect, beforeAll, afterAll, afterEach } from "vitest";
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

function commitAs(email, file, content) {
  fs.writeFileSync(path.join(repoDir, file), content);
  git("add", file);
  git(
    "-c",
    "user.name=Somebody",
    "-c",
    `user.email=${email}`,
    "-c",
    "commit.gpgsign=false",
    "commit",
    "--quiet",
    "-m",
    file,
  );
}

function lintCode(code, filePath) {
  const linter = new Linter();
  linter.defineRule("todo-with-label/has-valid-pattern", todoWithLabelRule);
  return linter.verifyAndFix(
    code,
    {
      parserOptions: { ecmaVersion: 2015 },
      rules: { "todo-with-label/has-valid-pattern": "error" },
    },
    { filename: filePath },
  );
}

function lintFile(file) {
  const filePath = path.join(repoDir, file);
  return lintCode(fs.readFileSync(filePath, "utf8"), filePath);
}

// Lints a file, writes the fixed output back, and lints it again.
function lintTwice(file) {
  const first = lintFile(file);
  fs.writeFileSync(path.join(repoDir, file), first.output);
  const second = lintFile(file);
  return { first, second };
}

const originalEnv = { ...process.env };

beforeAll(() => {
  fs.mkdirSync(tmpRoot, { recursive: true });
  repoDir = fs.mkdtempSync(path.join(tmpRoot, "git-label-"));
  git("init", "--quiet");
  commitAs("jan.kowalski@example.com", "dot.js", "// TODO: fix me\n");
  commitAs("anna-nowak@example.com", "dash.js", "// FIXME: fix me\n");
  commitAs("jan+tag@example.com", "plus.js", "// TODO: fix me\n");
  commitAs(
    "jan.kowalski@example.com",
    "block.js",
    "/*\n * TODO: one\n * NOTE: two\n */\n",
  );
  commitAs("jan.kowalski@example.com", "uncommitted.js", "const a = 1;\n");
});

afterEach(() => {
  process.env = { ...originalEnv };
});

afterAll(() => {
  fs.rmSync(repoDir, { recursive: true, force: true });
});

describe("label taken from the commit author", () => {
  test("keeps a dot in the login and the fix is accepted", () => {
    const { first, second } = lintTwice("dot.js");
    expect(first.output).toBe("// TODO(jan.kowalski): fix me\n");
    expect(first.messages).toHaveLength(0);
    expect(second.fixed).toBe(false);
    expect(second.messages).toHaveLength(0);
  });

  test("keeps a dash in the login and the fix is accepted", () => {
    const { first, second } = lintTwice("dash.js");
    expect(first.output).toBe("// FIXME(anna-nowak): fix me\n");
    expect(second.fixed).toBe(false);
    expect(second.messages).toHaveLength(0);
  });

  test("replaces characters the label pattern does not accept", () => {
    const { first, second } = lintTwice("plus.js");
    expect(first.output).toBe("// TODO(jan_tag): fix me\n");
    expect(second.fixed).toBe(false);
    expect(second.messages).toHaveLength(0);
  });

  test("fixes every line of a multiline block once", () => {
    const { first, second } = lintTwice("block.js");
    expect(first.output).toBe(
      "/*\n * TODO(jan.kowalski): one\n * NOTE(jan.kowalski): two\n */\n",
    );
    expect(second.fixed).toBe(false);
    expect(second.messages).toHaveLength(0);
  });
});

describe("uncommitted lines", () => {
  test("use the login from the local git config", () => {
    git("config", "user.email", "ann.smith@example.com");
    const filePath = path.join(repoDir, "uncommitted.js");
    const code = "const a = 1;\n// TODO: fix me\n";
    fs.writeFileSync(filePath, code);

    const first = lintCode(code, filePath);
    expect(first.output).toBe("const a = 1;\n// TODO(ann.smith): fix me\n");
    expect(first.output).not.toContain("not.committed.yet");
    const second = lintCode(first.output, filePath);
    expect(second.fixed).toBe(false);
    expect(second.messages).toHaveLength(0);
  });

  test("are reported without a fix when git has no user.email", () => {
    git("config", "--unset", "user.email");
    process.env.GIT_CONFIG_GLOBAL = path.join(repoDir, "missing-global");
    process.env.GIT_CONFIG_NOSYSTEM = "1";
    const filePath = path.join(repoDir, "uncommitted.js");
    const code = "const a = 1;\n// TODO: fix me\n";
    fs.writeFileSync(filePath, code);

    const result = lintCode(code, filePath);
    expect(result.fixed).toBe(false);
    expect(result.output).toBe(code);
    expect(result.messages).toHaveLength(1);
  });
});
