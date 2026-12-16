# Órbita Dev: revisão antes do commit

**Por que este fluxo e não outro:** revisar o que vai ser commitado acontece todo dia, entra no caminho que a pessoa já percorre e pega o problema antes de ele virar histórico.

## O fluxo

```mermaid
flowchart TD
  A[Pessoa faz git add] --> B[orbita review]
  B --> C{Há algo no stage?}
  C -- não --> Z[Avisa e termina, sem chamar o Gateway]
  C -- sim --> D[Envia o diff ao Gateway]
  D --> E[Gateway mascara segredos, escolhe o modelo e reserva o orçamento]
  E --> F{Deu certo?}
  F -- não --> G[Mostra o motivo em português e sai com código 2]
  F -- sim --> H[Lista os achados com arquivo e linha, custo e orçamento]
  H --> I{Há achado grave?}
  I -- sim --> J[Sai com código 1: corrigir antes do commit]
  I -- não --> K[Sai com código 0: pode commitar]
```

## Como se comporta

- Lê só o que está no stage (`git diff --staged`), que é o que vai para o commit.
- Ignora arquivos de lock, que são grandes e não são escritos à mão.
- A chave de API vem da variável `ORBITA_API_KEY` e o endereço, de `ORBITA_URL` (padrão `http://127.0.0.1:3333`).
- O diff sai da máquina em direção ao Gateway, e é o Gateway que mascara antes de chegar ao modelo.
- A CLI nunca imprime o diff, só os achados.

| Código de saída | Significado |
|---|---|
| 0 | sem achados graves, ou nada no stage |
| 1 | há achado de severidade alta |
| 2 | não foi possível revisar |

## Uso como hook

No `.git/hooks/pre-commit`, bloqueando o commit só quando há achado grave. Se o Gateway estiver fora do ar, o commit segue:

```sh
node /caminho/para/orbita-review.js
[ $? -ne 1 ]
```

## Agente: `orbita review --fix`

```mermaid
flowchart TD
  A[Revisa o stage] --> B{Há achados?}
  B -- não --> F[Termina e informa chamadas e custo]
  B -- sim --> C[Pede uma correção ao Gateway para cada achado]
  C --> D{A pessoa aprova?}
  D -- sim --> E[Aplica e coloca o arquivo no stage]
  D -- não --> C
  E --> G{Já foram três revisões?}
  G -- não --> A
  G -- sim --> F
```

O que limita o agente:

- Só muda uma linha por vez, e só depois de um "s". A resposta padrão é não.
- Só toca em arquivos que estão no stage e sem mudanças fora dele, para nunca misturar o trabalho em andamento da pessoa.
- Recusa uma correção que tenha marcador de dado mascarado (como `[EMAIL]`) ou mais de uma linha.
- Faz no máximo três revisões. Cada chamada passa por orçamento e auditoria no Gateway.

Com o modelo simulado, ele só sabe corrigir senha fixa, `console.log` e `any`. O que a v1 demonstra é o controle em volta do agente, não a inteligência dele.

## Limites da v1

- Sem `--fix`, uma chamada por revisão. O agente não lê outros arquivos nem roda testes.
- Um diff com mais de 50.000 caracteres é recusado: faça commits menores.
- O modelo é simulado e reconhece poucos tipos de problema.
