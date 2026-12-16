# Órbita Office: das anotações para as ações

**Por que este fluxo:** toda área tem reunião, o resultado aparece na hora e as notas costumam ter dados pessoais, o que coloca o mascaramento à prova.

```mermaid
flowchart TD
  A[Escolhe quem está usando] --> B[Cola as anotações]
  B --> C[Clica em Gerar ações]
  C --> D[Servidor do Next chama o Gateway]
  D --> E{O Gateway atendeu?}
  E -- sim --> F[Lista com responsável e prazo]
  F --> G[Copia a lista]
  E -- não --> H[Explica o motivo e mantém o texto] --> B
```

## O que a tela mostra

| Situação | O que aparece |
|---|---|
| Gerando | botão desativado, com "Gerando…" |
| Ações encontradas | lista numerada, custo e o aviso de quantos dados foram mascarados |
| Prazo dito como "sexta" ou "amanhã" | a data calculada a partir de hoje, no horário de São Paulo |
| Tarefa com dado mascarado | o texto sem o marcador, com o selo "CPF protegido" ou "E-mail protegido" |
| Nenhuma ação | uma sugestão de como escrever |
| Gasto a partir de 80% do limite | aviso escrito junto do orçamento |
| Orçamento insuficiente (402) | que nada foi cobrado, com o texto mantido no campo |
| Falha do modelo (502) | que nada foi cobrado |
| Demora, rede ou erro inesperado | que não foi possível gerar, sem afirmar nada sobre cobrança |

## Decisões

- **"Entrar como" no lugar de login.** A lista traz os usuários de exemplo. No produto, o login vem do SSO do cliente.
- **A chave de API fica no servidor do Next.** O navegador guarda só o id do usuário, em um cookie `httpOnly`. Isso protege a chave, mas não é autenticação: quem usa a tela pode escolher qualquer usuário de exemplo.
- **As anotações não são devolvidas nem registradas.** O servidor responde apenas com as ações, já mascaradas pelo Gateway.
- **Marca e visual da DB Server**, usados apenas nesta avaliação.

## Limites

A lista não diz qual era o CPF ou o e-mail de cada tarefa: a pessoa completa a partir das anotações.

O modelo é simulado e só entende frases como "Fulano vai fazer algo até quando".
