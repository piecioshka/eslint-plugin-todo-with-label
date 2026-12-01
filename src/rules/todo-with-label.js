const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const debug = require("debug");

const console = {
  log: debug("eslint:plugins:todo-with-label:log"),
};

const DEFAULT_AUTHOR_EMAIL = "unknown@unknown.com";
const DEFAULT_LABEL = "unknown";

// A label starts with a word character and may contain dots and dashes,
// so logins taken from e-mails (e.g. `jan.kowalski`) are accepted.
const LABEL_PATTERN = "\\w[\\w.-]*";
const LABEL_REGEXP = new RegExp(`^${LABEL_PATTERN}$`);

// `git blame` reports lines that are not committed yet with this commit.
const UNCOMMITTED_COMMIT = "0".repeat(40);

const DEFAULT_TYPES = [
  "TODO",
  "NOTE",
  "COMMENT",
  "FIXME",
  "BUG",
  "HACK",
  "INFO",
  "XXX",
];

function clearText(text) {
  const textWithoutPrefix = /^[\s:-]*(.*)$/;
  const matched = text.match(textWithoutPrefix);
  return matched ? matched[1] : text;
}

// Strips leading whitespace and an optional JSDoc-style asterisk from a
// single line of a block comment. Returns the cleaned content along with
// the length of the removed prefix (needed to compute fix ranges).
function stripBlockLinePrefix(rawLine) {
  const match = rawLine.match(/^(\s*\*?\s?)(.*)$/);
  const prefix = match ? match[1] : "";
  const content = match ? match[2] : rawLine;
  return { prefix, content };
}

// Maps every line of `git blame --porcelain` output to its author's email.
// Lines that are not committed yet are mapped to `null`.
function parseBlameAuthors(blameOutput) {
  const emailsByCommit = new Map();
  const emailsByLine = new Map();
  let currentCommit = null;
  let currentLine = null;

  blameOutput.split("\n").forEach((row) => {
    const header = row.match(/^([0-9a-f]{40}) \d+ (\d+)/);
    if (header) {
      currentCommit = header[1];
      currentLine = Number(header[2]);
      return;
    }
    const mail = row.match(/^author-mail <([^>]*)>/);
    if (mail) {
      emailsByCommit.set(currentCommit, mail[1]);
      return;
    }
    if (row.startsWith("\t") && emailsByCommit.has(currentCommit)) {
      const email =
        currentCommit === UNCOMMITTED_COMMIT
          ? null
          : emailsByCommit.get(currentCommit);
      emailsByLine.set(currentLine, email);
    }
  });

  return emailsByLine;
}

// Builds a label from the local part of an e-mail. Characters that the
// default label pattern does not accept are replaced with `_`, so the
// autofix output is always valid and a second `--fix` pass changes nothing.
function labelFromEmail(email) {
  const localPart = email.split("@")[0];
  const label = localPart.replace(/[^\w.-]+/g, "_").replace(/^[.-]+/, "");
  return LABEL_REGEXP.test(label) ? label : DEFAULT_LABEL;
}

// Reads `user.email` from git config (the author of uncommitted lines).
// Returns `null` when it is not set.
function readLocalUserEmail(filePath) {
  try {
    const email = execFileSync("git", ["config", "user.email"], {
      cwd: path.dirname(filePath),
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return email || null;
  } catch (error) {
    return null;
  }
}

// Runs `git blame` once for the whole file. Arguments go straight to `git`
// (no shell), so the file name can never be interpreted as a command.
function readBlameAuthors(filePath) {
  try {
    if (!fs.existsSync(filePath)) {
      return new Map();
    }
    const blameOutput = execFileSync(
      "git",
      ["blame", "--porcelain", "--", path.basename(filePath)],
      {
        cwd: path.dirname(filePath),
        encoding: "utf-8",
        stdio: ["ignore", "pipe", "ignore"],
      },
    );
    return parseBlameAuthors(blameOutput);
  } catch (error) {
    return new Map();
  }
}

/** @type {import('eslint').Rule.RuleModule} */
module.exports = {
  meta: {
    type: "layout",
    fixable: "code",
    docs: {
      description: "Supports TODO comments with a label in parentheses",
      recommended: true,
    },
    messages: {
      "without-label": "'{{ text }}' should have a label",
      "invalid-pattern": "'{{ text }}' doesn't match the pattern {{ pattern }}",
    },
    schema: [
      {
        type: "object",
        properties: {
          types: { type: "array", items: { type: "string" } },
          pattern: { type: "string" },
        },
        additionalProperties: false,
      },
    ],
  },

  create(context) {
    const { options } = context;
    const sourceCode = context.sourceCode ?? context.getSourceCode();
    const passedTypes = options[0]?.types;
    const passedPattern = options[0]?.pattern?.trim();

    const usedTypes = (passedTypes || DEFAULT_TYPES).join("|");
    const STARTS_WITH_TYPE_PATTERN = new RegExp(`^(${usedTypes})\\b(.*)$`);
    const defaultPattern = `^(${usedTypes})\\((${LABEL_PATTERN})\\)\\s*\\:\\s+(.*)$`;

    const [messageId, validPattern] = passedPattern
      ? ["invalid-pattern", new RegExp(passedPattern)]
      : ["without-label", new RegExp(defaultPattern)];

    // `context.filename` exists since ESLint 8.40, `getFilename()` was
    // removed in ESLint 10.
    const filename = context.filename ?? context.getFilename();

    let blameAuthors = null;
    let localUserEmail;

    // Blame is read lazily and only once per linted file. Uncommitted lines
    // belong to the local git user; `null` means the author is unknown and
    // the problem is reported without an autofix.
    function getAuthorEmail(line) {
      if (!blameAuthors) {
        blameAuthors = readBlameAuthors(filename);
      }
      if (!blameAuthors.has(line)) {
        return DEFAULT_AUTHOR_EMAIL;
      }
      const email = blameAuthors.get(line);
      if (email !== null) {
        return email;
      }
      if (localUserEmail === undefined) {
        localUserEmail = readLocalUserEmail(filename);
      }
      return localUserEmail;
    }

    function buildFixedComment(line, text) {
      const email = getAuthorEmail(line);
      if (!email) {
        return null;
      }
      const label = labelFromEmail(email);
      const [, type, rest] = text.match(STARTS_WITH_TYPE_PATTERN);
      return `${type}(${label}): ${clearText(rest)}`;
    }

    // Validates a single TODO-like text and reports it when invalid.
    // `loc` is the location to report on; `buildFix` receives the fixer and
    // the rebuilt comment text and returns the actual fix.
    function validate(text, line, loc, buildFix) {
      if (!STARTS_WITH_TYPE_PATTERN.test(text)) {
        return;
      }

      if (!validPattern.test(text)) {
        console.log("❌", text);
        const report = {
          loc,
          messageId,
          data: { text, pattern: String(validPattern) },
        };
        // A custom `pattern` has no known shape to rebuild, so the problem is
        // reported without an autofix (instead of crashing the whole lint).
        if (!passedPattern) {
          report.fix = (fixer) => {
            const fixedComment = buildFixedComment(line, text);
            return fixedComment ? buildFix(fixer, fixedComment) : null;
          };
        }
        context.report(report);
      } else {
        console.log("✅", text);
      }
    }

    function processLineComment(comment) {
      const text = comment.value.trim();
      const line = comment.loc.start.line;
      validate(text, line, comment.loc, (fixer, fixedComment) =>
        fixer.replaceText(comment, `// ${fixedComment}`),
      );
    }

    function processSingleLineBlockComment(comment) {
      const text = comment.value.trim();
      const line = comment.loc.start.line;
      validate(text, line, comment.loc, (fixer, fixedComment) =>
        fixer.replaceText(comment, `/* ${fixedComment} */`),
      );
    }

    function processMultiLineBlockComment(comment) {
      // `comment.value` is the block's inner text (without `/*` and `*/`).
      // Each line is validated independently after its prefix (indentation
      // and an optional `*`) is stripped, so JSDoc-style blocks work.
      const lines = comment.value.split("\n");
      // Offset of the first inner character within the full source:
      // skip `/*` (2 chars) past the comment's start.
      let offset = comment.range[0] + 2;

      lines.forEach((rawLine, index) => {
        const { prefix, content } = stripBlockLinePrefix(rawLine);
        const text = content.trim();
        const line = comment.loc.start.line + index;
        const contentStart = offset + prefix.length;
        const loc = {
          start: { line, column: prefix.length },
          end: { line, column: rawLine.length },
        };

        validate(text, line, loc, (fixer, fixedComment) =>
          fixer.replaceTextRange(
            [contentStart, contentStart + content.length],
            fixedComment,
          ),
        );

        // Advance past this line and the `\n` that separated it.
        offset += rawLine.length + 1;
      });
    }

    function processComment(comment) {
      if (comment.type === "Line") {
        processLineComment(comment);
      } else if (comment.loc.start.line === comment.loc.end.line) {
        processSingleLineBlockComment(comment);
      } else {
        processMultiLineBlockComment(comment);
      }
    }

    return {
      Program() {
        const comments = sourceCode.getAllComments();
        comments.forEach(processComment);
      },
    };
  },
};
