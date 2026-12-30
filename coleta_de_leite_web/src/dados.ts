import {
  Timestamp, collection, deleteDoc, doc, documentId, getDocs, getDocsFromServer, limit, onSnapshot, orderBy, query, setDoc, updateDoc,
  waitForPendingWrites, where, writeBatch,
  type DocumentReference, type DocumentSnapshot, type Query,
} from 'firebase/firestore'
import { useEffect, useRef, useState } from 'react'
import { dataLocal, diasAtras, type Coleta, type Rota, type Usuario } from './dominio'
import { auth, db, mensagemDeErro } from './firebase'

/** Período que fica disponível sem internet. Rotas mais antigas são buscadas por data. */
export const DIAS_OFFLINE = 90

export type Item<T> = T & { pendente: boolean }

// ---------- leitura ----------

/** Registros vistos com envio pendente, para conferir no servidor depois do envio. */
const aConferir = new Set<string>()
const anotar = (d: DocumentSnapshot) => { if (d.metadata.hasPendingWrites) aConferir.add(d.ref.path) }

export function useLista<T>(chave: string | null, criar: () => Query) {
  const [estado, setEstado] = useState<{ chave: string | null; itens: Item<T>[]; erro: string }>()
  useEffect(() => {
    if (!chave) return
    return onSnapshot(criar(), { includeMetadataChanges: true },
      (s) => {
        s.docs.forEach(anotar)
        setEstado({
          chave, erro: '',
          itens: s.docs.map((d) => ({ ...(d.data() as T), id: d.id, pendente: d.metadata.hasPendingWrites })),
        })
      },
      (e) => setEstado({ chave, itens: [], erro: mensagemDeErro(e) }))
    // "criar" muda a cada render; quem identifica a consulta é "chave".
  }, [chave])
  const atual = estado?.chave === chave ? estado : undefined
  return { itens: atual?.itens ?? [], carregando: !!chave && !atual, erro: atual?.erro ?? '' }
}

export function useDocumento<T>(ref: DocumentReference | null) {
  const caminho = ref?.path ?? null
  const [estado, setEstado] = useState<{ caminho: string; item: Item<T> | null; doCache: boolean; erro: string }>()
  const visto = useRef<string | null>(null)
  const [conferencia, setConferencia] = useState(0)
  useEffect(() => {
    if (!caminho) return
    const conferindo = conferencia > 0
    let espera: ReturnType<typeof setTimeout> | undefined
    const parar = onSnapshot(doc(db, caminho), { includeMetadataChanges: true },
      (d) => {
        const { fromCache, hasPendingWrites } = d.metadata
        anotar(d)
        if (d.exists()) visto.current = caminho
        else if (!fromCache && visto.current === caminho) {
          // Ao enviar um registro criado sem internet, o servidor pode responder "não existe" um
          // instante antes de confirmar a gravação, e esta escuta não se corrige sozinha.
          // Mantém o que está na tela e pergunta de novo antes de dizer que sumiu.
          visto.current = null
          espera = setTimeout(() => setConferencia((n) => n + 1), 1000)
          return
        } else if (fromCache && conferindo && navigator.onLine) return
        setEstado({
          caminho, doCache: fromCache, erro: '',
          item: d.exists() ? { ...(d.data() as T), id: d.id, pendente: hasPendingWrites } : null,
        })
      },
      (e) => setEstado({ caminho, item: null, doCache: false, erro: mensagemDeErro(e) }))
    return () => { clearTimeout(espera); parar() }
  }, [caminho, conferencia])
  const atual = estado?.caminho === caminho ? estado : undefined
  return { item: atual?.item ?? null, carregando: !!caminho && !atual, doCache: !!atual?.doCache, erro: atual?.erro ?? '' }
}

const rotas = collection(db, 'rotas')
const coletas = collection(db, 'coletas')
const usuarios = collection(db, 'usuarios')

export const refRota = (id: string) => doc(rotas, id)
export const refColeta = (id: string) => doc(coletas, id)
export const refUsuario = (id: string) => doc(usuarios, id)

export const useRotas = (uid: string | null, data = '') =>
  useLista<Rota>(uid && `rotas/${uid}/${data}`, () =>
    data
      ? query(rotas, where('motoristaId', '==', uid), where('data', '==', data))
      : query(rotas, where('motoristaId', '==', uid), where('data', '>=', dataLocal(diasAtras(DIAS_OFFLINE))), orderBy('data', 'desc')))

export const useColetasRecentes = (uid: string | null) =>
  useLista<Coleta>(uid && `coletas/${uid}`, () =>
    query(coletas, where('motoristaId', '==', uid), where('coletadoEm', '>=', Timestamp.fromDate(diasAtras(DIAS_OFFLINE)))))

export const useColetasDaRota = (rota: Rota | null) =>
  useLista<Coleta>(rota && `coletas-rota/${rota.id}`, () => consultaDaRota(rota!))

const consultaDaRota = (rota: Rota) =>
  query(coletas, where('motoristaId', '==', rota.motoristaId), where('rotaId', '==', rota.id))

export const useMotoristas = () =>
  useLista<Usuario>('motoristas', () => query(usuarios, where('papel', '==', 'motorista')))

// ---------- gravação ----------
// Sem internet, a promessa do Firestore só termina quando o sinal volta. Por isso as telas
// não esperam por ela: o dado já está salvo no aparelho e o andamento aparece na barra de envio.

type Ouvinte = (estado: { enviando: boolean; erro: string }) => void
let enviando = true
let erroDeEnvio = ''
const ouvintes = new Set<Ouvinte>()
const avisar = () => ouvintes.forEach((o) => o({ enviando, erro: erroDeEnvio }))
let rodada = 0

/**
 * Lê do servidor o que acabou de ser enviado. Se a escuta de uma tela responder no mesmo instante
 * do envio, ela pode se dar por atualizada sem o registro novo, e nem recarregar a página resolve.
 * Uma consulta nova traz o registro para o aparelho e corrige todas as telas.
 */
async function conferirNoServidor() {
  const uid = auth.currentUser?.uid
  if (!uid) return
  for (let tentativa = 0; tentativa < 4 && aConferir.size; tentativa++) {
    if (tentativa) await new Promise((r) => setTimeout(r, 500 * tentativa))
    for (const colecao of [rotas, coletas]) {
      const caminhos = [...aConferir].filter((c) => c.startsWith(`${colecao.path}/`))
      // Limite do Firestore: 30 valores em um "in".
      for (let i = 0; i < caminhos.length; i += 30) {
        const ids = caminhos.slice(i, i + 30).map((c) => c.split('/')[1])
        try {
          const achados = await getDocsFromServer(query(colecao, where('motoristaId', '==', uid),
            where(documentId(), 'in', ids),
            // O limite não corta nada: só torna cada tentativa uma consulta diferente, porque
            // repetir a mesma continuaria da resposta anterior.
            limit(30 + tentativa)))
          achados.forEach((d) => { aConferir.delete(d.ref.path) })
        } catch { return /* sem sinal de novo: confere no próximo envio */ }
      }
    }
  }
  // O que sobrou foi recusado ou excluído depois de enviado.
  aConferir.clear()
}

export function conferirEnvios() {
  const minha = ++rodada
  enviando = true
  avisar()
  waitForPendingWrites(db).then(conferirNoServidor).then(
    () => { if (minha === rodada) { enviando = false; avisar() } },
    () => { /* a troca de usuário cancela a espera; a próxima sessão confere de novo */ },
  )
}

export function ouvirEnvios(o: Ouvinte) {
  ouvintes.add(o)
  o({ enviando, erro: erroDeEnvio })
  return () => { ouvintes.delete(o) }
}

export function limparErroDeEnvio() {
  erroDeEnvio = ''
  avisar()
}

function gravar(promessa: Promise<void>) {
  promessa.catch((e) => { erroDeEnvio = mensagemDeErro(e); avisar() })
  conferirEnvios()
}

const meuId = () => auth.currentUser!.uid

export type DadosRota = Pick<Rota, 'nome' | 'tipo' | 'capacidade'>
export type DadosColeta = Pick<Coleta,
  'produtor' | 'litros' | 'medida' | 'temperatura' | 'alizarol' | 'amostra' | 'compartimento' | 'observacao'>

export function criarRota(d: DadosRota) {
  const ref = doc(rotas)
  gravar(setDoc(ref, { ...d, motoristaId: meuId(), data: dataLocal(), criadoEm: Timestamp.now() }))
  return ref.id
}

export const alterarRota = (id: string, d: DadosRota) => gravar(updateDoc(refRota(id), { ...d }))

export async function excluirRota(rota: Rota) {
  const lista = await getDocs(consultaDaRota(rota))
  // Limite do Firestore: 500 operações por lote.
  const refs = [...lista.docs.map((d) => d.ref), refRota(rota.id)]
  for (let i = 0; i < refs.length; i += 500) {
    const lote = writeBatch(db)
    refs.slice(i, i + 500).forEach((r) => lote.delete(r))
    gravar(lote.commit())
  }
}

export function criarColeta(rotaId: string, d: DadosColeta) {
  // Hora do aparelho: é a hora real da coleta, mesmo que o envio aconteça depois.
  gravar(setDoc(doc(coletas), { ...d, rotaId, motoristaId: meuId(), retificado: false, coletadoEm: Timestamp.now() }))
}

export const retificarColeta = (id: string, d: DadosColeta) =>
  gravar(updateDoc(refColeta(id), { ...d, retificado: true }))

export const excluirColeta = (id: string) => gravar(deleteDoc(refColeta(id)))

// Cadastros de usuário dependem de internet, então aqui a tela espera a resposta.
export const criarPerfil = (uid: string, d: Pick<Usuario, 'nome' | 'email' | 'matricula' | 'ativo'>) =>
  setDoc(refUsuario(uid), { ...d, papel: 'motorista', criadoEm: Timestamp.now() })

export const alterarMotorista = (uid: string, d: Partial<Pick<Usuario, 'nome' | 'matricula' | 'ativo'>>) =>
  updateDoc(refUsuario(uid), d)
