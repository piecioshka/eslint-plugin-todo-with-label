const { name, version } = require("../package.json");

const plugin = {
  meta: { name, version },
  rules: {
    "has-valid-pattern": require("./rules/todo-with-label"),
  },
  configs: {},
};

const recommendedRules = {
  "todo-with-label/has-valid-pattern": "error",
};

// Flat config (`eslint.config.js`, ESLint 9+ and 8.57 with flat config).
plugin.configs.recommended = {
  name: "todo-with-label/recommended",
  plugins: { "todo-with-label": plugin },
  rules: recommendedRules,
};

// Legacy config (`.eslintrc.*`).
plugin.configs["legacy-recommended"] = {
  plugins: ["todo-with-label"],
  rules: recommendedRules,
};

module.exports = plugin;
