# Forge Store BR

Loja em React, Vite, Three.js e React Three Fiber. O Worker serve o frontend por Static Assets. O D1 guarda o catálogo, os metadados do acervo e as sessões. O R2 privado guarda as prévias STL opcionais e as miniaturas geradas a partir delas.

## Prévia local

Com Node.js 24 ou posterior:

```powershell
npm ci
npm run dev
```

Abra [a loja](http://127.0.0.1:4173/), [a galeria](http://127.0.0.1:4173/#galeria) ou [o painel](http://127.0.0.1:4173/#painel). O Wrangler usa D1 e R2 locais em `.wrangler/state`. Após alterar o frontend, execute `npm run build` para atualizar os arquivos servidos. Para validar as migrações e a API em uma instância descartável do Worker, execute `npm run test:worker` depois do build.

### Conta do responsável

Na raiz do projeto, informe o e-mail e uma senha única de 15 a 128 caracteres nos prompts locais. O terminal oculta a senha.

```powershell
pwsh -NoProfile -File scripts/provision.ps1
```

Reinicie a prévia após configurar `.dev.vars`. O painel tem uma única conta, sem cadastro público. O script grava o verificador scrypt, e a senha não vai para o Git. Repetir o provisionamento troca o verificador e invalida as sessões anteriores. A sessão dura oito horas e usa cookie `HttpOnly`, com `Secure` em HTTPS.

## Catálogo e acervo

- Em **Catálogo** no painel, edite produtos, imagens, variações e links confirmados dos anúncios. As variações sem link próprio usam o anúncio do produto.
- Em **Gerenciar acervo**, cadastre título, descrição, miniatura e o link HTTPS público do modelo. Para começar, publique o STL completo no Google Drive e habilite a visualização ou o download para quem tiver o link. Também é possível usar a página do modelo no MakerWorld ou Printables. Prefira uma URL de imagem pública para a miniatura. Imagens incluídas no projeto em `public/media/` são aceitas pelo nome do arquivo após o build.
- Para incluir uma prévia interativa, carregue uma cópia STL leve em ASCII ou binário, até 4 MB e 65 mil triângulos, com Z para cima. O Worker gera uma miniatura e uma geometria normalizada para o visualizador. A geometria só é carregada quando o visitante abre a prévia. Uma geometria enviada ao navegador pode ser extraída.
- As migrações inserem três produtos e um modelo ilustrativos em bancos novos. Podem ser editados ou removidos pelo painel. O banco SQLite antigo foi preservado em `var/`; os exemplos têm os mesmos IDs no D1.

## Primeiro deploy

1. Na sua conta Cloudflare, habilite Workers e R2. Provisione um D1, um bucket R2 **privado** e o subdomínio `workers.dev` da conta. Anote o ID de conta, o nome e UUID do D1 e o nome do bucket. Use um plano Workers com CPU suficiente para processar a prévia 3D opcional e o hash de senha. [Static Assets](https://developers.cloudflare.com/workers/static-assets/binding/) · [Migrações D1](https://developers.cloudflare.com/d1/reference/migrations/) · [R2 em Workers](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/) · [Limites Workers](https://developers.cloudflare.com/workers/platform/limits/)
2. No GitHub Desktop, selecione o repositório local Forge na branch `main`, clique em **Publish repository** e mantenha **Keep this code private** se quiser um repositório privado. Essa ação cria o remoto e envia a branch. Para configurar o ambiente antes do primeiro push, crie um repositório vazio no site do GitHub, adicione a URL como `origin` e use **Publish branch** no Desktop.
3. Em **Settings → Environments → production** do repositório, cadastre o segredo `CLOUDFLARE_API_TOKEN` e as variáveis `CLOUDFLARE_ACCOUNT_ID`, `CF_D1_DATABASE_ID`, `CF_D1_DATABASE_NAME` e `CF_R2_BUCKET_NAME`. Restrinja o token à conta de destino. O primeiro deploy requer **Admin** no produto Workers para criar o Worker, além de acesso de escrita ao D1 para as migrações. Depois, reduza o acesso Workers para **Editor** no Worker existente. A aplicação acessa o bucket privado pela vinculação R2. Restrinja o ambiente a `main` quando o plano do GitHub oferecer essa opção. [Cloudflare e GitHub Actions](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) · [Permissões Cloudflare](https://developers.cloudflare.com/workers/authorization/)
4. Abra **Actions → Forge Store BR** e confirme que os jobs `validate` e `deploy` passaram. Se configurou o ambiente após o push, use **Run workflow**, selecione `main` e execute novamente. O job `deploy` aplica as migrações pendentes no D1 antes de publicar o Worker. PRs executam apenas a validação.
5. Depois do primeiro deploy, gere a configuração local de produção com as mesmas três variáveis `CF_D1_DATABASE_ID`, `CF_D1_DATABASE_NAME` e `CF_R2_BUCKET_NAME` e execute o provisionamento remoto. Use uma sessão Wrangler autenticada na conta de destino e uma senha de produção diferente da provisória. O segredo fica no Cloudflare e o acesso funciona pelo `/#painel` do endereço publicado.

```powershell
node scripts/cloud-config.js
pwsh -NoProfile -File scripts/provision.ps1 -Remote
```

O primeiro deploy funciona com catálogo e acervo públicos antes de provisionar a conta. O painel só aceita login depois da configuração do segredo. O arquivo gerado `.wrangler.production.json` e as credenciais locais são ignorados pelo Git.
