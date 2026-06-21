// ==========================================================================
// /api/criar-checkout — Gera um link de pagamento InfinitePay
// ==========================================================================
// Chamado pelo app do morador (index.html) na tela de checkout.
// Recebe os dados do agendamento já criado no Firestore e devolve o link
// de pagamento pronto da InfinitePay, pra onde o morador é redirecionado.
//
// Variáveis de ambiente necessárias (configurar no painel da Vercel):
//   INFINITEPAY_HANDLE = a InfiniteTag da médica (sem o $), ex: "vertvillepiscina"
//   URL_BASE_API = a URL pública deste projeto na Vercel, ex: "https://piscinavertville-api.vercel.app"
//                  (sem barra no final — usada para montar a webhook_url)
// ==========================================================================

const ALLOWED_ORIGIN = "https://piscinavertville.github.io";

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ erro: "Método não permitido." });
    return;
  }

  try {
    const { agendamentoId, nomeMorador, emailMorador, telefoneMorador, valorTotal, descricao } = req.body;

    if (!agendamentoId || !valorTotal || valorTotal <= 0) {
      res.status(400).json({ erro: "Dados do agendamento inválidos." });
      return;
    }

    const handle = process.env.INFINITEPAY_HANDLE;
    if (!handle) {
      res.status(500).json({ erro: "Configuração de pagamento ausente no servidor." });
      return;
    }

    const valorEmCentavos = Math.round(valorTotal * 100);

    const payload = {
      handle,
      order_nsu: agendamentoId,
      redirect_url: `${ALLOWED_ORIGIN}/PiscinaVertVille/?pagamento=concluido`,
      webhook_url: `${process.env.URL_BASE_API}/api/webhook-infinitepay`,
      items: [
        {
          quantity: 1,
          price: valorEmCentavos,
          description: descricao || "Exame de piscina - Piscina Vért Ville"
        }
      ]
    };

    if (nomeMorador && emailMorador) {
      payload.customer = {
        name: nomeMorador,
        email: emailMorador,
        ...(telefoneMorador ? { phone_number: telefoneMorador } : {})
      };
    }

    const respostaInfinitePay = await fetch("https://api.checkout.infinitepay.io/links", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const dadosResposta = await respostaInfinitePay.json();

    if (!respostaInfinitePay.ok) {
      console.error("Erro da InfinitePay:", dadosResposta);
      res.status(502).json({ erro: "Não foi possível gerar o link de pagamento." });
      return;
    }

    res.status(200).json({
      linkPagamento: dadosResposta.url || dadosResposta.link || dadosResposta.checkout_url,
      raw: dadosResposta
    });
  } catch (erro) {
    console.error("Erro ao criar checkout:", erro);
    res.status(500).json({ erro: "Erro interno ao gerar o pagamento." });
  }
};
