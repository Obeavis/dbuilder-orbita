# Órbita

Gateway de modelos de IA com governança por cliente. A especificação em `docs/spec.md` vem antes do código: mudou o comportamento, muda o documento primeiro.

## Comandos

- `pnpm dev`: sobe o Gateway com recarga automática
- `pnpm typecheck`, `pnpm lint`, `pnpm test:run`, `pnpm build`: rodar os quatro antes de concluir
- `docker compose up -d --build`: sobe Postgres e Gateway

## Regras

- Camadas: routes -> services -> domain -> repository. O domínio não conhece Fastify nem banco.
- Imports pelo alias `@/`, nunca com `../`.
- Código em inglês. Comentários em português, poucos, só para explicar um porquê.
- Tudo o que a pessoa lê (telas, CLI, mensagens de erro, documentos) é em português.
- Commits e PRs em português, com prefixos do Conventional Commits.
- O cliente (tenant) vem sempre da chave de API, nunca do corpo do pedido.
- Dinheiro é inteiro, em milionésimos da moeda.
- Logs não registram o conteúdo dos pedidos.
