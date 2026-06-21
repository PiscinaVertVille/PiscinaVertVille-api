// ==========================================================================
// _firebase-admin.js — Inicialização compartilhada do Firebase Admin SDK
// ==========================================================================
// Usado pelas Vercel Functions para ler/escrever no Firestore com
// privilégios administrativos (necessário para o webhook confirmar
// pagamentos sem depender das regras de segurança do cliente).
//
// A credencial (Service Account) NUNCA fica no código — vem de uma
// variável de ambiente configurada no painel da Vercel:
//   FIREBASE_SERVICE_ACCOUNT_JSON = conteúdo completo do arquivo JSON
//   da Service Account, em uma única linha.
//
// Como gerar essa chave:
// 1. Firebase Console > seu projeto > ⚙️ Configurações do projeto
// 2. Aba "Contas de serviço" (Service Accounts)
// 3. Clique em "Gerar nova chave privada" — baixa um arquivo .json
// 4. Copie TODO o conteúdo desse arquivo e cole como valor da variável
//    de ambiente FIREBASE_SERVICE_ACCOUNT_JSON no painel da Vercel
//    (Project Settings > Environment Variables)
// ==========================================================================

const admin = require("firebase-admin");

function obterFirestore() {
  if (!admin.apps.length) {
    const credenciais = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
    admin.initializeApp({
      credential: admin.credential.cert(credenciais)
    });
  }
  return admin.firestore();
}

module.exports = { obterFirestore, admin };
