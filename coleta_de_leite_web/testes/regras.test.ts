import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import {
  Timestamp, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where,
} from 'firebase/firestore'
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'

let env: RulesTestEnvironment
const agora = Timestamp.now()
const perfil = (papel: string, ativo = true, email = 'x@x.com') => ({ nome: 'X', email, matricula: '1', papel, ativo, criadoEm: agora })
const rota = (motoristaId: string) => ({ motoristaId, nome: 'Norte', tipo: 'Rota Normal', capacidade: 5000, data: '2026-01-05', criadoEm: agora })
const coleta = (motoristaId: string, rotaId = 'r1') => ({
  motoristaId, rotaId, produtor: 'João', litros: 300, medida: 42.5, temperatura: '4°C', alizarol: 'Aprovado',
  amostra: '1', compartimento: '1', observacao: '', retificado: false, coletadoEm: agora,
})
const como = (uid: string) => env.authenticatedContext(uid, { email: `${uid}@x.com` }).firestore()

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-coleta', firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  })
})
afterAll(() => env.cleanup())
beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore()
    await setDoc(doc(db, 'usuarios/adm'), perfil('admin'))
    await setDoc(doc(db, 'usuarios/ana'), perfil('motorista'))
    await setDoc(doc(db, 'usuarios/bia'), perfil('motorista'))
    await setDoc(doc(db, 'usuarios/off'), perfil('motorista', false))
    await setDoc(doc(db, 'rotas/r1'), rota('ana'))
    await setDoc(doc(db, 'coletas/c1'), coleta('ana'))
  })
})

test('sem login não lê nada', async () => {
  const db = env.unauthenticatedContext().firestore()
  await assertFails(getDoc(doc(db, 'rotas/r1')))
  await assertFails(getDoc(doc(db, 'usuarios/ana')))
})

test('cadastro próprio só entra como motorista inativo', async () => {
  const db = como('novo')
  await assertFails(setDoc(doc(db, 'usuarios/novo'), perfil('admin', true, 'novo@x.com')))
  await assertFails(setDoc(doc(db, 'usuarios/novo'), perfil('motorista', true, 'novo@x.com')))
  await assertFails(setDoc(doc(db, 'usuarios/novo'), perfil('motorista', false, 'outro@x.com')))
  await assertFails(setDoc(doc(db, 'usuarios/novo'), { ...perfil('motorista', false, 'novo@x.com'), senha: '123456' }))
  await assertSucceeds(setDoc(doc(db, 'usuarios/novo'), perfil('motorista', false, 'novo@x.com')))
})

test('ninguém libera a si mesmo; o administrador libera, mas não promove', async () => {
  await assertFails(updateDoc(doc(como('off'), 'usuarios/off'), { ativo: true }))
  await assertFails(updateDoc(doc(como('ana'), 'usuarios/ana'), { papel: 'admin' }))
  await assertSucceeds(updateDoc(doc(como('adm'), 'usuarios/off'), { ativo: true }))
  await assertFails(updateDoc(doc(como('adm'), 'usuarios/ana'), { papel: 'admin' }))
})

test('motorista só enxerga o que é seu', async () => {
  const q = (uid: string, dono: string) => getDocs(query(collection(como(uid), 'coletas'), where('motoristaId', '==', dono)))
  expect((await assertSucceeds(q('ana', 'ana'))).size).toBe(1)
  await assertFails(q('bia', 'ana'))
  await assertFails(getDoc(doc(como('bia'), 'rotas/r1')))
  await assertFails(getDoc(doc(como('bia'), 'usuarios/ana')))
  await assertFails(getDocs(collection(como('ana'), 'usuarios')))
})

test('motorista registra e exclui as próprias rotas e coletas', async () => {
  const db = como('ana')
  await assertSucceeds(getDoc(doc(db, 'rotas/ainda-nao-enviada')))
  await assertSucceeds(setDoc(doc(db, 'rotas/r2'), rota('ana')))
  await assertSucceeds(setDoc(doc(db, 'coletas/c2'), coleta('ana', 'r2')))
  await assertSucceeds(deleteDoc(doc(db, 'coletas/c2')))
  await assertSucceeds(deleteDoc(doc(db, 'rotas/r2')))
})

test('não mexe na rota de outro nem grava dados inválidos', async () => {
  await assertFails(setDoc(doc(como('bia'), 'coletas/x'), coleta('bia', 'r1')))
  await assertFails(setDoc(doc(como('bia'), 'coletas/x'), coleta('ana', 'r1')))
  await assertFails(deleteDoc(doc(como('bia'), 'coletas/c1')))
  await assertFails(setDoc(doc(como('ana'), 'coletas/x'), { ...coleta('ana'), litros: -1 }))
  await assertFails(setDoc(doc(como('ana'), 'rotas/x'), { ...rota('ana'), capacidade: 0 }))
  await assertFails(setDoc(doc(como('off'), 'rotas/x'), rota('off')))
})

test('alterar coleta exige marca de retificação e motivo', async () => {
  const c1 = doc(como('ana'), 'coletas/c1')
  await assertFails(updateDoc(c1, { litros: 10 }))
  await assertFails(updateDoc(c1, { litros: 10, retificado: true }))
  await assertSucceeds(updateDoc(c1, { litros: 10, retificado: true, observacao: 'Erro de digitação' }))
})

test('administrador consulta tudo, mas não altera coletas', async () => {
  const db = como('adm')
  await assertSucceeds(getDocs(collection(db, 'usuarios')))
  await assertSucceeds(getDocs(query(collection(db, 'rotas'), where('motoristaId', '==', 'ana'))))
  await assertFails(updateDoc(doc(db, 'coletas/c1'), { litros: 10, retificado: true, observacao: 'x' }))
  await assertFails(deleteDoc(doc(db, 'rotas/r1')))
})
