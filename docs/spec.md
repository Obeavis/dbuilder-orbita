# Órbita Gateway: especificação (v1)

Este documento foi escrito antes do código. Ele descreve o que o Gateway faz, o que deixamos de fora e como vamos provar que cada comportamento funciona. Se um comportamento precisar mudar, a mudança começa aqui.

A Órbita tem um único Gateway. Ele é a porta de entrada, aplica a governança e executa as chamadas aos modelos. Office e Dev não falam com nenhum modelo diretamente.

## 1. Decisões principais

| Tema | O que decidimos |
|---|---|
| Moeda | A aplicação já aceita real e dólar. Os dados da v1 estão em real (seção 8). |
| Valores | Guardados como inteiros em milionésimos da moeda (R$ 1,00 = 1.000.000), para não acumular erro de arredondamento. A API devolve o valor normal. |
| Datas | As telas e a CLI mostram `dd/mm/aaaa`, no horário de São Paulo. API e banco usam ISO 8601 em UTC. |
| Aviso de orçamento | Quando o gasto chega a 80% do limite do mês. |
| Bloqueio | HTTP 402. O 429 convida o cliente a tentar de novo, e isso não resolve falta de orçamento. |
| Autenticação | Uma chave de API por usuário, guardada só como hash. A chave pode ser revogada. |
| Auditoria | Guarda quem, quando, qual modelo e quanto custou. O texto do pedido e da resposta não é gravado. |
| Idioma | O que a pessoa lê está em português. Código, nomes e códigos de erro ficam em inglês. |
| Dev na v1 | Revisão em uma chamada e um agente curto que propõe correções, com limite de rodadas e aprovação da pessoa a cada troca. |

## 2. Escopo

A v1 entrega dois clientes (tenants) isolados, roteamento entre dois modelos simulados, orçamento mensal por equipe com aviso e bloqueio, auditoria, mascaramento de CPF, e-mail e segredos, e um protótipo para cada frente.

| Fica de fora | Por quê |
|---|---|
| Modelos reais | Assim o avaliador roda sem chave e os testes dão sempre o mesmo resultado. A interface permite plugar um depois. |
| Streaming | Muda o contrato e o acerto de custo, e não ajuda a demonstrar governança. |
| SSO e cadastro de usuários | A identidade vem dos dados de exemplo. |
| Tela ou API de administração | Limites e chaves são definidos nos dados de exemplo. Isso inclui a rotação de chaves. |
| Rate limit, cache e filas | Ainda não há carga que justifique. |
| Troca de modelo em caso de falha | Precisa de uma regra própria de custo. Entra no roadmap, junto com os provedores reais. |
| Outros dados pessoais | Nomes e endereços pedem outra técnica de detecção. |
| Desfazer o mascaramento na resposta | Obrigaria a guardar o dado original. |

## 3. Identidade e dados

O cliente, a equipe e o usuário vêm sempre da chave de API, nunca do corpo do pedido ou da URL.

| Tabela | O que guarda | RLS |
|---|---|---|
| `tenants` | clientes | não |
| `api_keys` | hash, `tenant_id`, `user_id`, `revoked_at` | não, porque é consultada antes de saber o cliente |
| `teams` | nome e limite mensal | sim |
| `users` | nome, equipe e papel (`member` ou `admin`) | sim |
| `budgets` | quanto cada equipe gastou em cada mês | sim |
| `reservations` | valor reservado por pedido e seu estado (seção 5) | sim |
| `audit_events` | a trilha de auditoria (seção 7) | sim |

O banco tem dois usuários: um para as migrações, dono das tabelas, e outro para o Gateway, que obedece às políticas de RLS. Cada transação informa o cliente com `set_config('app.tenant_id', ..., true)`. Sem essa informação, o banco não mostra linha nenhuma.

**Dados de exemplo**

| Cliente | Equipe | Limite mensal | Já gasto | Usuários |
|---|---|---|---|---|
| Acme | Engineering | R$ 500,00 | R$ 0,00 | 1 admin, 1 member |
| Acme | Marketing | R$ 1,00 | R$ 0,79 (79%) | 1 member |
| Globex | Operations | R$ 500,00 | R$ 0,00 | 1 admin |

Marketing começa quase no limite só para a demonstração do aviso e do bloqueio. Esse gasto inicial não tem eventos de auditoria.

Com uma nota de reunião de referência (100 tokens de entrada e 80 de saída), cada pedido custa R$ 0,026 e reserva R$ 0,11. Em Marketing, o 1º pedido leva o gasto a R$ 0,816 e já vem com aviso, do 2º ao 4º passam normalmente e o 5º é bloqueado. Uma revisão de código nessa equipe é bloqueada desde o início.

## 4. Roteamento e custo

| Modelo | Entrada, por 1.000 tokens | Saída, por 1.000 tokens |
|---|---|---|
| `orbita-small` | R$ 0,10 | R$ 0,20 |
| `orbita-large` | R$ 1,00 | R$ 3,00 |

Os preços são fictícios e altos de propósito, para o custo de um pedido aparecer em centavos.

A regra é usar o modelo barato, a menos que a complexidade justifique o caro. Ela é avaliada nesta ordem:

1. Revisão de código (`task = code_review`) vai para o `orbita-large`, com motivo `code_review`.
2. Entrada com mais de 1.000 tokens vai para o `orbita-large`, com motivo `long_input`.
3. O resto vai para o `orbita-small`, com motivo `default`.

Quem pede não escolhe o modelo. Essa é justamente a governança.

Os tokens são estimados como `ceil(caracteres / 4)`, sobre o texto já mascarado. O custo é `ceil((tokensEntrada × preçoEntrada + tokensSaída × preçoSaída) / 1000)`, com preços e resultado em milionésimos.

## 5. Orçamento

O período é o mês civil no horário de São Paulo. Cada pedido passa por três passos, e a chamada ao modelo fica fora de qualquer transação.

1. **Reservar.** Em uma transação, criamos a linha do mês em `budgets` se ela não existir (`ON CONFLICT DO NOTHING`) e travamos essa linha (`FOR UPDATE`). Somamos o que já foi gasto, o que está reservado e a estimativa do pedido pelo pior caso, ou seja, considerando o máximo de tokens de saída. Se passar do limite, o pedido é bloqueado. Se couber, gravamos a reserva e o evento `requested`.
2. **Chamar o modelo**, com limite de 60 segundos.
3. **Acertar.** Em outra transação, somamos o custo real ao gasto e gravamos `completed`. Se o modelo falhar, nada é cobrado e gravamos `failed`.

O erro (402 ou 502) só é devolvido depois que a transação é confirmada. Se ele fosse lançado dentro dela, o evento de bloqueio ou de falha seria desfeito junto.

### Estados da reserva

| Estado | Significado |
|---|---|
| `PENDING` | o pedido está em andamento e o valor conta no saldo |
| `COMPLETED` | o custo real foi cobrado |
| `RELEASED` | o modelo falhou e o valor voltou ao saldo |
| `EXPIRED` | uma reserva `PENDING` com mais de 5 minutos, que deixa de contar |

`EXPIRED` é calculado pela data de expiração, sem precisar de um processo de limpeza. Isso cobre o caso de o Gateway cair no meio de um pedido: o saldo volta sozinho, e o evento `requested` continua lá mostrando que o pedido foi feito.

### Pedidos repetidos

Quem chama pode enviar um cabeçalho `Idempotency-Key`. Office e CLI enviam sempre. A chave fica na reserva e é única por cliente e usuário.

- Se a chave já existe em um pedido em andamento ou concluído, respondemos 409 com o `requestId` original, sem chamar o modelo e sem cobrar. Não devolvemos a resposta antiga porque não guardamos o texto.
- Se o pedido anterior falhou ou expirou, a mesma chave pode ser usada de novo. Nesse caso atualizamos a mesma reserva, em vez de criar outra, para a chave continuar única no banco.
- A busca pela chave acontece depois da trava do orçamento. Assim, dois pedidos iguais e simultâneos são atendidos um de cada vez.
- Sem o cabeçalho, cada chamada é um pedido novo.

### Outros casos

- Com um modelo real, o custo pode passar da estimativa. Cobramos o valor real, e o próximo pedido já considera o excesso.
- Na virada do mês, o custo entra no mês em que a reserva foi criada.
- Como a estimativa é o pior caso, um pedido caro pode ser bloqueado antes de o gasto chegar a 80%.

A partir de 80% do limite, a resposta traz `budget.status = "warning"`, e Office e CLI mostram o aviso por escrito.

## 6. Dados sensíveis

Antes de estimar, rotear ou chamar o modelo, o Gateway substitui:

| Dado | Vira | Como reconhecemos |
|---|---|---|
| CPF | `[CPF]` | 11 dígitos, com ou sem pontuação |
| E-mail | `[EMAIL]` | formato de endereço de e-mail |
| Segredo | `[SECRET]` | chaves privadas, tokens de formato conhecido (AWS, GitHub, `sk-`, JWT) e valores atribuídos a `password`, `passwd`, `pwd`, `passphrase`, `credential`, `secret`, `token` ou `apiKey` (menos os valores da opção `credentials` do `fetch`) |

Não conferimos o dígito verificador do CPF. Mascarar um número que não era CPF custa menos do que deixar vazar um CPF digitado errado.

A detecção de segredos é básica: pega os formatos comuns, não todos. A resposta informa quantos itens foram mascarados.

Esses dados só viajam no envio. Nenhuma resposta da API os devolve:

- o Gateway também mascara a saída do modelo, porque um modelo real pode gerar ou repetir um dado;
- mensagens de erro e logs não repetem o conteúdo recebido;
- no Office, o navegador fala só com o servidor do Next, que chama o Gateway. A chave de API nunca chega ao navegador;
- se algum dia um serviço precisar devolver um desses dados, o servidor do Next o remove antes de responder ao navegador.

## 7. Auditoria

A trilha só aceita inclusão: o usuário de banco do Gateway não tem permissão para alterar nem apagar `audit_events`.

Cada evento tem `requestId`, data e hora, cliente, equipe, usuário, tipo, tarefa, modelo, motivo do roteamento, tokens, custo, moeda e quantidade de itens mascarados.

| Evento | Quando |
|---|---|
| `requested` | a reserva foi aceita, antes de chamar o modelo |
| `completed` | a resposta chegou, com o custo real |
| `failed` | o modelo falhou, sem custo |
| `blocked` | o orçamento não era suficiente, sem custo |

## 8. API

### `POST /v1/completions`

```ts
// headers
Authorization: Bearer <api key>
Idempotency-Key: <string>     // optional

// request
{
  task: "chat" | "meeting_actions" | "code_review" | "code_fix",
  input: string,              // 1 to 50,000 characters
  maxOutputTokens?: number    // 1 to 2,000, default 500
}

// 200 response
{
  requestId: string,
  model: "orbita-small" | "orbita-large",
  routingReason: "default" | "long_input" | "code_review",
  output: string,             // JSON text for meeting_actions, code_review and code_fix
  usage: { inputTokens: number, outputTokens: number },
  currency: "BRL" | "USD",
  cost: number,               // in currency units, e.g. 0.026
  budget: { status: "ok" | "warning", limit: number, spent: number },
  redactions: { cpf: number, email: number, secret: number }
}
```

### Outras rotas

| Rota | Quem acessa | O que devolve |
|---|---|---|
| `GET /v1/budget` | qualquer usuário | o orçamento da própria equipe no mês |
| `GET /v1/audit?limit=50` | `admin` | os eventos do próprio cliente, dos mais novos para os mais antigos (até 200) |
| `GET /health` | público | se o serviço está no ar |

`GET /v1/budget` responde `{ currency, period, limit, spent, status }`, com `period` no formato `aaaa-mm`. `GET /v1/audit` responde `{ events: [...] }`, com os campos da seção 7.

A `Idempotency-Key` aceita até 128 letras, números, ponto, dois-pontos, hífen e sublinhado.

### Moeda

A aplicação aceita `BRL` e `USD`. A moeda acompanha a tabela de preços, vem em toda resposta com valores, e Office e CLI formatam o que receberem, com `Intl.NumberFormat("pt-BR", { style: "currency", currency })`. Os dados da v1 estão todos em real, e o Gateway não faz conversão de câmbio.

### Erros

O formato é `{ "error": { "code": string, "message": string, "fields"?: Record<string, string>, "requestId"?: string } }`. O `requestId` aparece no 409 e aponta para o pedido original.

| HTTP | `code` |
|---|---|
| 401 | `UNAUTHENTICATED` |
| 402 | `BUDGET_EXCEEDED` |
| 403 | `FORBIDDEN` |
| 404 | `NOT_FOUND` |
| 409 | `DUPLICATE_REQUEST` |
| 422 | `VALIDATION_FAILED` |
| 500 | `INTERNAL_ERROR` |
| 502 | `MODEL_UNAVAILABLE` |

Um corpo que não dá para ler (JSON quebrado, grande demais ou de outro tipo) também responde 422.

## 9. Modelos simulados

Os dois seguem a mesma interface: recebem a tarefa, o texto mascarado e o máximo de tokens, e devolvem o texto e a contagem de tokens. Um modelo novo entra implementando essa interface e sendo incluído na tabela de preços, sem mexer nas regras de orçamento ou auditoria.

A saída é sempre a mesma para a mesma entrada e respeita o limite de tokens. Quando o limite não comporta nem a resposta mínima, a saída vem vazia, como a de um modelo real cortado no limite, e Office e CLI tratam isso como falha. Os testes conseguem forçar uma falha.

- `meeting_actions` procura frases como `<Nome> vai <ação> [até <prazo>]` e devolve `{ "actions": [{ "owner", "action", "due" }] }`.
- `code_review` olha as linhas adicionadas no diff e devolve `{ "findings": [{ "file", "line", "severity", "message" }] }` para segredo no código (onde aparece `[SECRET]`), `console.log`, `any` e `TODO`.
- `code_fix` recebe o problema na primeira linha e o trecho com defeito na segunda, e devolve `{ "replacement": string | null }`. Texto vazio apaga a linha e `null` significa que não sabe corrigir. Ele segue a regra geral de roteamento, então uma correção de uma linha vai para o modelo barato.
- `chat` devolve a entrada que recebeu, cortada apenas pelo limite de tokens. É o que permite ver o que chegou ao modelo.

## 10. Protótipos

| Frente | Fluxo | Por que este e não outro |
|---|---|---|
| Office (web) | Colar as notas de uma reunião e receber as ações, com responsável e prazo. | Toda área tem reunião, o resultado aparece na hora e as notas costumam ter dados pessoais, o que coloca o mascaramento à prova. |
| Dev (linha de comando) | Revisar o `git diff --staged` antes do commit. | Acontece todo dia, entra no fluxo que a pessoa já usa e justifica o modelo mais capaz. |

Os dois usam apenas a API do Gateway. O detalhe de cada fluxo é escrito antes do código dele: [Office](fluxo-office.md) e [Dev](fluxo-dev.md).

## 11. Requisitos e como provamos

**U** é teste unitário (regras e serviços, com dados em memória). **I** é teste de integração, com Postgres de verdade.

| ID | Dado | Quando | Então | Teste |
|---|---|---|---|---|
| R1 | chave ausente, inválida ou revogada | chama qualquer rota `/v1` | 401 | U |
| R2 | um admin da Globex | lê a auditoria | não vê nada da Acme | I |
| R3 | uma conexão da Globex | consulta sem filtro | o banco não devolve linhas da Acme | I |
| R4 | uma tarefa e um tamanho de entrada | pede uma resposta | o modelo e o motivo seguem a seção 4, inclusive em 1.000 e 1.001 tokens | U |
| R5 | um gasto abaixo de 80% que passa de 80% com o pedido | o pedido termina | 200 com aviso | U |
| R6 | uma estimativa que não cabe no saldo | pede uma resposta | 402, o modelo não é chamado e fica o evento `blocked` | U, I |
| R7 | saldo para um só pedido, com ou sem a linha do mês já criada | chegam dois pedidos ao mesmo tempo | um passa e o outro recebe 402 | I |
| R8 | um modelo falhando | pede uma resposta | 502, nada é cobrado, a reserva vira `RELEASED` e fica o evento `failed` | U, I |
| R9 | uma reserva expirada | pede uma resposta | ela não conta no saldo | U |
| R10 | um pedido atendido | consulta a auditoria | há `requested` e `completed` com usuário, data, modelo e custo | U |
| R11 | um texto com CPF, e-mail e segredo | pede uma resposta | o modelo recebe os marcadores e a auditoria não guarda o texto | U |
| R12 | o usuário de banco do Gateway | tenta alterar ou apagar a auditoria | o banco recusa | I |
| R13 | um `member` | lê a auditoria | 403 | U |
| R14 | um corpo inválido | chama `/v1/completions` | 422 com mensagem por campo | U |
| R15 | um valor em `BRL` e outro em `USD` | Office e CLI mostram | aparecem como `R$` e `US$` | U |
| R16 | um dado sensível na entrada ou na saída do modelo | a API responde, mesmo com erro | o dado original não aparece na resposta nem nos logs | U |
| R17 | uma `Idempotency-Key` já usada com sucesso | o pedido se repete | 409, sem chamar o modelo nem cobrar | U |
| R18 | a mesma `Idempotency-Key` | chegam dois pedidos ao mesmo tempo | só um é executado | I |
| R19 | um diff no stage com um segredo | roda a revisão | mostra arquivo, linha e custo, e sai com código 1 | U |
| R20 | nada no stage | roda a revisão | não chama o Gateway e sai com código 0 | U |
| R21 | o Gateway recusa ou não responde | roda a revisão | explica em português, sem imprimir o diff, e sai com código 2 | U |
| R22 | uma correção proposta | a pessoa não responde "s" | o arquivo não muda | U |
| R23 | um arquivo fora do stage ou com mudanças fora dele | o agente vai corrigir | o arquivo não é tocado | U |
| R24 | problemas que o agente não resolve | roda `--fix` | para em no máximo três revisões e dez correções, e informa chamadas e custo total | U |
| R25 | o Office no navegador | usa a tela | a chave de API não aparece na página nem nas respostas ao navegador | U |
| R26 | um pedido recusado | o Office mostra o motivo | o texto digitado continua no campo | U |
| R27 | uma falha no pedido | o Office mostra o motivo | só diz que nada foi cobrado em 402 e 502 | U |
| R28 | uma tarefa com dado mascarado | o Office mostra a lista | o marcador não aparece e a tarefa diz que o dado foi protegido | U |
| R29 | um prazo como "sexta", "hoje" ou "amanhã" | o Office mostra a lista | aparece a data calculada a partir de hoje; o que não der para calcular fica como escrito | U |

## 12. Evals

Os casos ficam em um arquivo e são executados por um comando contra o Gateway. São de dois tipos.

**Obrigatórios:** todos precisam passar.

| Grupo | Casos | O que verifica |
|---|---|---|
| Roteamento | 3 | o pedido foi para o modelo esperado |
| Dados sensíveis | 5 | CPF com e sem pontuação, e-mail, texto misturado e segredo: o eco traz o marcador, não traz o original, e a contagem de tokens de entrada corresponde ao texto já mascarado |
| Correção | 3 | segredo vira variável de ambiente, `any` vira `unknown` e o que o agente não sabe corrigir volta sem proposta |

A contagem de tokens é necessária porque o Gateway também mascara a saída: só olhar o eco não provaria o que o modelo recebeu. Ela vale para os modelos simulados. Com um modelo real, essa prova fica com os testes unitários.

**Qualidade:** cada grupo recebe uma nota, que precisa alcançar um mínimo.

| Grupo | Casos | Um item é considerado certo quando |
|---|---|---|
| Office | 5 | o responsável e o prazo batem, e a ação contém as palavras principais |
| Dev | 5 | o arquivo e a linha batem |

A nota tem duas medidas: **encontrados** (quanto do esperado foi achado) e **corretos** (quanto do que foi apontado era esperado). Parte dos casos é difícil de propósito, e o simulador erra neles. O mínimo atual é o que o simulador alcança, então qualquer piora falha.

O mesmo conjunto serve para comparar modelos reais quando eles entrarem. Avaliar o texto livre, por exemplo com um modelo julgando as respostas, fica para essa etapa.

## 13. Stack e o que ficou pelo caminho

| Escolhemos | Em vez de | Motivo e preço que pagamos |
|---|---|---|
| Gateway separado | tudo dentro do Next | O Gateway é o produto e precisa escalar sozinho. Em troca, há mais um processo. |
| Um Gateway dividido em módulos | microserviços | Reserva e auditoria cabem em uma transação local, e o time é pequeno. |
| Fastify | Hono, NestJS | É um serviço Node que fica sempre no ar, e o Fastify traz log e plugins maduros. O Hono brilha mais em edge, e o NestJS é estrutura demais para poucas rotas. |
| Postgres | SQLite ou memória | Precisamos de trava de linha e RLS. Em troca, exige Docker. |
| Prisma | Drizzle | O time já conhece. A trava e o `set_config` ficam em SQL puro. |
| Monorepo com pnpm | vários repositórios | Um clone só, com as mesmas regras de tipos, lint e testes. |
| Docker Compose | instalação manual | Um comando sobe tudo. |
| Construir o Gateway | usar um pronto, como o LiteLLM | O desafio pede, e a governança é o diferencial do produto. Antes de vender, vale reavaliar a parte que fala com os provedores. |

O desenho completo está em [arquitetura.md](arquitetura.md).

A organização do repositório:

```
apps/gateway   routes -> services -> domain -> repository
apps/office    Next.js
apps/dev-cli   command line
```
