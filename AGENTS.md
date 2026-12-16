# Órbita

Gateway de modelos de IA com governança por cliente. A especificação em `docs/spec.md` vem antes do código: mudou o comportamento, muda o documento primeiro.

## Comandos

- `pnpm dev`: sobe o Gateway com recarga automática
- `pnpm typecheck`, `pnpm lint`, `pnpm test:run`, `pnpm build`: rodar os quatro antes de concluir
- `pnpm db:setup`: aplica migrações e dados de exemplo (precisa do Postgres no ar)
- `pnpm test:integration`: testes no Postgres, quando mexer em repositório ou migração
- `pnpm review`: revisa o que está no stage, com o Gateway no ar e `ORBITA_API_KEY` definida
- `pnpm review --fix`: agente que propõe correções e pergunta antes de cada uma
- `pnpm evals`: avaliação contra o Gateway no ar, quando mexer em roteamento, mascaramento ou modelos
- `docker compose up -d --build`: sobe Postgres e Gateway

## Regras

- Camadas: routes -> services -> domain -> repository. O domínio não conhece Fastify nem banco.
- Imports pelo alias `@/`, nunca com `../`.
- Código em inglês. Comentários em português, poucos, só para explicar um porquê.
- Tudo o que a pessoa lê (telas, CLI, mensagens de erro, documentos) é em português.
- Commits e PRs em português, com prefixos do Conventional Commits.
- Tabela nova com dados de cliente leva política de RLS na migração. Migração já aplicada não se edita.
- O cliente (tenant) vem sempre da chave de API, nunca do corpo do pedido.
- Dinheiro é inteiro, em milionésimos da moeda.
- Logs não registram o conteúdo dos pedidos.
