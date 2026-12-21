# ZBarberPlus

Agenda de barbearias com página pública, painel e resposta opcional via WhatsApp Cloud API. [Projeto no Lovable](https://lovable.dev/projects/c64056e3-5bb8-433c-a1be-6b6c8f8af450).

## Teste local sem cadastro em serviços externos

Use Node.js 24 LTS com SQLite integrado. Não há pacotes de produção para instalar.

```sh
git clone https://github.com/vitor214ds-create/hello-there.git
cd hello-there
npm test
npm run build
npm start
```

Abra http://127.0.0.1:4173/exemplo para uma reserva fictícia ou http://127.0.0.1:4173/criar para criar uma barbearia local. O arquivo agenda.sqlite guarda os dados. Mantenha-o fora do Git e de pastas públicas. A demonstração independente fica em dist/ZBarberPlus_Demo.html.

No Lovable, `npm run dev` serve o frontend original na porta 8080, com fallback para `public/index.html` nos links diretos. Esse servidor não inicia o Worker local nem sua limpeza SQLite. `public/config.js` aponta para a função Cloud `agenda` apenas nos hosts deste projeto ou no servidor dedicado de prévia; no servidor local de `npm start`, a API continua em `/api`. A função mantém `verify_jwt=false` e autenticação própria por chave/sessão. Chamadas sem `Origin` são recusadas; para testar o painel sem sessão, envie a origem exata da prévia e espere 401. Não foi habilitada publicação de produção ou cobrança.

1. Guarde a chave de administrador em um gerenciador de senhas. Ela aparece uma vez. O servidor guarda o hash. Sessões duram sete dias. Ainda não há recuperação automática nem logins individuais para funcionários.
2. Em **Barbearia**, revise nome, endereço, expediente, equipe, serviços e preços de exemplo. Todos compartilham o mesmo expediente e catálogo. Crie bloqueios para almoço e folgas. As alterações preservam reservas anteriores.
3. Copie o link em **Agenda**. Abra /a/seu-link em outra janela e reserve. A agenda usa Brasília (UTC−3), intervalos de 15 minutos e horizonte de 60 dias. O cliente deve guardar o link privado de cancelamento. Pagamento no local.
4. No painel, escolha a data e clique em Atualizar. Conclua ou cancele o atendimento. O valor realizado soma os serviços marcados como concluídos, sem conciliação de pagamentos.
5. Em **WhatsApp** copie a mensagem para enviar manualmente enquanto prepara a integração. Um link de localhost só funciona no mesmo aparelho.

## Assinaturas mensais

Solo R$ 29,90, Equipe R$ 49,90 e Gestão R$ 79,90. /simular é uma simulação isolada. /exemplo permite testar a reserva. Para executar testes locais de agenda sem assinatura use LOCAL_TEST=1 npm start exclusivamente em desenvolvimento. Nunca habilite LOCAL_TEST em produção.

No Lovable, o banco PostgreSQL usa supabase/agenda.sql e a função agenda. A origem pública precisa constar em PUBLIC_URL. No ambiente Cloudflare alternativo, use schema.sql. Sincronize worker.js, billing.js e whatsapp.js em supabase/functions/agenda/ antes do deploy. Configure o webhook do produto apontando para a função agenda/cakto ou /api/cakto no Worker. Guarde CAKTO_SECRET no gerenciador de segredos, valide o evento assinado e só então defina CAKTO_LIVE=true. Sempre inicie o checkout pelo painel para incluir o callback da conta. A ativação exige pedido pago validado. Nunca distribua links de pagamento sem vínculo. Confira a primeira renovação real, cancelamento, estorno, conciliação e limpeza periódica antes de abrir vendas.

## Recursos

| Plano | Profissionais | Serviços | Recursos |
| --- | ---: | ---: | --- |
| Solo | 1 | 5 | Agenda, bloqueios, link, cancelamento e integração opcional |
| Equipe | 4 | 15 | Recursos do Solo e filtro de profissional |
| Gestão | 12 | 40 | Recursos do Equipe e total de atendimentos e receita mensal |

Há um limite de 100 barbearias cadastradas. Novos cadastros são públicos. Para piloto fechado, restrinja o registro por convite antes de divulgar. O número de barbearias não mede o consumo da infraestrutura. Monitore [Workers](https://developers.cloudflare.com/workers/platform/limits/), [D1](https://developers.cloudflare.com/d1/platform/pricing/) e [Meta](https://business.whatsapp.com/products/platform-pricing). Evite planos pagos e provedores intermediários se o orçamento for zero.

## Hospedagem proposta em Workers Free e D1

Use conta própria no plano gratuito e o subdomínio workers.dev. Não execute o deploy em um Worker existente sem revisar o destino. O projeto não cria recursos por conta própria.

```sh
npx wrangler@4 login
npx wrangler@4 d1 create zbarberplus
```

Em wrangler.jsonc, substitua o marcador database_id pelo UUID retornado. Confirme a existência de apenas um binding DB. Se mudar o nome do banco, ajuste os comandos. Use um banco novo.

```sh
npx wrangler@4 d1 execute zbarberplus --remote --file=schema.sql
npx wrangler@4 deploy
```

Teste o link HTTPS, o cadastro, o cancelamento e a reserva simultânea antes de divulgar. Para habilitar a conexão, adicione em wrangler.jsonc a propriedade de nível superior `"vars": {"PUBLIC_URL":"https://zbarberplus.SEU-SUBDOMINIO.workers.dev"}` com a origem exata sem barra final. Gere uma chave privada uma única vez em ambiente seguro. Guarde uma cópia protegida e informe o resultado no prompt do segundo comando.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
npx wrangler@4 secret put WA_KEY
npx wrangler@4 deploy
```

Nunca salve WA_KEY ou credenciais da Meta no Git, em capturas ou no frontend. A perda da chave exige reconectar os números. A limpeza diária é executada pelo cron às 06h UTC. O servidor local executa a limpeza ao iniciar e a cada 24 horas. Nome e telefone são apagados ao concluir ou cancelar, ou na limpeza após 30 dias do agendamento. Antes de abrir a terceiros, valide a retenção, o canal de privacidade, a recuperação de acesso e os backups. O limite por IP é básico e não comprova a titularidade do telefone do cliente.

## Conexão assistida da Meta

O piloto pressupõe um aplicativo Meta e número habilitado na Cloud API por barbearia. Não há leitura de QR ou Embedded Signup. Verifique requisitos de aprovação e permissões da Meta antes do uso com terceiros. Para escalar, priorize o [Embedded Signup](https://developers.facebook.com/docs/whatsapp/embedded-signup/) para evitar digitação manual de segredos.

1. Comece com número de teste e destinatário permitido. Use token com acesso ao número e permissões de gerenciamento e envio do WhatsApp Business. A versão padrão da Graph API é v25.0, ajustável por GRAPH_VERSION.
2. Em **WhatsApp**, informe o ID do número, o token e o segredo do aplicativo no painel HTTPS. O servidor consulta o número na Meta e cifra os dados em repouso com AES-GCM. A consulta não testa o envio.
3. Configure o callback https://SEU-HOST/api/hook/SEU-LINK e o token de verificação mostrado no painel. Assine messages e vincule o aplicativo à conta do WhatsApp Business (WABA). A verificação confirma o callback, sem garantir entrega.
4. Mande uma mensagem de teste de outro telefone. Verifique o recebimento do link certo, abra-o, reserve e confira a agenda. O status de aceite pela Meta não confirma a leitura. Em caso de erro, verifique permissões e expiração do token. Desconectar remove as credenciais armazenadas. Revogue também o token na Meta.
5. O webhook verifica assinatura e número, ignora eventos repetidos e mensagens antigas, limita a resposta a uma a cada 30 minutos por contato e não envia campanhas ou modelos. ATENDENTE e SAIR não recebem a resposta automática. A equipe precisa acompanhar a caixa de entrada. Não há central de atendimento humana integrada.

## Validação

Os testes usam SQLite em memória, simulação da Graph API e renderização de telas com DOM simplificado. Não substituem validação visual em celular e desktop, testes no D1 remoto ou entrega em número real. A fonte distribuída segue a licença em public/OFL.txt.
