# Arquitetura da Órbita

A Órbita é um Gateway de modelos de IA com governança por cliente, e dois assistentes em cima dele: Office, para quem não programa, e Dev, para quem programa. O primeiro cliente é a Vértice, com 1.200 pessoas, e em 12 meses ela deve ser vendida a outras empresas.

A regra que organiza o resto: **nenhum assistente fala com um modelo direto**. Identidade, mascaramento, orçamento e auditoria ficam em um lugar só, e um assistente novo ganha tudo isso de graça.

Os detalhes do contrato estão na [spec](spec.md), e os fluxos em [Office](fluxo-office.md) e [Dev](fluxo-dev.md). Aqui ficam o desenho e os porquês.

## O desenho

Linha cheia é o que existe. Linha tracejada é o que está planejado.

```mermaid
flowchart LR
  subgraph clientes["Clientes"]
    office["Office: navegador e servidor Next"]
    cli["Dev: linha de comando e agente"]
  end

  subgraph gateway["Gateway"]
    direction TB
    auth["Identidade pela chave"] --> mask["Mascaramento"] --> route["Roteamento"] --> budget["Orçamento"] --> audit["Auditoria"]
  end

  office --> auth
  cli --> auth
  budget --> db[("Postgres com RLS")]
  audit --> db
  route --> sim["Modelos simulados: pequeno e grande"]
  evals["Avaliação de qualidade"] --> auth

  sso["SSO do cliente"] -.-> auth
  admin["Administração: modelos, limites e chaves"] -.-> gateway
  route -.-> real["Provedores reais"]
  gateway -.-> obs["Métricas, rastreamento e alertas"]
```

## O que é compartilhado e o que é de cada assistente

| Peça | De quem é | O que faz hoje | O que falta |
|---|---|---|---|
| Identidade | todos | chave de API por usuário, guardada como hash e revogável; dela saem cliente, equipe e papel | SSO e cadastro de usuários |
| Gateway | todos | mascara, escolhe o modelo, controla o orçamento e registra | provedores reais, rate limit, administração |
| Clientes | todos | cada assistente usa só a API HTTP do Gateway | um pacote com o contrato, para não repetir os tipos em cada cliente |
| Observabilidade | todos | trilha de auditoria, `requestId`, logs sem conteúdo, `/health` e healthchecks | métricas, rastreamento e alertas, que hoje não existem |
| Avaliação de qualidade | todos | casos obrigatórios e de qualidade, executados contra o Gateway | medir texto livre e comparar modelos reais |
| Tela, prazos e lista | Office | anotações viram ações com responsável e prazo | histórico e envio para a ferramenta de tarefas |
| Revisão e agente | Dev | revisa o que está no stage e propõe correções com aprovação | integração com o editor e o pull request |

## Um pedido, passo a passo

```mermaid
sequenceDiagram
  participant C as Cliente
  participant G as Gateway
  participant B as Banco
  participant M as Modelo
  C->>G: tarefa e texto, com a chave
  G->>G: identifica, mascara e escolhe o modelo
  G->>B: trava o orçamento, reserva o pior caso e registra "requested"
  G->>M: texto já mascarado
  M-->>G: resposta
  G->>B: cobra o custo real e registra "completed"
  G-->>C: resposta mascarada, custo e saldo
```

A chamada ao modelo fica **fora de qualquer transação**, para um modelo lento não segurar a trava do orçamento.

## Que dados saem

| Para onde | O que vai |
|---|---|
| Modelo | o texto com CPF, e-mail e segredos trocados por marcadores |
| Banco | quem, quando, tarefa, modelo, tokens, custo e quantos itens foram mascarados. **O texto não é gravado** |
| Resposta ao cliente | a saída do modelo, mascarada de novo |
| Logs | dados do pedido HTTP, sem o conteúdo |

A detecção é por padrões: não reconhece nome, endereço, nem segredo fora dos formatos comuns. O que ela não reconhece chega ao modelo. Com provedor real, isso pede contrato de tratamento de dados (LGPD) com cada um, sem uso dos dados para treino, e a lista de provedores à vista do cliente.

## Decisões e o que se perde com cada uma

- **O cliente vem da chave, nunca do pedido.** Ninguém pede dados de outra empresa trocando um campo. Em troca, quem atende vários clientes precisa de uma chave para cada um.
- **Um banco para todos, com RLS.** Uma migração e um backup, e o banco barra a consulta que esquecer o filtro. Em troca, os clientes dividem desempenho, e um contrato que exija banco separado pede trabalho novo.
- **Reserva antes, acerto depois.** Dois pedidos simultâneos não estouram o limite. Em troca, a reserva usa o pior caso e pode recusar um pedido que caberia.
- **Trava por equipe e mês.** Simples e correto. Em troca, os pedidos de uma equipe passam em fila por esse ponto.
- **Mascarar no Gateway.** Vale para qualquer assistente, inclusive os futuros. Em troca, o modelo não vê o dado nem quando ele ajudaria, e a resposta não o devolve.
- **O servidor do Next entre o navegador e o Gateway.** A chave não chega ao navegador. Em troca, há mais um processo no caminho.
- **Um Gateway em módulos, sem microsserviços.** Orçamento e auditoria cabem em uma transação local, e o time é pequeno. Em troca, tudo escala e é publicado junto.
- **Construir o Gateway em vez de usar o LiteLLM.** A governança é o diferencial do produto. Em troca, cada provedor novo é código nosso. Antes de vender, vale reavaliar usar um pronto só para falar com os provedores.

**Onde fica a orquestração.** Hoje o ciclo do agente roda na linha de comando, e o Gateway governa cada passo: mascara, cobra e registra. O agente precisa dos arquivos e da aprovação da pessoa, que estão na máquina dela. O preço: as chamadas de uma mesma tarefa não aparecem agrupadas na auditoria, e o limite de rodadas depende do cliente. A orquestração passa para o servidor quando um agente precisar rodar sem a pessoa presente, ou usar ferramentas que só a plataforma pode liberar.

## O que ficou simples de propósito

| Simplificação | Basta hoje porque | Deixa de bastar quando |
|---|---|---|
| Modelos simulados | provam a governança sem chave nem custo | alguém for usar o resultado no trabalho |
| Usuários do seed e "Entrar como" | mostram dois clientes e três situações de orçamento | houver uma pessoa de verdade |
| Chaves de demonstração no servidor do Office | são públicas | entrar o SSO |
| Preços e limites no código e no seed | mudam pouco em um protótipo | um cliente quiser ajustar sozinho |
| Mascaramento por padrões | pega os formatos comuns sem custo nem latência | o texto tiver nomes, endereços ou dados de saúde |
| Sem streaming, cache ou fila | as respostas são curtas e não há carga | o modelo real demorar segundos |
| Sem troca de modelo em caso de falha | não há provedor para falhar | houver um provedor real |

## Modelos reais e a tela de Modelos

**Não construído.** É o próximo passo técnico, e o desenho é este:

- Cada cliente cadastra os seus provedores, como Claude ou ChatGPT, com a própria chave. Só quem é admin vê a tela.
- A chave é cifrada no banco, com a chave mestra em um cofre de segredos. Depois de salva, aparecem só os últimos caracteres.
- Cada modelo tem o preço por mil tokens, na moeda do orçamento, e um papel: pedidos simples ou complexos. A regra de roteamento passa a escolher o papel, e a tabela do cliente diz qual modelo o cumpre.
- Um botão testa a conexão antes de salvar, e cada mudança de configuração entra na auditoria.
- No código, cada provedor implementa a interface `ModelProvider`, que hoje só tem o simulado. Entram também o texto de instrução de cada tarefa e a validação da resposta.

## De 1 para 20 clientes

Os limites abaixo são pontos de partida, não medições. O certo é instrumentar primeiro e ajustar os números com o uso.

| Reforçar | Sinal | O que fazer |
|---|---|---|
| Observabilidade | **antes do segundo cliente**, porque sem ela os outros sinais não aparecem | métricas por cliente, rastreamento e alertas |
| Identidade | o primeiro cliente que exigir SSO | OIDC, com o cliente vindo do token verificado |
| Cliente barulhento | o tempo de resposta de um cliente piora quando outro dispara pedidos | rate limit e cota por cliente |
| Trava do orçamento | espera pela trava acima de 100 ms no percentil 95 | dividir o saldo em cotas ou contar em um armazenamento rápido |
| Auditoria | consulta lenta, ou a tabela na casa de dezenas de milhões de linhas | partição por mês e prazo de guarda por cliente |
| Falhas de provedor | erros 502 acima de 1% | troca de modelo com regra de custo própria |
| Isolamento | contrato que exija banco separado ou dados em um país | banco dedicado para esse cliente, com o mesmo código |
| Mascaramento | um vazamento relatado, ou cliente de saúde ou finanças | detecção especializada, rodando antes do envio e sem expor o original a provedor externo, e regras por cliente |

## Pontos fracos conhecidos

Precisam ser resolvidos antes de ligar um modelo real:

- **O tempo limite abandona a chamada, mas não a cancela.** Com um provedor pago, isso gasta sem cobrar do orçamento.
- **Se o banco falhar depois da resposta do modelo,** o pedido responde erro, nada é cobrado e a auditoria fica só com o `requested`. Falta uma conciliação.
- **Não há rate limit.** Uma chave vazada pode gastar o orçamento inteiro da equipe.
- **Não há rotação de chaves** nem tela para revogar.
