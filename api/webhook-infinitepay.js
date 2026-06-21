// ==========================================================================
// /api/webhook-infinitepay — Recebe confirmação de pagamento da InfinitePay
// ==========================================================================
// A InfinitePay chama esta URL automaticamente quando um pagamento é
// aprovado. Atualiza o agendamento correspondente no Firestore para
// statusPagamento: "pago".
//
// IMPORTANTE: responde rápido (a documentação recomenda menos de 1 segundo)
// com 200 OK em caso de sucesso, ou 400 em caso de erro — a InfinitePay
// tenta reenviar automaticamente se receber 400.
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
    const valorPago = corpo.paid_amount;
    const metodoPagamento = corpo.capture_method;
    const transactionNsu = corpo.transaction_nsu;
    const reciboUrl = corpo.receipt_url;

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

    await agendamentoRef.update({
      statusPagamento: "pago",
      pagoEm: admin.firestore.FieldValue.serverTimestamp(),
      metodoPagamentoInfinitePay: metodoPagamento || null,
      valorPagoCentavos: valorPago || null,
      transactionNsuInfinitePay: transactionNsu || null,
      reciboUrlInfinitePay: reciboUrl || null
    });

    res.status(200).json({ recebido: true });
  } catch (erro) {
    console.error("Erro ao processar webhook InfinitePay:", erro);
    res.status(400).json({ erro: "Erro ao processar webhook." });
  }
};
