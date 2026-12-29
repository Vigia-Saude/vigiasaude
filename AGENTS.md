# Desenvolvimento e publicação do Vigia

Trabalhe neste repositório, normalmente na branch `developer`. O Chat é outro repositório em `../ChatBot`; altere-o somente quando a tarefa exigir. Leia também `docs/fluxo-desenvolvimento-publicacao.md`.

O ambiente local usa exclusivamente o banco DEV da VPS (`vigia_dev`), por túnel privado persistente (`VigiaChatDevTunnel` na porta `127.0.0.1:15532`), iniciado automaticamente no logon do Windows sem precisar abrir o Gerenciador. Os arquivos `server/.env` e `.env.local` já contêm configuração DEV e são ignorados pelo Git. Não imprima valores, copie credenciais de produção ou substitua essas configurações por arquivos antigos. Se o túnel estiver desconectado, o banco local ficará indisponível; não use produção como fallback.

Mudanças de estrutura precisam de migrações SQL versionadas em `server/prisma/migrations`. Não edite uma migração já aplicada. Uma alteração feita somente pelo painel do banco não é transportada para produção. Não inclua dados de teste nas migrações. Nunca execute reset, seed ou db push contra produção. Antes de executar ferramentas de banco, confira `APP_ENV=development` e a identidade do banco DEV sem revelar credenciais.

Ao terminar, teste, confira `git status` e faça commit apenas dos arquivos da tarefa na branch `developer`. Não inclua PDFs, pacientes, `.env`, tokens ou diretórios gerados. Não descarte modificações que pertencem ao usuário.

## Publicação DEV (`developer`) vs. Produção (`main`)

- **Desenvolvimento (`developer`):** quando o proprietário solicitar, o commit na `developer`, o `git push origin developer` e a publicação direta no **DEV online** (API DEV na VPS `/opt/vigia-chat-development` + Frontend Preview DEV na Vercel `https://vigiasaude-git-developer-tiscinovacoes-projects.vercel.app`) podem ser executados diretamente via:
  `node "C:\Users\gianc\.codex\vigia-chat-release-manager\publish-vigia-dev.mjs"`
  *(Sem necessidade de abrir o painel do Gerenciador Vigia e Chat para liberar DEV.)*
- **Produção (`main`):** permanece **100% isolada e protegida**. Nunca faça push para `main`, nem toque no banco de produção (`oxanubfolkoulklrhrpr`), na API de produção (`api.13.140.41.170.sslip.io`) ou no domínio de produção (`vigiasaude-brown.vercel.app`) sem autorização explícita pelo fluxo controlado do proprietário no Gerenciador. Push de código não é autorização para publicar produção.

O WhatsApp DEV ainda está bloqueado até a configuração do número de teste. Não use números ou tokens reais de produção para testar. Preserve a fila e os pacientes reais em produção.
