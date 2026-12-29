# Coleta de Leite (web)

Versão web dos apps Android `Coleta_de_Leite` (motorista) e `coleta_de_leite_administrador`, reunidos em um só sistema. É um PWA: instala no celular e funciona sem internet.

- **Motorista:** inicia rotas, registra, retifica e exclui coletas, com ou sem sinal.
- **Administrador:** cadastra, libera e bloqueia motoristas e consulta rotas e coletas.

## Testar no computador

Precisa de Node 22 e Java 21. Não precisa de conta no Firebase. Rode cada comando em um terminal, a partir desta pasta:

```bash
npm install
```

```bash
npm run emuladores
```

```bash
npm run popular
```

```bash
npm run dev:emuladores
```

Entre com `motorista@exemplo.com` ou `admin@exemplo.com`, senha `leite123`. Os dados somem ao fechar os emuladores. Em modo de desenvolvimento a página não abre sem internet; para testar isso, use `npx vite build --mode emuladores` e `npm run preview`.

## Colocar no ar

1. No [console do Firebase](https://console.firebase.google.com), crie um projeto, ative **Authentication** (e-mail e senha) e o **Firestore**, e registre um app Web.
2. Copie `.env.example` para `.env` e preencha com os dados do app Web.
3. Publique, trocando `SEU-PROJETO` pelo ID do projeto:

```bash
npx firebase login
```

```bash
npm run build && npx firebase deploy --project SEU-PROJETO --only firestore,hosting
```

4. Crie o primeiro administrador: cadastre-se pelo app e, no console do Firestore, abra seu documento em `usuarios` e mude `papel` para `admin` e `ativo` para `true`.

## Como o offline funciona

- O primeiro acesso exige internet. Depois disso a sessão e os últimos 90 dias ficam no aparelho.
- O que é registrado sem sinal fica no aparelho e é enviado quando a internet volta, com o app aberto.
- Limpar os dados do navegador apaga o que ainda não foi enviado. No iPhone, instale o app na tela de início: o Safari pode apagar dados de sites não instalados.
- Bloquear um motorista faz o servidor recusar os registros dele que ainda não foram enviados.

## Testes

```bash
npm test
```

```bash
npm run test:regras
```

O segundo usa a porta 8080; feche os emuladores antes.
