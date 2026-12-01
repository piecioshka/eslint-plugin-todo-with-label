# eslint-plugin-todo-with-label

[![node version](https://img.shields.io/node/v/eslint-plugin-todo-with-label.svg)](https://www.npmjs.com/package/eslint-plugin-todo-with-label)
[![npm version](https://badge.fury.io/js/eslint-plugin-todo-with-label.svg)](https://badge.fury.io/js/eslint-plugin-todo-with-label)
[![downloads count](https://img.shields.io/npm/dt/eslint-plugin-todo-with-label.svg)](https://www.npmjs.com/package/eslint-plugin-todo-with-label)
[![size](https://packagephobia.com/badge?p=eslint-plugin-todo-with-label)](https://packagephobia.com/result?p=eslint-plugin-todo-with-label)
[![license](https://img.shields.io/npm/l/eslint-plugin-todo-with-label.svg)](https://piecioshka.mit-license.org)
[![github-ci](https://github.com/piecioshka/eslint-plugin-todo-with-label/actions/workflows/ci.yml/badge.svg)](https://github.com/piecioshka/eslint-plugin-todo-with-label/actions/workflows/ci.yml)

🔨 ESLint plugin supports TODO comments with a label in parentheses

> Give a ⭐️ if this project helped you!

## Motivation

![](assets/screenshot.png)

When working with code, many times there will be a situation of creating a TODO
in the code to indicate that you need to perform some action here, such as writing an error handler.
In such situations, the creation of a TODO is understandable. On the other hand,
it often happens that such a comment in the code is for a long time.
Then people reading such code, who would like to solve the TODO comment,
lack information about the author, so that they can turn to him for more details.

If we use this plugin, we will force everyone creating a TODO comment to define the author in parentheses.
This way, we will always have a point of contact for the person we can ask for help.

## Features

- ✅ Validate format of TODOs in comments _(default valid format is `TODO(label): any text here`)_
- ✅ Supports passing a custom pattern and types
- ✅ Supports 8 comment types _(by default)_: `TODO`, `NOTE`, `COMMENT`, `FIXME`, `BUG`, `HACK`, `INFO`, `XXX`
- ✅ Supports line (`//`), block (`/* */`), and multiline (JSDoc-style) comments [[#7](https://github.com/piecioshka/eslint-plugin-todo-with-label/pull/7)]
- ✅ Autofix with `--fix` [[#2](https://github.com/piecioshka/eslint-plugin-todo-with-label/pull/2)]

## Usage

Installation:

```bash
npm install -D eslint eslint-plugin-todo-with-label
```

Flat config (`eslint.config.js`, ESLint 9 and 10):

```javascript
const todoWithLabel = require("eslint-plugin-todo-with-label");

module.exports = [
  // ...
  todoWithLabel.configs.recommended,
];
```

Or register the plugin and configure the rule yourself:

```javascript
const todoWithLabel = require("eslint-plugin-todo-with-label");

module.exports = [
  {
    plugins: { "todo-with-label": todoWithLabel },
    rules: {
      "todo-with-label/has-valid-pattern": "error",
    },
  },
];
```

Legacy config (`.eslintrc.js`, ESLint 8 and older):

```javascript
module.exports = {
  // ...
  plugins: ["todo-with-label"],
  rules: {
    "todo-with-label/has-valid-pattern": "error",
  },
  // ...
};
```

or `extends: ["plugin:todo-with-label/legacy-recommended"]`.

## Autofix

`eslint --fix` adds a label taken from the author of the line in `git blame`
(the part of the e-mail before `@`):

- `jan.kowalski@example.com` → `TODO(jan.kowalski): ...`
- characters other than letters, digits, `_`, `.` and `-` are replaced with
  `_` (`jan+tag@example.com` → `TODO(jan_tag): ...`)
- lines that are not committed yet get the label from `git config user.email`;
  when it is not set, the problem is reported without an autofix
- files outside a git repository get the label `unknown`

## Options

The optional configuration for rule `todo-with-label/has-valid-pattern`:

## Option: `types`

Default value: `["TODO", "NOTE", "COMMENT", "FIXME", "BUG", "HACK", "INFO", "XXX"]`

- **valid**: `TODO(label): any text here`
- **valid**: `NOTE(label): any text here`
- **valid**: `COMMENT(label): any text here`
- etc.

Example values:

- `["TODO"]`
  - **valid**: `TODO(label): any text here`
  - **invalid**: `NOTE(label): any text here`
- `["FOO", "BAR", "BAZ"]`
  - **valid**: `FOO(label): any text here`
  - **valid**: `BAR(label): any text here`
  - **valid**: `BAZ(label): any text here`
  - **invalid**: `TODO(label): any text here`
  - **invalid**: `NOTE(label): any text here`

## Option: `pattern`

Default value (built from `types`):
`^(TODO|NOTE|COMMENT|FIXME|BUG|HACK|INFO|XXX)\\((\\w[\\w.-]*)\\)\\s*\\:\\s+(.*)$`

The label starts with a letter, digit or `_` and may contain dots and dashes.

- **valid**: `TODO(label): any text here`
- **valid**: `TODO(jan.kowalski): any text here`
- **invalid**: `TODO: any text here`
- **invalid**: `TODO - any text here`

Example values:

- `^TODO: (.*)$`
  - **valid**: `TODO: any text here`
- `^TODO\\((\\w+)\\)$`
  - **valid**: `TODO(label)`
- `^TODO\\((author:@\\w+)\\)\\: (.*)$`
  - **valid**: `TODO(author:@login): any text here`

⚠️ **WARNING**: When you pass a pattern, it should be a string with _escaped_ backslashes.

⚠️ **WARNING 2**: When you pass a pattern, comments that don't match it are reported without an autofix (`--fix` leaves them unchanged).

## Examples

```js
module.exports = {
  // ...
  plugins: ["todo-with-label"],
  rules: {
    "todo-with-label/has-valid-pattern": [
      "error",
      {
        types: ["TODO"],
        pattern: "^TODO\\((author:@\\w+)\\)\\: (.*)$",
      },
    ],
  },
};
```

## Supported comment styles

The rule validates TODOs in line, block, and multiline comments:

```js
// TODO(label): line comment

/* TODO(label): block comment */

/*
 * TODO(label): multiline comment
 * FIXME(label): each line is validated independently
 */
```

Autofix (`--fix`) preserves the comment style, including the leading
asterisks and indentation of multiline blocks.

## Related

- [eslint-config-piecioshka](https://github.com/piecioshka/eslint-config-piecioshka)
- [export-eslint-config](https://github.com/piecioshka/export-eslint-config)

## License

[The MIT License](https://piecioshka.mit-license.org) @ 2026
