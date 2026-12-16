# Órbita

Um Gateway único para modelos de IA, com governança por cliente, e dois assistentes construídos sobre ele: Office e Dev.

**Situação atual:** as regras de roteamento, custo, orçamento e mascaramento estão prontas e testadas. O banco já existe, com isolamento entre clientes por RLS. Falta ligar tudo à API, que só responde em `/health`.

- [Especificação](docs/spec.md)

## Como rodar

É preciso ter o Docker Desktop aberto. Para subir tudo:

```powershell
docker compose up -d --build
curl.exe http://localhost:3333/health
```

Para desligar: `docker compose down`. Para recomeçar com o banco zerado: `docker compose down -v`.

## Desenvolvimento

É preciso ter o Node 24. O pnpm vem pelo `corepack`.

```powershell
corepack enable
pnpm install
docker compose up -d db
pnpm db:setup
pnpm dev
```

O `pnpm dev` usa a porta 3333. Se o container do Gateway estiver no ar, pare antes com `docker compose stop gateway`.

| Comando | O que faz |
|---|---|
| `pnpm typecheck` | confere os tipos |
| `pnpm lint` | roda o ESLint |
| `pnpm test:run` | roda os testes |
| `pnpm build` | gera o JavaScript |
| `pnpm db:setup` | aplica as migrações e cria os dados de exemplo |
| `pnpm test:integration` | testa no Postgres, em um banco separado (`orbita_test`) |

O CI roda essas verificações em todo PR e na `main`, além de subir o projeto com o Docker Compose.

## Dados de exemplo

| Chave de API | Usuário | Cliente e equipe | Papel |
|---|---|---|---|
| `orbita-demo-ana` | Ana | Acme, Engineering | admin |
| `orbita-demo-bruno` | Bruno | Acme, Engineering | member |
| `orbita-demo-carla` | Carla | Acme, Marketing (quase no limite) | member |
| `orbita-demo-diego` | Diego | Globex, Operations | admin |
| `orbita-demo-revogada` | Bruno | chave revogada, deve ser recusada | |

São chaves de demonstração. A API ainda não as usa.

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
