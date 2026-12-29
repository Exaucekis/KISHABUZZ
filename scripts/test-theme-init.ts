import assert from "node:assert/strict";
import vm from "node:vm";
import { THEME_INIT_SCRIPT } from "../src/lib/theme";

function run(pathname: string, stored: string | null | Error) {
  const classes = new Set(["dark"]);
  let theme = "dark";
  vm.runInNewContext(THEME_INIT_SCRIPT, {
    location: { pathname },
    localStorage: {
      getItem(key: string) {
        assert.equal(key, "kb-theme");
        if (stored instanceof Error) throw stored;
        return stored;
      },
    },
    document: {
      documentElement: {
        setAttribute: (_name: string, value: string) => (theme = value),
        classList: {
          add: (name: string) => classes.add(name),
          remove: (name: string) => classes.delete(name),
        },
      },
    },
  });
  return `${theme}/${[...classes].join(" ")}`;
}

assert.equal(run("/", "light"), "light/light");
assert.equal(run("/administration", "light"), "light/light");
assert.equal(run("/", "dark"), "dark/dark");
assert.equal(run("/", null), "dark/dark");
assert.equal(run("/", new Error("stockage bloqué")), "dark/dark");
assert.equal(run("/admin", "light"), "dark/dark");
assert.equal(run("/admin/articles", "light"), "dark/dark");

console.log("theme init tests: ok");
