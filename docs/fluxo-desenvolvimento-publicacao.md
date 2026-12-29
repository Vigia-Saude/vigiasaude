# Como trabalhar com os ambientes

## Desenvolvimento local e DEV online (`developer`)

1. O túnel privado para o banco DEV (`vigia_dev` em `127.0.0.1:15532`) é mantido automaticamente pela tarefa agendada **`VigiaChatDevTunnel`** no logon do Windows (sem precisar abrir o Gerenciador). O Vigia local roda com API em `http://127.0.0.1:3101` e frontend Vite em `http://127.0.0.1:5174` (ou `3000` se estiver livre).
2. Altere e teste contra o banco DEV. Se mudar estrutura do banco, crie uma nova migração Prisma SQL versionada em `server/prisma/migrations` e aplique somente em DEV (`npx prisma migrate deploy`). Registros usados para teste permanecem apenas no DEV.
3. Faça commit somente dos arquivos da tarefa na branch `developer` e envie com `git push origin developer`.
4. Para publicar o commit atual da branch `developer` no **DEV online** (API DEV na VPS + Frontend Preview DEV na Vercel em `https://vigiasaude-git-developer-tiscinovacoes-projects.vercel.app`), execute diretamente:

   ```powershell
   node "C:\Users\gianc\.codex\vigia-chat-release-manager\publish-vigia-dev.mjs"
   ```

   O script exporta exatamente o commit `HEAD` da `developer`, executa build/testes/migrações/schema-diff e healthcheck na VPS DEV (`/opt/vigia-chat-development`), publica o frontend preview DEV na Vercel e aponta o alias `vigiasaude-git-developer-tiscinovacoes-projects.vercel.app`.

## Produção (`main`)

5. **Produção continua separada e protegida:** somente pelo botão explícito **Publicar produção** no painel **Gerenciador Vigia e Chat** (Área de Trabalho, usando o mesmo commit verificado no DEV, com backup e checagem de migrações). Nunca execute reset, seed ou db push contra produção.

Chaves, logs privados e histórico ficam em `C:/Users/gianc/.codex/vigia-chat-release-manager`. Não versione nem compartilhe esse diretório.
