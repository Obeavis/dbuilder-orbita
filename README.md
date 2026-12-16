# Órbita

Um Gateway único para modelos de IA, com governança por cliente, e dois assistentes construídos sobre ele: Office e Dev.

**Situação atual:** as regras de roteamento, custo, orçamento e mascaramento estão prontas e testadas. Elas ainda não estão ligadas à API, que só responde em `/health`.

- [Especificação](docs/spec.md)

## Como rodar

É preciso ter o Docker Desktop aberto. Para subir tudo:

```powershell
docker compose up -d --build
curl.exe http://localhost:3333/health
```

Para desligar: `docker compose down`.

## Desenvolvimento

É preciso ter o Node 24. O pnpm vem pelo `corepack`.

```powershell
corepack enable
pnpm install
docker compose up -d db
pnpm dev
```

O `pnpm dev` usa a porta 3333. Se o container do Gateway estiver no ar, pare antes com `docker compose stop gateway`.

| Comando | O que faz |
|---|---|
| `pnpm typecheck` | confere os tipos |
| `pnpm lint` | roda o ESLint |
| `pnpm test:run` | roda os testes |
| `pnpm build` | gera o JavaScript |

## Arquitetura planejada

```mermaid
flowchart LR
  office[Office, aplicação web] --> gateway
  cli[Dev, linha de comando] --> gateway
  gateway[API do Gateway] --> db[(Postgres)]
  gateway --> small[Modelo pequeno, simulado]
  gateway --> large[Modelo grande, simulado]
```

## Limitações para produção

Os modelos são simulados, a identidade vem de dados de exemplo e só são mascarados CPF, e-mail e os formatos mais comuns de segredo.
