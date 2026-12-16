# Órbita

Um Gateway único para modelos de IA, com governança por cliente, e dois assistentes construídos sobre ele: Office e Dev.

**Situação atual:** as regras de roteamento, custo, orçamento e mascaramento estão prontas e testadas. O Gateway funciona de ponta a ponta (autenticação, roteamento, orçamento, mascaramento e auditoria) com dois modelos simulados. Os evals cobrem roteamento, dados sensíveis e o formato de saída. O protótipo do Dev revisa o que está no stage antes do commit. O do Office transforma anotações de reunião em uma lista de ações.

| Entrega do desafio | Onde está |
|---|---|
| 1. Especificação | [docs/spec.md](docs/spec.md) |
| 2. Código, testes e avaliação | [apps/](apps) e [apps/gateway/evals](apps/gateway/evals) |
| 3. Fluxos e protótipos | [Office](docs/fluxo-office.md) e [Dev](docs/fluxo-dev.md) |
| 4. Arquitetura | [docs/arquitetura.md](docs/arquitetura.md) |
| 5. Roadmap | [docs/roadmap.md](docs/roadmap.md) |
| 6. Registro de uso de IA | [docs/uso-de-ia.md](docs/uso-de-ia.md) |
| 7. Como rodar | [abaixo](#como-rodar) |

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

## Órbita Office

Cole as anotações de uma reunião e receba as ações, com responsável e prazo ([o fluxo](docs/fluxo-office.md)). Em "Entrar como", a Carla mostra o aviso e o bloqueio de orçamento, e o Diego é de outro cliente.

A marca e o visual da DB Server foram usados apenas nesta avaliação.

## Órbita Dev

Revisa o que está no stage antes do commit ([o fluxo](docs/fluxo-dev.md)). Com o Gateway no ar:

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
