import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, type User } from 'firebase/auth'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Caminhao } from '../Caminhao'
import { BotaoSair, Campo, Erro, useTitulo } from '../componentes'
import { criarPerfil } from '../dados'
import { auth, mensagemDeErro } from '../firebase'

function Moldura({ titulo, children }: { titulo: string; children: ReactNode }) {
  useTitulo(titulo)
  return (
    <div className="acesso">
      <div className="acesso-cena">
        <img src="/icone-192.png" alt="Elite Leitera" width="88" height="88" />
        <h1>{titulo}</h1>
        <Caminhao chave="acesso" percentual={62} />
      </div>
      <main>{children}</main>
    </div>
  )
}

function useEnviar() {
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const enviar = async (acao: () => Promise<unknown>) => {
    setErro('')
    setOcupado(true)
    try { await acao() } catch (e) { setErro(mensagemDeErro(e)) } finally { setOcupado(false) }
  }
  return { erro, setErro, ocupado, enviar }
}

export function Entrar() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [aviso, setAviso] = useState('')
  const { erro, setErro, ocupado, enviar } = useEnviar()
  const suporte = import.meta.env.VITE_EMAIL_SUPORTE

  const entrar = (e: FormEvent) => {
    e.preventDefault()
    setAviso('')
    if (!email.trim() || !senha) return setErro('Preencha o e-mail e a senha.')
    enviar(() => signInWithEmailAndPassword(auth, email.trim(), senha))
  }
  const redefinir = () => {
    setAviso('')
    if (!email.trim()) return setErro('Digite seu e-mail acima e toque de novo em "Esqueci a senha".')
    enviar(async () => {
      await sendPasswordResetEmail(auth, email.trim())
      setAviso('Se houver uma conta com este e-mail, você vai receber as instruções para criar outra senha.')
    })
  }
  return (
    <Moldura titulo="Coleta de leite">
      <form onSubmit={entrar} noValidate>
        <Campo rotulo="E-mail" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Campo rotulo="Senha" type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
        <Erro>{erro}</Erro>
        {aviso && <p role="status" className="aviso">{aviso}</p>}
        <button className="botao" disabled={ocupado}>Entrar</button>
        <button type="button" className="botao discreto" disabled={ocupado} onClick={redefinir}>Esqueci a senha</button>
      </form>
      <p>Ainda não tem conta? <Link to="/cadastro">Cadastre-se</Link></p>
      {suporte && <p><a href={`mailto:${suporte}`}>Pedir ajuda por e-mail</a></p>}
    </Moldura>
  )
}

export function Registrar() {
  const [d, setD] = useState({ nome: '', matricula: '', email: '', senha: '' })
  const { erro, setErro, ocupado, enviar } = useEnviar()
  const campo = (k: keyof typeof d) => ({ value: d[k], onChange: (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value }) })
  const salvar = (e: FormEvent) => {
    e.preventDefault()
    if (!d.nome.trim() || !d.email.trim()) return setErro('Preencha o nome e o e-mail.')
    if (d.senha.length < 6) return setErro('A senha precisa ter pelo menos 6 caracteres.')
    enviar(async () => {
      const { user } = await createUserWithEmailAndPassword(auth, d.email.trim(), d.senha)
      await criarPerfil(user.uid, { nome: d.nome.trim(), email: user.email!, matricula: d.matricula.trim(), ativo: false })
    })
  }
  return (
    <Moldura titulo="Cadastro de motorista">
      <form onSubmit={salvar} noValidate>
        <Campo rotulo="Nome" autoComplete="name" maxLength={80} {...campo('nome')} />
        <Campo rotulo="Matrícula" maxLength={20} dica="Se não souber, deixe em branco." {...campo('matricula')} />
        <Campo rotulo="E-mail" type="email" autoComplete="username" {...campo('email')} />
        <Campo rotulo="Senha" type="password" autoComplete="new-password" dica="Pelo menos 6 caracteres." {...campo('senha')} />
        <Erro>{erro}</Erro>
        <button className="botao" disabled={ocupado}>Cadastrar</button>
      </form>
      <p>Já tem conta? <Link to="/">Entrar</Link></p>
    </Moldura>
  )
}

/** Conta criada, mas sem ficha: acontece se a internet cair no meio do cadastro. */
export function CompletarCadastro({ user }: { user: User }) {
  const [nome, setNome] = useState('')
  const [matricula, setMatricula] = useState('')
  const { erro, setErro, ocupado, enviar } = useEnviar()
  const salvar = (e: FormEvent) => {
    e.preventDefault()
    if (!nome.trim()) return setErro('Preencha o nome.')
    enviar(() => criarPerfil(user.uid, { nome: nome.trim(), email: user.email!, matricula: matricula.trim(), ativo: false }))
  }
  return (
    <Moldura titulo="Complete seu cadastro">
      <form onSubmit={salvar} noValidate>
        <Campo rotulo="Nome" maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} />
        <Campo rotulo="Matrícula" maxLength={20} dica="Se não souber, deixe em branco." value={matricula} onChange={(e) => setMatricula(e.target.value)} />
        <Erro>{erro}</Erro>
        <button className="botao" disabled={ocupado}>Salvar cadastro</button>
      </form>
      <BotaoSair />
    </Moldura>
  )
}

export const AguardandoLiberacao = ({ nome }: { nome: string }) => (
  <Moldura titulo="Acesso não liberado">
    <p>{nome}, seu cadastro está salvo, mas precisa ser liberado pelo administrador. Esta tela muda sozinha quando isso acontecer.</p>
    <BotaoSair />
  </Moldura>
)

export const SemPerfilOffline = ({ erro }: { erro: string }) => (
  <Moldura titulo="Conecte-se à internet">
    <p>{erro || 'Seus dados ainda não foram baixados neste aparelho. Depois do primeiro acesso com sinal, o app funciona sem internet.'}</p>
    <BotaoSair />
  </Moldura>
)
