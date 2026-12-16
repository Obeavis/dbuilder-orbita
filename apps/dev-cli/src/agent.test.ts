import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { fixAgent } from "@/agent";
import { gitWorkspace } from "@/workspace";

const directories: string[] = [];
afterEach(() => directories.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

function repository(content: string) {
  const directory = mkdtempSync(join(tmpdir(), "orbita-agent-"));
  directories.push(directory);
  const git = (...args: string[]) => execFileSync("git", args, { cwd: directory, encoding: "utf8" });
  const file = join(directory, "a.ts");
  git("init", "-q");
  git("config", "core.autocrlf", "false");
  writeFileSync(file, content);
  git("add", "a.ts");
  return { directory, file, git, read: () => readFileSync(file, "utf8") };
}

// Um Gateway de mentira: aponta as linhas com "bad" e propõe o que o teste mandar.
function gateway(replacement: string | null, findingFile = "a.ts", fixed?: object[]) {
  return vi.fn(async (_url: unknown, init?: RequestInit) => {
    const { task, input } = JSON.parse(init!.body as string) as { task: string; input: string };
    const added = input.split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++"));
    const findings = added.flatMap((l, i) =>
      l.includes("bad") ? [{ file: findingFile, line: i + 1, severity: "low", message: "Problema." }] : [],
    );
    const output = task === "code_review" ? { findings: fixed ?? findings } : { replacement };
    return new Response(
      JSON.stringify({
        model: "orbita-small",
        output: JSON.stringify(output),
        currency: "BRL",
        cost: 0.5,
        budget: { status: "ok", limit: 500, spent: 1 },
        redactions: { cpf: 0, email: 0, secret: 0 },
      }),
    );
  });
}

async function run(directory: string, send: typeof fetch, approve = true, beforeAnswer = () => {}) {
  const lines: string[] = [];
  const confirm = vi.fn(async () => {
    beforeAnswer();
    return approve;
  });
  const code = await fixAgent({
    workspace: gitWorkspace(directory),
    url: "http://gateway.test",
    apiKey: "key",
    write: (line) => lines.push(line),
    confirm,
    send,
  });
  return { code, confirm, output: lines.join("\n") };
}

describe("fixAgent", () => {
  it("applies an approved fix, keeps line endings and stages the file", async () => {
    const repo = repository("ok\r\nbad\r\nfim\r\n");

    const { output } = await run(repo.directory, gateway("good"));

    expect(repo.read()).toBe("ok\r\ngood\r\nfim\r\n");
    expect(repo.git("diff", "--name-only")).toBe("");
    expect(output).toContain("Nenhum problema encontrado.");
    expect(output).toMatch(/3 chamadas, custo total R\$\s1,50/);
  });

  it("removes the line when the fix is empty", async () => {
    const repo = repository("bad\nfim\n");

    await run(repo.directory, gateway(""));

    expect(repo.read()).toBe("fim\n");
  });

  it("changes nothing without a yes", async () => {
    const repo = repository("bad\n");
    const send = gateway("good");

    const { confirm } = await run(repo.directory, send, false);

    expect(confirm).toHaveBeenCalledTimes(1);
    expect(repo.read()).toBe("bad\n");
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("does not touch a file with changes outside the stage", async () => {
    const repo = repository("bad\n");
    writeFileSync(repo.file, "bad\ntrabalho em andamento\n");

    const { confirm, output } = await run(repo.directory, gateway("good"));

    expect(confirm).not.toHaveBeenCalled();
    expect(repo.read()).toBe("bad\ntrabalho em andamento\n");
    expect(output).toContain("mudanças fora do stage");
  });

  it("does not touch a file that is not staged, even if the model names it", async () => {
    const repo = repository("bad\n");
    writeFileSync(join(repo.directory, "outro.ts"), "intacto\n");

    await run(repo.directory, gateway("good", "outro.ts"));

    expect(readFileSync(join(repo.directory, "outro.ts"), "utf8")).toBe("intacto\n");
  });

  it.each(["x = '[SECRET]'", "a\nb"])("refuses the unsafe fix %j", async (replacement) => {
    const repo = repository("bad\n");

    const { confirm } = await run(repo.directory, gateway(replacement));

    expect(confirm).not.toHaveBeenCalled();
    expect(repo.read()).toBe("bad\n");
  });

  it("does not write over a file edited while the person was deciding", async () => {
    const repo = repository("bad\n");

    const { output } = await run(repo.directory, gateway("good"), true, () =>
      writeFileSync(repo.file, "bad\neditado agora\n"),
    );

    expect(repo.read()).toBe("bad\neditado agora\n");
    expect(repo.git("show", ":a.ts")).toBe("bad\n");
    expect(output).toContain("o arquivo mudou");
  });

  it("does not rewrite a file that is not UTF-8", async () => {
    const repo = repository("bad\n");
    const latin1 = Buffer.from("bad\nação\n", "latin1");
    writeFileSync(repo.file, latin1);
    repo.git("add", "a.ts");

    await run(repo.directory, gateway("good"));

    expect(readFileSync(repo.file).equals(latin1)).toBe(true);
  });

  it("never shows a line that also has a serious finding", async () => {
    const repo = repository("bad senha-secreta\n");
    const findings = [
      { file: "a.ts", line: 1, severity: "high", message: "Segredo." },
      { file: "a.ts", line: 1, severity: "medium", message: "Outro." },
    ];

    const { output } = await run(repo.directory, gateway("good", "a.ts", findings), false);

    expect(output).not.toContain("senha-secreta");
  });

  it("asks for at most ten fixes, however many findings there are", async () => {
    const repo = repository("bad\n".repeat(30));
    const send = gateway("good");

    const { output } = await run(repo.directory, send, false);

    expect(send).toHaveBeenCalledTimes(11);
    expect(output).toContain("Limite de 10 correções");
  });

  it("stops after three reviews when the fix does not solve the problem", async () => {
    const repo = repository("bad\n");
    const send = gateway("still bad");

    const { output } = await run(repo.directory, send);

    const tasks = send.mock.calls.map(([, init]) => (JSON.parse(init!.body as string) as { task: string }).task);
    expect(tasks).toEqual(["code_review", "code_fix", "code_review", "code_fix", "code_review"]);
    expect(output).toContain("Limite de revisões atingido");
  });
});
