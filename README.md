# Lembrar — v1.0.0

Assistente pessoal de organização por voz, criado para uso privado em família. O projeto mantém a identidade visual aprovada (Azul Comando `#10243E`, Névoa de Aço `#E2E7ED`, Âmbar Latão `#E0A24A`), tipografia Space Grotesk e IBM Plex Sans, fundo visual integrado e abertura animada.

## O que já está implementado

- Login real por e-mail e senha (Supabase Auth), encerramento de sessão e recuperação de senha.
- Registro de tarefas por texto ou gravação no microfone. A Groq transcreve áudio pt-BR e separa as ações.
- Conversa de confirmação: o aplicativo pergunta as informações de agendamento que estejam faltando, permite responder por voz ou texto, ou escolher dia/horário nos campos.
- Tarefas, compromissos e ideias; edição, conclusão, exclusão, busca, filtros, agenda e ideias sem data.
- Área familiar com convite de uso único (o código é rotacionado após o ingresso). Compartilhe e atribua tarefas, sem expor as tarefas pessoais.
- Web Push privado, por aparelho, quando o lembrete vence. A mensagem na tela bloqueada é genérica.
- PWA instalável no iPhone e no Android, responsiva, com ícones e animação de abertura.
- Testes de validação e da base PostgreSQL (incluindo isolamento por RLS e processamento de lembretes).
- Sem serviços pagos obrigatórios: é possível iniciar com hospedagem Vercel Hobby, Supabase Free e Groq Free, enquanto as cotas forem suficientes.

**Não é um mockup:** as integrações estão implementadas. Para funcionar, é necessário criar as contas de serviço e configurar as chaves. Não incluímos segredos nem executamos uma publicação na conta do usuário. A captura e notificação precisam de HTTPS, permissões e dispositivos compatíveis. O teste de ponta a ponta com as contas reais ainda depende desse provisionamento.

## 1. Pré-requisitos

- Node.js 22 (o build também foi validado com Node.js 24).
- Conta de uso pessoal na Vercel: https://vercel.com
- Projeto Supabase: https://supabase.com
- Conta gratuita Groq: https://console.groq.com
- Opcional: GitHub para publicar por integração Git.

## 2. Supabase — banco e autenticação

1. Crie um projeto Supabase.
2. No SQL Editor, execute o arquivo `supabase/001_schema.sql` inteiro uma única vez (base nova). Ele cria tabelas, restrições, funções, gatilho de perfil, permissões e RLS. Não desligue a segurança de linha.
3. Em Authentication → Users, cadastre os dois usuários (Leandro e Stephany), com e-mails e senhas fortes, em um fluxo privado. Use o recurso de confirmação de e-mail ou a opção administrativa de confirmação apropriada. Desative o cadastro público de novos usuários nas configurações de Auth, se o objetivo for apenas a família.
4. Anote a URL do projeto e a chave pública publishable/anon. A chave `service_role` deve ficar exclusivamente no servidor (API de lembretes).
5. Para recuperação de senha, configure Site URL e Redirect URLs da autenticação para a URL HTTPS final da Vercel. Adicione o endereço local somente durante desenvolvimento. O envio de e-mails depende da configuração do Supabase (SMTP e cotas aplicáveis).
6. Após cada login, o nome pode ser configurado em Menu → Configurações → Privacidade e senha. Para compartilhar, abra Família → Criar espaço familiar, envie o código pelo canal de sua escolha e faça a segunda conta ingressar.

O arquivo SQL foi executado em um PostgreSQL local em memória (PGlite), com papéis e identidade de autenticação de teste. Validações reais em uma instância Supabase são recomendadas antes de uso definitivo. O código de convite é aleatório e rotacionado após cada uso; não divulgue o código publicamente.

## 3. Groq — voz e IA

Crie sua chave no console da Groq. Mantenha a conta no plano gratuito caso não queira cobranças. O servidor usa:

- `whisper-large-v3-turbo` (português, transcrição);
- `qwen/qwen3.8-27b` (interpretação estruturada JSON).

Os modelos podem ser alterados pelas variáveis de ambiente. O modelo de texto precisa aceitar JSON Schema estrito e a opção de raciocínio usada pela rota; se um modelo for descontinuado, atualize a variável e teste a compatibilidade.

A gravação é limitada a 60 segundos por vez, com limite de 2,8 MB antes de envio à Vercel. Se houver mais tarefas, faça outra captura. A cota interna permite até 40 chamadas de IA por dia e por conta (transcrição, interpretação de tarefa e interpretação de resposta contam individualmente). Isso não substitui os limites da própria Groq. O registro manual continua disponível mesmo quando a cota da IA acaba.

Não se deve registrar informação sigilosa do trabalho ou dados sensíveis sem avaliar a política de tratamento da Groq e do Supabase. O aplicativo não salva os arquivos de áudio; o arquivo é enviado à Groq para transcrição. A mensagem enviada para interpretação também é processada externamente. As tarefas são armazenadas no Supabase e acessadas pelo login.

## 4. Variáveis de ambiente

Copie `.env.example` para `.env.local` para desenvolvimento. Não adicione `.env.local` ao Git.

| Variável | Valor |
|---|---|
| VITE_SUPABASE_URL | URL do projeto |
| VITE_SUPABASE_ANON_KEY | Chave pública publishable/anon |
| VITE_VAPID_PUBLIC_KEY | Chave pública VAPID (opcional inicialmente) |
| SUPABASE_URL | Mesma URL |
| SUPABASE_ANON_KEY | Mesma chave pública |
| SUPABASE_SERVICE_ROLE_KEY | Chave privada service_role, **somente servidor** |
| GROQ_API_KEY | Chave privada Groq, **somente servidor** |
| GROQ_TRANSCRIPTION_MODEL | whisper-large-v3-turbo |
| GROQ_CHAT_MODEL | qwen/qwen3.8-27b |
| VAPID_PUBLIC_KEY | Mesma chave pública VAPID |
| VAPID_PRIVATE_KEY | Chave privada VAPID |
| VAPID_SUBJECT | mailto:seu-email@exemplo.com |
| CRON_SECRET | String aleatória de pelo menos 24 caracteres |

As variáveis `VITE_` são incluídas no navegador; nunca coloque uma chave privada nelas. O servidor verifica a identidade do usuário antes de acessar a IA. As políticas do Supabase restringem a visibilidade dos dados.

## 5. Instalação e publicação

Na pasta `lembrar`:

```bash
npm ci
npm test
npm run build
```

Para desenvolvimento apenas da interface, execute `npm run dev`. As rotas `/api` não são executadas pelo Vite sozinho. Para testar o fluxo de IA localmente, utilize Vercel CLI no diretório:

```bash
npx vercel dev
```

Para publicar, suba **somente o conteúdo da pasta lembrar** para um repositório Git privado, importe-o no painel da Vercel, selecione o framework Vite e configure todas as variáveis no painel (Settings → Environment Variables). A configuração `vercel.json` já define o build e a pasta dist. Não publique o banco, as credenciais, a pasta node_modules ou arquivos .env.

Se preferir usar a CLI: `npx vercel` para vincular, ajuste as variáveis e depois `npx vercel --prod`.

Após a implantação, configure a URL de recuperação de senha do Supabase e confira a página de login pelo domínio público. Alterações nas variáveis VITE exigem novo deploy.

## 6. Notificações Web Push

1. Dentro da pasta do projeto, gere uma dupla de chaves VAPID:
   ```bash
   npm run vapid
   ```
2. Configure a chave pública em VITE_VAPID_PUBLIC_KEY e VAPID_PUBLIC_KEY; a privada somente em VAPID_PRIVATE_KEY. Configure VAPID_SUBJECT com um e-mail válido.
3. Gere um CRON_SECRET, por exemplo com `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Configure-o na Vercel.
4. Depois do deploy, habilite Cron/pg_cron, pg_net e Vault no Supabase se necessário. Abra `supabase/002_scheduler.sql`, substitua a URL de lembretes e o CRON_SECRET, e execute no SQL Editor (uma vez). O segredo é salvo no Vault. O agendador chama a rota da Vercel a cada minuto, evitando depender da periodicidade de Cron do plano Hobby.
5. Em cada celular, instale/abra o aplicativo PWA e acesse Configurações → Notificações. Autorize a permissão. Crie uma tarefa de teste com alguns minutos de antecedência.
6. No Supabase, consulte a execução do Cron, a tabela `reminder_deliveries` e os logs da função Vercel se precisar investigar atrasos.

A notificação é enviada para os aparelhos inscritos do responsável pela tarefa, aproximadamente no horário, conforme a fila de agendamento, permissões, rede e funcionamento dos serviços. Retentativas limitadas são feitas em caso de falha temporária; avisos expirados após duas horas não são enviados. Nenhum texto de tarefa é exibido na tela bloqueada. Os planos gratuitos podem mudar, atingir cotas ou pausar uma instância inativa; notificações não são garantia de horário exato. Configure o plano pago apenas se realmente desejar.

- **iPhone:** abra pela versão HTTPS no Safari → Compartilhar → Adicionar à Tela de Início. Abra o PWA instalado e solicite a permissão (Web Push em iOS 16.4+).
- **Samsung/Android:** abra pelo Chrome → menu → Instalar aplicativo ou Adicionar à tela inicial. Abra o PWA e ative as notificações.
- O registro por voz depende de MediaRecorder, permissão de microfone e HTTPS; texto manual funciona quando o microfone ou IA não estiverem disponíveis.
- Respostas faladas utilizam a síntese do aparelho, quando disponível; não há custo de API para a voz de resposta.

## 7. Testes e estrutura

```
lembrar/
  index.html                  Interface mobile, menu glass e abertura animada
  src/main.js                 Estado, autenticação, tarefas, agenda, família, voz e push
  src/style.css               Identidade visual
  src/model.js                Datas e funções de apresentação
  public/assets/              Fundo e fontes locais licenciadas
  public/icons/               Ícones PWA
  public/sw.js                Service worker e recebimento de notificações
  public/manifest.webmanifest
  api/voice.js                Função Vercel; integração Groq protegida
  api/reminders.js            Função Vercel; processamento de lembretes
  server/validation.js        Validação do retorno da IA e endpoints push
  supabase/001_schema.sql     Banco, RLS, funções e gatilhos
  supabase/002_scheduler.sql Agendamento com segredo no Vault
  tests/                      Testes Node e Postgres local
  .env.example               Modelo sem credenciais
  vercel.json
  package.json
  package-lock.json
```

O projeto utiliza JavaScript modular + Vite, mantendo o layout do protótipo aprovado sem converter para React apenas por conveniência. Não há dependência obrigatória de uma segunda hospedagem, nem necessidade de uma máquina ligada em casa. Os dados são sincronizados ao voltar ao aplicativo e periodicamente enquanto aberto. O app não opera tarefas offline nesta versão. Repetições automáticas, integrações de calendário externo e redesenhos do fluxo são melhorias futuras, não fazem parte do MVP entregue.

Validação: build de produção, testes de isolamento RLS em Postgres local e teste da navegação/login/cadastro/conclusão de tarefa em navegador mobile simulado, usando respostas simuladas de Supabase e Groq. A implantação completa e o recebimento de push em dispositivos físicos exigem as credenciais e configuração descritas acima.

## Referências técnicas

- Supabase Auth: https://supabase.com/docs/reference/javascript/auth-signinwithpassword
- Supabase Cron e pg_net: https://supabase.com/docs/guides/cron
- Groq Speech-to-Text: https://console.groq.com/docs/speech-to-text
- Groq Structured Outputs: https://console.groq.com/docs/structured-outputs
- Vercel Functions Limits: https://vercel.com/docs/functions/limitations
- WebKit Web Push: https://webkit.org/blog/13878/
