import Fastify, { type FastifyError, type FastifyServerOptions } from "fastify";

import { AppError } from "@/domain/errors";
import { simulatedProvider } from "@/models/simulated-provider";
import { v1Routes } from "@/routes/v1";
import type { CompletionDependencies } from "@/services/completion-service";

export type AppOptions = Partial<CompletionDependencies> &
  Pick<CompletionDependencies, "store"> & { logger?: FastifyServerOptions["logger"] };

export function buildApp({ logger, store, ...overrides }: AppOptions) {
  const app = Fastify({ logger });

  app.setErrorHandler<FastifyError | AppError>((error, request, reply) => {
    if (error instanceof AppError) {
      const { status, code, message, details } = error;
      return reply.status(status).send({ error: { code, message, ...details } });
    }
    // Erros do próprio Fastify, como JSON quebrado. A mensagem original pode citar o corpo.
    if (error.statusCode && error.statusCode < 500) {
      return reply
        .status(422)
        .send({ error: { code: "VALIDATION_FAILED", message: "Não foi possível ler o corpo do pedido." } });
    }
    // Só o tipo do erro vai para o log: a mensagem pode trazer o conteúdo do pedido.
    request.log.error({ errorName: error.name, errorCode: error.code }, "unexpected error");
    return reply.status(500).send({ error: { code: "INTERNAL_ERROR", message: "Algo deu errado do nosso lado." } });
  });

  app.setNotFoundHandler((_request, reply) =>
    reply.status(404).send({ error: { code: "NOT_FOUND", message: "Rota não encontrada." } }),
  );

  app.get("/health", async () => ({ status: "ok" }));

  app.register(
    v1Routes({
      store,
      provider: simulatedProvider,
      now: () => new Date(),
      modelTimeoutMs: 60_000,
      ...overrides,
    }),
    { prefix: "/v1" },
  );

  return app;
}
