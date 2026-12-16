# Roadmap de 12 meses

**Premissa:** um time de 4 a 5 pessoas. O prazo de cada fase é uma estimativa; o critério para passar à próxima vale mais que a data.

A ordem segue um princípio: primeiro tornar seguro ligar um modelo real, depois levar para a Vértice inteira, e só então vender. O desenho por trás está na [arquitetura](arquitetura.md).

## Fase 1, meses 1 a 3: piloto com modelo real

Uma ou duas áreas da Vértice usando no trabalho.

**Condição para expor dados reais a provedores.** Nenhum texto de verdade vai a um provedor real antes de estar verificado:

- **Cancelamento:** um teste força o tempo limite e confere que a chamada ao provedor foi interrompida.
- **Conciliação:** um teste derruba o banco depois da resposta do modelo, e o pedido é fechado e cobrado sem ajuda manual.
- **Logs:** um teste envia dados marcados e os procura nos logs de todos os serviços, sem encontrar.
- **Proteção de dados:** os casos de mascaramento passam, e o contrato de tratamento com o provedor está assinado.

| Entra | Fica de fora |
|---|---|
| Cancelar a chamada no tempo limite e conciliar pedidos sem desfecho | streaming |
| Rate limit, rotação e revogação de chaves | cache e filas |
| Provedores reais e a tela de Modelos | escolha de modelo pelo usuário |
| Métricas, rastreamento e alertas | cobrança |
| Contrato de tratamento de dados com cada provedor | outros tipos de documento no Office |
| Avaliação de qualidade com os modelos reais, com mínimos mais altos | |

**Para passar,** por quatro semanas seguidas:

- pelo menos metade das pessoas do piloto usa toda semana;
- nenhum pedido fica mais de uma hora sem desfecho na auditoria;
- os testes de isolamento entre clientes passam a cada publicação, e não há vazamento conhecido.

## Fase 2, meses 4 a 6: a Vértice inteira

A prioridade é o que permite abrir para 1.200 pessoas. O resto entra conforme o uso pedir, um de cada vez.

| Entra com certeza | Entra se o uso pedir | Fica de fora |
|---|---|---|
| SSO e cadastro de usuários e equipes | Streaming, se a espera pela resposta afastar as pessoas | cadastro de clientes sem ajuda |
| Administração de limites e chaves, com relatório de custo por equipe | Dev no editor ou no pull request, se o Dev for usado toda semana | marketplace de agentes |
| | Um segundo fluxo no Office, escolhido pelo que o piloto pedir | modelos treinados por nós |
| | Troca de modelo em caso de falha, se os erros do provedor passarem de 1% | aplicativo de celular |

**Para passar,** por quatro semanas seguidas:

- pelo menos 30% da Vértice usa toda semana;
- o custo por pessoa no mês varia menos de 20% de um mês para o outro;
- o suporte toma menos de um quinto do tempo do time.

## Fase 3, meses 7 a 9: primeiros clientes de fora

Duas ou três empresas parceiras, com acompanhamento próximo.

| Entra | Fica de fora |
|---|---|
| Cadastro de um cliente sem precisar de engenharia | venda aberta |
| Custo por cliente e prazo de guarda da auditoria | instalação na infraestrutura do cliente |
| Regras de mascaramento por cliente | conversão de câmbio |
| Revisão de segurança feita por fora | |

**Para passar:**

- um cliente novo entra em menos de uma semana;
- a revisão externa tenta ler dados de um cliente com as credenciais de outro, pela API e pelo banco, e não consegue;
- nenhuma falha grave da revisão fica aberta.

## Fase 4, meses 10 a 12: vender

| Entra | Fica de fora |
|---|---|
| Cobrança, planos e acordo de nível de serviço | terceiro assistente |
| Suporte e documentação para o cliente | modelos próprios |
| Capacidade para cerca de 20 clientes, com os reforços que os sinais pedirem | operação em vários países |

## O que mudaria a ordem

| Se acontecer | Muda para |
|---|---|
| A Vértice exigir SSO para o piloto | SSO vai para a fase 1, e a tela de Modelos pode esperar |
| Um vazamento relatado, ou um cliente de saúde ou finanças | detecção especializada, rodando antes do envio e sem expor o original a provedor externo, passa na frente de qualquer função nova |
| Erros de provedor acima de 1% | troca de modelo em falha vai para a fase 1 |
| Contrato que exija banco separado ou dados no país | isolamento dedicado entra antes da fase 3 |
| Uso do Office muito maior que o do Dev, ou o contrário | o time concentra na frente usada e a outra só recebe manutenção |
| Custo de modelo maior que o previsto | cache e regras de roteamento sobem de prioridade |
| Um cliente externo disposto a pagar antes da hora | entra como parceiro, sem pular a revisão de segurança |

Os números deste documento são hipóteses para começar, e devem ser ajustados com o uso medido.
