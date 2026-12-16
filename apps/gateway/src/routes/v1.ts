import type { FastifyInstance, FastifyRequest } from "fastify";

import { unauthenticated } from "@/domain/errors";
import { hashApiKey } from "@/repository/api-key";
import type { Identity } from "@/repository/store";
import { parseInput } from "@/routes/parse-input";
import { auditQuery, completionBody, completionHeaders } from "@/routes/schemas";
import { createCompletion, type CompletionDependencies } from "@/services/completion-service";
import { getTeamBudget, listAuditEvents } from "@/services/report-service";

export function v1Routes(dependencies: CompletionDependencies) {
  const { store, now } = dependencies;

  return async (app: FastifyInstance) => {
    const identities = new WeakMap<FastifyRequest, Identity>();
    const identityOf = (request: FastifyRequest) => identities.get(request)!;

    // Antes de ler o corpo, para quem não tem chave não gastar processamento.
    app.addHook("onRequest", async (request) => {
      const [scheme, apiKey] = request.headers.authorization?.split(" ") ?? [];
      const identity = scheme === "Bearer" && apiKey ? await store.findIdentity(hashApiKey(apiKey)) : null;
      if (!identity) throw unauthenticated();
      identities.set(request, identity);
    });

    app.post("/completions", (request) => {
      const headers = parseInput(completionHeaders, request.headers);
      const body = parseInput(completionBody, request.body);
      return createCompletion(dependencies, identityOf(request), body, headers["idempotency-key"] ?? null);
    });

    app.get("/budget", (request) => getTeamBudget(store, identityOf(request), now()));

    app.get("/audit", (request) => {
      const { limit } = parseInput(auditQuery, request.query);
      return listAuditEvents(store, identityOf(request), limit);
    });
  };
}
