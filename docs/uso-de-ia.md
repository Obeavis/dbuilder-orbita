# Uso de IA

Usei o Claude Code no projeto todo: especificação, código, testes, documentação e git. As decisões de produto e de arquitetura foram minhas.

A especificação veio antes do código, cada etapa passou por um pull request com o CI verde, e um segundo modelo revisou as entregas mais sensíveis. Também usei o Codex para revisar o código e os documentos e para refinar o roadmap.

## O que precisou ser corrigido

A maior parte passava nos testes automatizados, o que mostra que eles não bastam para revisar código gerado.

| Problema | Correção |
|---|---|
| Um pedido recusado tinha a auditoria desfeita junto com a transação | o erro só sai depois de a transação ser confirmada |
| O mascaramento deixava passar um segredo entre aspas e confundia `pacote@versão` com e-mail | padrões ajustados, com os casos nos testes |
| A avaliação de mascaramento passaria mesmo sem mascarar antes do modelo | passou a conferir a contagem de tokens de entrada |
| O agente de correção podia gravar por cima de uma edição feita durante a aprovação | confere o arquivo de novo antes de gravar |
| O Office, em desenvolvimento, escrevia as anotações no terminal | registro desligado |
| O modelo simulado podia passar do limite de tokens e do valor reservado | saída limitada em todas as tarefas |
