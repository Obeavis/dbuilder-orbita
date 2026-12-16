# Órbita

Um Gateway único para modelos de IA, com governança por cliente, e dois assistentes construídos sobre ele: Office e Dev.

**Situação atual:** por enquanto há só a especificação. Ainda não existe código para rodar.

- [Especificação](docs/spec.md)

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
