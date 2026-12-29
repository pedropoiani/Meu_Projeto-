// Preenche os emuladores locais com um administrador e um motorista. Senha de ambos: leite123
const auth = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo'
const banco = 'http://127.0.0.1:8080/v1/projects/demo-coleta/databases/(default)/documents'

async function usuario(email, nome, papel) {
  const conta = await (await fetch(auth, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'leite123', returnSecureToken: true }),
  })).json()
  if (!conta.localId) throw new Error(`${email}: ${conta.error?.message}`)
  const r = await fetch(`${banco}/usuarios/${conta.localId}`, {
    method: 'PATCH',
    // "Bearer owner" só existe no emulador e ignora as regras.
    headers: { 'content-type': 'application/json', authorization: 'Bearer owner' },
    body: JSON.stringify({ fields: {
      nome: { stringValue: nome }, email: { stringValue: email }, matricula: { stringValue: '1001' },
      papel: { stringValue: papel }, ativo: { booleanValue: true },
      criadoEm: { timestampValue: new Date().toISOString() },
    } }),
  })
  if (!r.ok) throw new Error(await r.text())
  console.log(`${papel}: ${email} / leite123`)
}

await usuario('admin@exemplo.com', 'Administração', 'admin')
await usuario('motorista@exemplo.com', 'Motorista de Teste', 'motorista')
