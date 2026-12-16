# Órbita

Um Gateway único para modelos de IA, com governança por cliente, e dois assistentes construídos sobre ele: Office e Dev.

**Situação atual:** o Gateway funciona de ponta a ponta (autenticação, roteamento, orçamento, mascaramento e auditoria) e há um protótipo de cada assistente. Os dois modelos são simulados: não é preciso chave de nenhum provedor.

| Entrega do desafio | Onde está |
|---|---|
| 1. Especificação, escrita antes do código | [docs/spec.md](docs/spec.md) |
| 2. Código, testes e avaliação | [Gateway](apps/gateway/src) (testes ao lado de cada arquivo) e [casos de avaliação](apps/gateway/evals/cases.json) |
| 3. Fluxo, diagrama e protótipo de cada assistente | [Office](docs/fluxo-office.md) (tela em [apps/office](apps/office)) e [Dev](docs/fluxo-dev.md) (linha de comando em [apps/dev-cli](apps/dev-cli)) |
| 4. Arquitetura | [docs/arquitetura.md](docs/arquitetura.md) |
| 5. Roadmap | [docs/roadmap.md](docs/roadmap.md) |
| 6. Registro de uso de IA | [docs/uso-de-ia.md](docs/uso-de-ia.md) |
| 7. Como rodar | [Como rodar](#como-rodar) |

Dentro da arquitetura:

- [O que é compartilhado e o que é de cada assistente](docs/arquitetura.md#o-que-é-compartilhado-e-o-que-é-de-cada-assistente)
- [Decisões e o que se perde com cada uma](docs/arquitetura.md#decisões-e-o-que-se-perde-com-cada-uma)
- [O que ficou simples de propósito](docs/arquitetura.md#o-que-ficou-simples-de-propósito) (arquitetura mínima)
- [De 1 para 20 clientes](docs/arquitetura.md#de-1-para-20-clientes), com os sinais para evoluir

## Como rodar

É preciso ter o Docker Desktop aberto. Para subir tudo:

```powershell
docker compose up -d --build
```

Depois abra o Office em http://localhost:3000. O Gateway responde em http://localhost:3333.

### Se uma porta já estiver em uso

As portas padrão são 3000 (Office), 3333 (Gateway) e 5432 (Postgres). Para trocar, defina as variáveis antes de subir, só com as que precisar:

```powershell
$env:OFFICE_PORT = "3100"
$env:GATEWAY_PORT = "3433"
$env:POSTGRES_PORT = "5533"
docker compose up -d --build
```

Se trocar a porta do Gateway, a CLI precisa do novo endereço: `$env:ORBITA_URL = "http://127.0.0.1:3433"` (nos evals, `GATEWAY_URL`).

Para desligar: `docker compose down`. Para recomeçar com o banco zerado: `docker compose down -v`.

## O que o Gateway faz e como ver

Com os containers no ar e um banco recém-criado:

| Requisito | Como ver | Teste |
|---|---|---|
| Dois clientes isolados | faça um pedido como Ana (Acme) e consulte a auditoria como Diego (Globex): ele não aparece. O Postgres também separa os dados por [RLS](apps/gateway/prisma/migrations/20261216000001_row_level_security/migration.sql) | [API](apps/gateway/src/app.integration.test.ts) e [banco](apps/gateway/src/repository/prisma-store.integration.test.ts) |
| Roteamento por custo e complexidade | a resposta diz o modelo usado e o motivo. Texto curto vai para o pequeno; texto longo ou revisão de código vai para o grande ([regra](docs/spec.md#4-roteamento-e-custo)) | [roteamento](apps/gateway/src/domain/routing.test.ts) |
| Orçamento mensal por equipe, com aviso e bloqueio | no Office, entre como Carla e gere as ações várias vezes: o 1º pedido já avisa e o 5º é bloqueado | [orçamento](apps/gateway/src/services/completion-service.test.ts) |
| Auditoria de quem pediu o quê, quando, com qual modelo e a que custo | `GET /v1/audit` com a chave da Ana, que é admin ([exemplo](#usando-a-api)) | [API](apps/gateway/src/app.test.ts) |
| CPF e e-mail mascarados antes do modelo | no Office, cole uma nota com um CPF e um e-mail: a tela avisa quantos dados foram protegidos | [mascaramento](apps/gateway/src/domain/masking.test.ts) |

Para voltar ao estado inicial: `docker compose down -v` e suba de novo.

## Órbita Office

Cole as anotações de uma reunião e receba as ações, com responsável e prazo ([o fluxo](docs/fluxo-office.md)). Por que este fluxo: toda área tem reunião, e as notas costumam ter dados pessoais, o que põe o mascaramento à prova. Em "Entrar como", a Carla mostra o aviso e o bloqueio de orçamento, e o Diego é de outro cliente.

A marca e o visual da DB Server foram usados apenas nesta avaliação.

## Órbita Dev

Por que este fluxo: revisar o que vai ser commitado acontece todo dia e pega o problema antes de ele virar histórico.

Revisa o que está no stage antes do commit ([o fluxo](docs/fluxo-dev.md)). Precisa das dependências instaladas (`corepack enable` e `pnpm install`, de [Desenvolvimento](#desenvolvimento)) e do Gateway no ar:

```powershell
$env:ORBITA_API_KEY = "orbita-demo-ana"
git add <arquivos>
pnpm review
```

Com `pnpm review --fix`, um agente propõe a correção de cada achado e só aplica depois de um "s".

Para usar em outro repositório, gere o arquivo com `pnpm build` e rode `node <caminho>\apps\dev-cli\dist\orbita-review.js` dentro dele.

## Dados de exemplo

| Chave de API | Usuário | Cliente e equipe | Papel |
|---|---|---|---|
| `orbita-demo-ana` | Ana | Acme, Engineering | admin |
| `orbita-demo-bruno` | Bruno | Acme, Engineering | member |
| `orbita-demo-carla` | Carla | Acme, Marketing (quase no limite) | member |
| `orbita-demo-diego` | Diego | Globex, Operations | admin |
| `orbita-demo-revogada` | Bruno | chave revogada, deve ser recusada | |

São chaves de demonstração.

## Usando a API

```powershell
$ana = @{ Authorization = "Bearer orbita-demo-ana" }
$pedido = @{ task = "meeting_actions"; input = "Ana vai enviar o relatório até 18/12/2026." } | ConvertTo-Json

Invoke-RestMethod http://localhost:3333/v1/completions -Method Post -Headers $ana -ContentType "application/json; charset=utf-8" -Body $pedido
Invoke-RestMethod http://localhost:3333/v1/budget -Headers $ana
Invoke-RestMethod "http://localhost:3333/v1/audit?limit=5" -Headers $ana
```

## Desenvolvimento

É preciso ter o Node 24. O pnpm vem pelo `corepack`.

```powershell
corepack enable
pnpm install
docker compose up -d db
pnpm db:setup
pnpm dev
```

O `pnpm dev` usa as portas 3000 e 3333. Se os containers do Office e do Gateway estiverem no ar, pare antes com `docker compose stop office gateway`.

| Comando | O que faz |
|---|---|
| `pnpm typecheck` | confere os tipos |
| `pnpm lint` | roda o ESLint |
| `pnpm test:run` | roda os testes |
| `pnpm build` | gera o JavaScript |
| `pnpm evals` | roda os casos de avaliação contra o Gateway no ar |
| `pnpm db:setup` | aplica as migrações e cria os dados de exemplo |
| `pnpm test:integration` | testa no Postgres, em um banco separado (`orbita_test`) |
| `pnpm --filter @orbita/office e2e` | testa o Office num navegador (Cypress), com os containers no ar |

O CI roda essas verificações em todo PR e na `main`, além de subir o projeto com o Docker Compose e rodar o teste do Office no navegador. Se o Office estiver em outra porta, defina `CYPRESS_BASE_URL`.

Os evals têm casos obrigatórios (roteamento, dados sensíveis e correção de código) e de qualidade (Office e Dev), que recebem uma nota. Alguns são difíceis de propósito, e o simulador erra neles.

## Arquitetura

```mermaid
flowchart LR
  navegador[Navegador] --> office["Office (servidor Next)"]
  cli["Dev (linha de comando)"] --> gateway[Gateway]
  office --> gateway
  gateway --> db[("Postgres")]
  gateway --> modelos["Modelos simulados"]
```

O desenho completo, as decisões e o plano para crescer estão em [docs/arquitetura.md](docs/arquitetura.md).

## Limitações para produção

Os modelos são simulados, a identidade vem de dados de exemplo e só são mascarados CPF, e-mail e os formatos mais comuns de segredo.
