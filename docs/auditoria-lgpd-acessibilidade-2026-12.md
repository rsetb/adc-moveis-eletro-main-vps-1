# Auditoria do site — LGPD, jurídico e acessibilidade (01/12/2026)

Legenda: ✅ corrigido no código · ⚠️ depende de você · ℹ️ já estava ok

## Vazamentos de dados encontrados e corrigidos (prioridade máxima)

| # | Problema | Correção |
|---|----------|----------|
| 1 | O checkout público devolvia o cadastro completo (nome, endereço, telefones, **senha**, bloqueio/crédito) para qualquer CPF digitado | `lookupCheckoutCustomerAction`: visitante só sabe se o CPF existe. Os dados só são preenchidos se o próprio cliente estiver logado |
| 2 | "Área do Cliente" sem sessão real: `getCustomerOrdersAction(cpf)` devolvia pedidos de qualquer CPF | Cookie httpOnly assinado (`customer_session`). Os pedidos saem só para o dono da sessão |
| 3 | `/carnet/[id]` e `/order-confirmation/[id]` mostravam CPF e endereço de qualquer pedido pelo número | `canViewOrder`: equipe logada ou o próprio cliente |
| 4 | `getSettingsAction` mandava o **token da API de WhatsApp** para todo visitante | Token removido para quem não é da equipe |
| 5 | `updateSettingsAction`, `get/updateAsaasSettingsAction` (token Asaas) e contador de código **sem nenhuma autenticação** | `requireManagement()` |
| 6 | `createOrderAction` (pedido definitivo, baixa estoque) podia ser chamada direto do navegador | `requireStaff()`. O cliente cria só o pedido temporário |
| 7 | O pedido temporário aceitava qualquer campo (blocked, senha, vendedor, comissão…) | Lista fechada de campos. Vendedor e comissão calculados no servidor |
| 8 | Senha inicial gravada em texto puro dentro do JSON do pedido | Senha com hash e nunca no pedido. Script `scripts/limpar-senhas-dos-pedidos.mjs` limpa os pedidos antigos |
| 9 | Custo e comissão dos produtos iam para o navegador do visitante | Removidos para quem não é da equipe |
| 10 | `/api/asaas/pix` gerava cobrança Pix em nome da loja com qualquer valor e qualquer CPF | Exige pedido existente, permissão de ver o pedido e valor ≤ total |
| 11 | O aviso dizia "6 primeiros dígitos do CPF", mas a senha gravada era "078.82" (com ponto) | Os 6 dígitos funcionam, inclusive nas contas antigas |

## Checklist pedido

| Item | Status |
|---|---|
| Política de privacidade | ✅ `/politica-de-privacidade` (bases legais, compartilhamentos reais, retenção, direitos do art. 18, ANPD) |
| Termos de serviço | ✅ `/termos-de-uso` (pedido = solicitação, erro de preço, crediário, entrega, foro do consumidor) |
| Aviso de cookies | ✅ banner informativo + `/politica-de-cookies` com a lista real do que fica no navegador |
| Política de reembolso | ✅ `/trocas-e-devolucoes` (7 dias do art. 49, garantia 30/90 dias, reembolso integral com frete) |
| Formulários na LGPD | ✅ checkout com aviso de finalidade + aceite obrigatório com links; login com link para a política |
| Só dados necessários | ✅ removido o campo "Código do cliente", e o `lastOrder` salvo no navegador não guarda mais CPF nem endereço · ⚠️ o CPF é obrigatório até para Pix/dinheiro: mantenha se for para nota fiscal ou crediário |
| Scripts de tracking | ℹ️ nenhum (sem GA, Pixel, GTM). Se colocar algum no futuro, o banner precisa virar Aceitar/Recusar |
| Acessibilidade | ✅ link "Pular para o conteúdo", foco visível global, `prefers-reduced-motion`, botões ocultos fora do Tab, botão de mostrar senha acessível |
| Alt nas imagens | ℹ️ já estava bom (produtos, banners, carrinho, logo) |
| Contraste corrigido | ✅ texto secundário 3,97:1 → 4,9:1, azul principal 4,4:1 → 5,1:1, tema escuro (texto do botão 3,3:1 → escuro) |
| Navegação por teclado | ✅ foco visível na busca e no restante do site · ℹ️ o aviso de entrega já fechava com Esc |
| Sem avaliações falsas | ℹ️ o site não tem avaliações nem estrelas |
| Sem promessas falsas | ✅ trocados "Compra segura e garantida" e "os melhores preços" · ⚠️ veja "De/Por" abaixo |
| Copyright das imagens | ⚠️ não dá para verificar pelo código: as fotos vêm de qualquer domínio (`remotePatterns: '**'`) |
| Dados da empresa | ✅ campos novos em Configurações (razão social, CNPJ, e-mail, encarregado) e exibição no rodapé e nas políticas · ⚠️ **preencher** |
| Conformidade LGPD | ✅ itens acima · ⚠️ pendências abaixo |
| Riscos jurídicos | ver abaixo |

## O que ainda depende de você

1. **Preencher em Configurações**: razão social, CNPJ, e-mail e encarregado de dados. Sem isso, o rodapé fica sem CNPJ, e o Decreto 7.962/2013 exige esse dado.
2. **Rodar o script de limpeza** no banco de produção (faça backup antes): `node scripts/limpar-senhas-dos-pedidos.mjs`, depois o mesmo comando com `--aplicar`.
3. **Definir `SESSION_SECRET` forte** na VPS. Sem ele, o código usa um segredo padrão conhecido, e qualquer pessoa consegue forjar login de admin **e** de cliente.
4. **Preço "De/Por"**: o preço "de" precisa ser um preço realmente praticado antes. Preço de referência inflado é propaganda enganosa (CDC, art. 37). Além disso, depois que o contador da oferta acaba, o produto continua aparecendo como oferta.
5. **Fotos**: use fotos próprias ou fotos com autorização do fabricante ou fornecedor. Foto copiada de outra loja pode gerar notificação ou processo.
6. **Senha inicial = 6 dígitos do CPF**: qualquer pessoa que saiba o CPF entra na conta e vê endereço e parcelas. Recomendo senha aleatória enviada pelo WhatsApp ou troca obrigatória no 1º acesso, além de limite de tentativas no login.
7. **Token do WhatsApp (W-API)**: continua indo para o navegador da equipe (tela de Clientes). O ideal é enviar as mensagens pelo servidor.
8. **Preços do pedido temporário** ainda vêm do navegador. A equipe revisa antes de confirmar, mas vale recalcular pelo banco na confirmação.
9. **Revisão por advogado**: os textos seguem o CDC e a LGPD, mas são um modelo. Taxas de juros e multa do crediário, prazos e o nome do encarregado devem ser confirmados.

## Efeitos colaterais esperados
- Clientes já logados na Área do Cliente vão precisar **entrar de novo** uma vez, porque agora existe cookie de sessão.
- No checkout, o visitante sem login não tem mais o preenchimento automático pelo CPF (era justamente o vazamento). Quem está logado continua tendo.
- No tema escuro, o texto dos botões azuis ficou escuro (antes era branco com contraste insuficiente).
