import { deleteApp, initializeApp } from 'firebase/app'
import {
  connectAuthEmulator, createUserWithEmailAndPassword, getAuth, inMemoryPersistence, initializeAuth,
} from 'firebase/auth'
import {
  connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
} from 'firebase/firestore'

const env = import.meta.env
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}
if (!config.apiKey || !config.projectId) {
  document.body.textContent = 'Falta configurar o Firebase: copie .env.example para .env e preencha.'
  throw new Error('Configuração do Firebase ausente')
}
const emuladores = env.VITE_USAR_EMULADORES === 'true'

const app = initializeApp(config)
export const auth = getAuth(app)
// Guarda dados e envios pendentes no aparelho (IndexedDB), mesmo com o app fechado.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})
if (emuladores) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}

/** Cria a conta em uma instância separada, para não derrubar a sessão do administrador. */
export async function criarContaDeMotorista(email: string, senha: string) {
  const outro = initializeApp(config, `cadastro-${Date.now()}`)
  try {
    const outroAuth = initializeAuth(outro, { persistence: inMemoryPersistence })
    if (emuladores) connectAuthEmulator(outroAuth, 'http://127.0.0.1:9099', { disableWarnings: true })
    return (await createUserWithEmailAndPassword(outroAuth, email, senha)).user.uid
  } finally {
    await deleteApp(outro)
  }
}

export function mensagemDeErro(e: unknown) {
  const codigo = (e as { code?: string })?.code ?? ''
  const mensagens: Record<string, string> = {
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/user-not-found': 'E-mail ou senha incorretos.',
    'auth/wrong-password': 'E-mail ou senha incorretos.',
    'auth/user-disabled': 'Esta conta está desativada. Fale com o administrador.',
    'auth/invalid-email': 'Confira o e-mail digitado.',
    'auth/email-already-in-use': 'Este e-mail já tem cadastro.',
    'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
    'auth/too-many-requests': 'Muitas tentativas. Espere alguns minutos e tente de novo.',
    'auth/network-request-failed': 'Sem internet. Para entrar pela primeira vez é preciso ter sinal.',
    'permission-denied': 'O servidor recusou esta alteração. Confira com o administrador se seu acesso está ativo.',
  }
  return mensagens[codigo] ?? `Não foi possível concluir. ${codigo || 'Tente de novo.'}`
}
