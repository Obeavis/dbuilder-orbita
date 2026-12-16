# Órbita

Um Gateway único para modelos de IA, com governança por cliente, e dois assistentes construídos sobre ele: Office e Dev.

**Situação atual:** as regras de roteamento, custo, orçamento e mascaramento estão prontas e testadas. O Gateway funciona de ponta a ponta (autenticação, roteamento, orçamento, mascaramento e auditoria) com dois modelos simulados. Os evals cobrem roteamento, dados sensíveis e o formato de saída. O protótipo do Dev revisa o que está no stage antes do commit. Falta o do Office.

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
| `pnpm evals` | roda os casos de avaliação contra o Gateway no ar |
| `pnpm db:setup` | aplica as migrações e cria os dados de exemplo |
| `pnpm test:integration` | testa no Postgres, em um banco separado (`orbita_test`) |

O CI roda essas verificações em todo PR e na `main`, além de subir o projeto com o Docker Compose.

Os evals têm casos obrigatórios (roteamento, dados sensíveis e correção de código) e de qualidade (Office e Dev), que recebem uma nota. Alguns são difíceis de propósito, e o simulador erra neles.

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
