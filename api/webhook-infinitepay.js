// ==========================================================================
// /api/webhook-infinitepay — Recebe confirmação de pagamento da InfinitePay
// ==========================================================================
// A InfinitePay chama esta URL automaticamente quando um pagamento é
// aprovado. Antes de marcar o agendamento como pago, este código VALIDA
// a informação de volta com a própria InfinitePay (endpoint payment_check),
// para garantir que a chamada não foi falsificada por terceiros — o
// webhook por si só não tem assinatura/autenticação, então confiar nele
// sem confirmação seria uma falha de segurança.
//
// IMPORTANTE: responde rápido (a documentação recomenda menos de 1 segundo)
// com 200 OK em caso de sucesso, ou 400 em caso de erro — a InfinitePay
// tenta reenviar automaticamente se receber 400.
//
// Variáveis de ambiente necessárias (além das já configuradas):
//   INFINITEPAY_HANDLE = mesma variável já usada em criar-checkout.js
// ==========================================================================

const { obterFirestore, admin } = require("./_firebase-admin");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ erro: "Método não permitido." });
    return;
  }

  try {
    const corpo = req.body;
    const orderNsu = corpo.order_nsu;
    const transactionNsu = corpo.transaction_nsu;
    const invoiceSlug = corpo.invoice_slug;

    if (!orderNsu) {
      console.error("Webhook recebido sem order_nsu:", corpo);
      res.status(400).json({ erro: "order_nsu ausente." });
      return;
    }

    const db = obterFirestore();
    const agendamentoRef = db.collection("agendamentos").doc(orderNsu);
    const doc = await agendamentoRef.get();

    if (!doc.exists) {
      console.error("Agendamento não encontrado para order_nsu:", orderNsu);
      // Responde 200 mesmo assim — não é um erro que a InfinitePay deva reenviar,
      // é um problema do nosso lado que já foi logado para investigação.
      res.status(200).json({ recebido: true, aviso: "Agendamento não encontrado." });
      return;
    }

    const agendamento = doc.data();

    // ---- VALIDAÇÃO DE SEGURANÇA: confirma com a InfinitePay antes de aceitar ----
    const confirmacao = await confirmarPagamentoNaInfinitePay({
      orderNsu,
      transactionNsu,
      invoiceSlug
    });

    if (!confirmacao.success || !confirmacao.paid) {
      console.error("payment_check não confirmou pagamento para order_nsu:", orderNsu, confirmacao);
      res.status(400).json({ erro: "Pagamento não confirmado pela InfinitePay." });
      return;
    }

    // ---- VALIDAÇÃO DE SEGURANÇA: o valor pago confere com o valor esperado? ----
    const valorEsperadoCentavos = Math.round((agendamento.valorTotal || 0) * 100);
    const valorPagoCentavos = confirmacao.paid_amount || confirmacao.amount || 0;

    if (valorEsperadoCentavos > 0 && valorPagoCentavos < valorEsperadoCentavos) {
      console.error(
        "Valor pago menor que o esperado:",
        "esperado:", valorEsperadoCentavos,
        "pago:", valorPagoCentavos,
        "order_nsu:", orderNsu
      );
      res.status(400).json({ erro: "Valor pago não corresponde ao valor esperado." });
      return;
    }

    await agendamentoRef.update({
      statusPagamento: "pago",
      pagoEm: admin.firestore.FieldValue.serverTimestamp(),
      metodoPagamentoInfinitePay: confirmacao.capture_method || null,
      valorPagoCentavos: valorPagoCentavos || null,
      transactionNsuInfinitePay: transactionNsu || null,
      reciboUrlInfinitePay: corpo.receipt_url || null
    });

    res.status(200).json({ recebido: true });
  } catch (erro) {
    console.error("Erro ao processar webhook InfinitePay:", erro);
    res.status(400).json({ erro: "Erro ao processar webhook." });
  }
};

/**
 * Confirma o pagamento diretamente com a InfinitePay usando o endpoint
 * payment_check, em vez de confiar apenas no corpo do webhook recebido.
 */
async function confirmarPagamentoNaInfinitePay({ orderNsu, transactionNsu, invoiceSlug }) {
  const handle = process.env.INFINITEPAY_HANDLE;

  const payload = {
    handle,
    order_nsu: orderNsu
  };
  if (transactionNsu) payload.transaction_nsu = transactionNsu;
  if (invoiceSlug) payload.slug = invoiceSlug;

  const resposta = await fetch("https://api.checkout.infinitepay.io/payment_check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  if (!resposta.ok) {
    const erroTexto = await resposta.text();
    console.error("payment_check falhou:", resposta.status, erroTexto);
    return { success: false, paid: false };
  }

  return resposta.json();
}
