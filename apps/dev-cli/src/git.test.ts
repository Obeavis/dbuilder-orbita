import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { readStagedDiff } from "@/git";

const directory = mkdtempSync(join(tmpdir(), "orbita-"));
const git = (...args: string[]) => execFileSync("git", args, { cwd: directory, stdio: "ignore" });
const write = (name: string, content: string) => writeFileSync(join(directory, name), content);

afterAll(() => rmSync(directory, { recursive: true, force: true }));

describe("readStagedDiff", () => {
  it("reads only what is staged, without lock files, whatever the user's git config", () => {
    git("init");
    git("config", "diff.noprefix", "true");
    write("ação.ts", "const staged = 1;\n");
    write("pnpm-lock.yaml", "lockfileVersion: 9\n");
    git("add", ".");
    write("outro.ts", "const notStaged = 1;\n");

    const diff = readStagedDiff(directory);

    expect(diff).toContain("+++ b/ação.ts");
    expect(diff).toContain("+const staged = 1;");
    expect(diff).not.toContain("lockfileVersion");
    expect(diff).not.toContain("notStaged");
  });
});
