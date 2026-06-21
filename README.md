# Piscina Vért Ville — API (Vercel Functions)

Backend mínimo responsável só pela integração de pagamento com a InfinitePay.
O site principal (PWA do morador e painel da médica) continua no GitHub Pages,
sem nenhuma mudança — este projeto é só as 2 functions que precisam rodar num
servidor (porque envolvem credenciais e recebimento de webhook).

## O que tem aqui

- `api/criar-checkout.js` — gera o link de pagamento da InfinitePay quando o morador escolhe pagar.
- `api/webhook-infinitepay.js` — recebe a confirmação de pagamento e atualiza o Firestore.
- `api/_firebase-admin.js` — inicialização compartilhada do Firebase Admin SDK (não é uma rota, é um módulo interno).

## Passo a passo de configuração

### 1. Gerar a chave de Service Account do Firebase

1. Acesse o [Firebase Console](https://console.firebase.google.com) → projeto `piscinavertville`
2. Vá em **⚙️ Configurações do projeto** → aba **Contas de serviço**
3. Clique em **Gerar nova chave privada** — isso baixa um arquivo `.json`
4. Abra esse arquivo num editor de texto e copie **todo o conteúdo** (é um JSON em uma única estrutura)

### 2. Criar a InfiniteTag

1. No app InfinitePay, crie a InfiniteTag (handle) da médica, ex: `vertvillepiscina`
2. Guarde esse handle (sem o `$` na frente)

### 3. Importar este repositório na Vercel

1. Suba este repositório pro GitHub (mesma conta `piscinavertville`, repositório separado, ex: `PiscinaVertVille-api`)
2. No painel da Vercel, clique em **Add New → Project**
3. Importe esse repositório
4. **Antes de clicar em Deploy**, configure as variáveis de ambiente (próximo passo)

### 4. Configurar variáveis de ambiente na Vercel

Em **Project Settings → Environment Variables**, adicione:

| Nome | Valor |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Cole todo o conteúdo do arquivo `.json` da Service Account (passo 1), em uma única linha |
| `INFINITEPAY_HANDLE` | A InfiniteTag da médica, ex: `vertvillepiscina` |
| `URL_BASE_API` | A URL pública deste projeto na Vercel, ex: `https://piscinavertville-api.vercel.app` (sem barra no final) |

Depois de adicionar as 3 variáveis, clique em **Deploy**.

### 5. Atualizar o app do morador para chamar a API

No repositório principal (`PiscinaVertVille`), o checkout vai chamar:

```javascript
const resposta = await fetch("https://piscinavertville-api.vercel.app/api/criar-checkout", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    agendamentoId: agendamentoEmCheckout.id,
    nomeMorador: moradorAtual.nome,
    emailMorador: moradorAtual.email,
    telefoneMorador: moradorAtual.telefone,
    valorTotal: agendamentoEmCheckout.valorTotal,
    descricao: "Exame de piscina - Piscina Vért Ville"
  })
});
const dados = await resposta.json();
window.location.href = dados.linkPagamento;
```

(Essa parte já será incluída na próxima atualização do projeto principal.)

## Testando o webhook localmente

Como o webhook precisa de uma URL pública, não é possível testar 100% localmente sem
expor sua máquina (ex: via `ngrok`). O caminho mais simples é testar direto em produção
fazendo um pagamento real de valor baixo (ex: R$ 1,00) e confirmando que o Firestore
atualiza o campo `statusPagamento` para `"pago"`.

## Segurança

- A chave secreta (Service Account do Firebase) **nunca** aparece no código — só existe
  como variável de ambiente dentro da Vercel.
- O endpoint `criar-checkout` não exige nenhuma credencial secreta da InfinitePay (o
  produto "Checkout Integrado" usa só o `handle` público), então não há chave de
  pagamento para proteger nesse fluxo específico.
- O CORS de `criar-checkout.js` está restrito ao domínio do GitHub Pages
  (`https://piscinavertville.github.io`) — outros sites não conseguem chamar essa
  function diretamente do navegador.
- **O webhook valida a confirmação antes de aceitar.** Como o webhook em si não tem
  assinatura/autenticação (qualquer um que descobrisse a URL poderia, em teoria, tentar
  enviar uma confirmação falsa), `webhook-infinitepay.js` SEMPRE chama de volta o
  endpoint oficial `payment_check` da InfinitePay para confirmar que o pagamento é real
  antes de marcar qualquer agendamento como pago. Além disso, valida que o valor pago é
  igual ou maior que o valor esperado do agendamento, rejeitando confirmações com valor
  divergente.
