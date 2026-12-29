import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DirectionalLight, DynamicDrawUsage, Group,
  InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, Raycaster, Scene, ShaderMaterial, SphereGeometry, TorusGeometry, Vector2, WebGLRenderer, type Object3D,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import modelo from './modelos/caminhao.glb?url'
import { ALTURA, BOCAL, superficieEm, type Viagem } from './viagem'

/** Contorno do tanque no modelo: [distância do centro, raio]. A frente do caminhão aponta para -x. */
const PERFIL = [[0, 1.13], [2.38, 1.13], [2.6, 1.108], [2.81, 1.044], [3.01, 0.94], [3.18, 0.799], [3.32, 0.628], [3.42, 0.432], [3.49, 0.22], [3.51, 0]]
const COMPRIMENTO = 7.02
const RAIO = 1.13
const RAIO_RODA = 0.59
const FOLGA = 0.965 // o leite fica um pouco para dentro do vidro
const ESCALA = (2 * RAIO) / ALTURA
const FATIAS = 56
const ARCO = 20
const TOPO = 8
const ANEIS = [-2.38, -0.95, 0.95, 2.38]

function raioEm(x: number) {
  const d = Math.min(Math.abs(x), COMPRIMENTO / 2)
  const i = Math.max(1, PERFIL.findIndex(([p]) => p >= d))
  const [a, ra] = PERFIL[i - 1], [b, rb] = PERFIL[i]
  return ra + ((rb - ra) * (d - a)) / (b - a)
}

/** O leite: para cada fatia do tanque, o fundo redondo até a superfície e a própria superfície. */
function criarLiquido() {
  const colunas = ARCO + 1 + TOPO + 1
  const g = new BufferGeometry()
  const pos = new BufferAttribute(new Float32Array((FATIAS + 1) * colunas * 3), 3).setUsage(DynamicDrawUsage)
  const nor = new BufferAttribute(new Float32Array((FATIAS + 1) * colunas * 3), 3).setUsage(DynamicDrawUsage)
  const indice: number[] = []
  for (let i = 0; i < FATIAS; i++) {
    for (let k = 0; k < colunas - 1; k++) {
      if (k === ARCO) continue
      const a = i * colunas + k, b = a + colunas
      indice.push(a, a + 1, b, b, a + 1, b + 1)
    }
  }
  g.setAttribute('position', pos).setAttribute('normal', nor).setIndex(indice)

  const alturas = new Float32Array(FATIAS + 1)
  const atualizar = (v: Viagem) => {
    // Fatias mais juntas nas pontas, onde o tanque arredonda.
    const xs = (i: number) => -Math.cos((i / FATIAS) * Math.PI) * (COMPRIMENTO / 2) * FOLGA
    for (let i = 0; i <= FATIAS; i++) alturas[i] = superficieEm(v, 0.5 - xs(i) / COMPRIMENTO) * ESCALA - RAIO
    for (let i = 0; i <= FATIAS; i++) {
      const x = xs(i), r = raioEm(x / FOLGA) * FOLGA
      const h = Math.max(-r, Math.min(r, alturas[i]))
      const abertura = Math.acos(Math.max(-1, Math.min(1, -h / (r || 1))))
      const a = Math.max(0, i - 1), b = Math.min(FATIAS, i + 1)
      const rampa = (alturas[b] - alturas[a]) / (xs(b) - xs(a))
      const queda = Math.min(3, (raioEm(xs(b) / FOLGA) - raioEm(xs(a) / FOLGA)) / (xs(b) - xs(a)))
      for (let k = 0; k <= ARCO; k++) {
        const t = -abertura + (2 * abertura * k) / ARCO
        pos.setXYZ(i * colunas + k, x, -Math.cos(t) * r, Math.sin(t) * r)
        const n = Math.hypot(1, queda)
        nor.setXYZ(i * colunas + k, -queda / n, -Math.cos(t) / n, Math.sin(t) / n)
      }
      const meia = Math.sqrt(Math.max(0, r * r - h * h))
      for (let k = 0; k <= TOPO; k++) {
        const z = meia - (2 * meia * k) / TOPO
        const lado = Math.sin(z * 4 + x * 1.5 + v.relogio * 5) * 0.018 * v.velocidade
        // Some nas bordas para a superfície encostar no vidro.
        const c = i * colunas + ARCO + 1 + k
        pos.setXYZ(c, x, h + lado * (1 - (z / (meia || 1)) ** 2), z)
        const n = Math.hypot(rampa, 1)
        nor.setXYZ(c, -rampa / n, 1 / n, lado * 4)
      }
    }
    pos.needsUpdate = nor.needsUpdate = true
  }
  return { geometria: g, atualizar }
}

/** Estrada com faixa rolando e a sombra do caminhão, sumindo nas bordas para se misturar ao fundo. */
const criarEstrada = () => new ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { d: { value: 0 }, largura: { value: 1 } },
  vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform float d, largura; varying vec2 p;
    void main(){
      vec3 cor = vec3(.043,.122,.341);
      float traco = step(.5, fract((p.x - d) / 2.6)) * smoothstep(.09,.06,abs(p.y - 2.05));
      cor = mix(cor, vec3(.56,.65,.88), traco);
      float s = length(max(abs(p - vec2(0.,0.)) - vec2(4.9,.75), 0.));
      cor = mix(vec3(.015,.045,.14), cor, smoothstep(0.,.9,s));
      float a = smoothstep(9.,5.2,abs(p.x)) * smoothstep(2.9,2.45,abs(p.y));
      float tela = gl_FragCoord.x / largura;
      a *= smoothstep(0., .16, tela) * smoothstep(1., .84, tela);
      gl_FragColor = vec4(cor, a);
    }`,
})

export interface Palco {
  canvas: HTMLCanvasElement
  desenhar: (v: Viagem, dt: number, giro: number, excedido: boolean) => void
  ajustar: (largura: number, altura: number) => void
  /** Posição tocada no tanque, de 0 (traseira) a 1 (frente), ou null fora dele. */
  noTanque: (x: number, y: number) => number | null
}

async function criarPalco(): Promise<Palco> {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.toneMapping = NeutralToneMapping
  const { scene: caminhao } = await new GLTFLoader().loadAsync(modelo)

  const cena = new Scene()
  const pmrem = new PMREMGenerator(renderer)
  cena.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture
  cena.environmentIntensity = 0.75
  pmrem.dispose()
  const sol = new DirectionalLight('#fff', 1.9)
  sol.position.set(-5, 9, -7)
  cena.add(sol)

  const conjunto = new Group()
  conjunto.add(caminhao)
  cena.add(conjunto)

  const peca = (nome: string) => caminhao.getObjectByName(nome)!
  const rodas = caminhao.children.filter((o) => o.name.startsWith('Roda'))
  const tampa = peca('Tampa_2')
  const tampaY = tampa.position.y
  caminhao.traverse((o: Object3D) => {
    const m = (o as Mesh).material as MeshStandardMaterial | undefined
    if (m?.name === 'Luzes') m.emissive.set('#5a3d00')
  })

  // O tanque do modelo dá lugar a um de vidro, com o leite dentro.
  const antigo = peca('Tanque')
  antigo.visible = false
  // Os berços do chassi entram um pouco no tanque; no vidro isso apareceria dentro do leite.
  peca('Chassi').traverse((o) => {
    const m = o as Mesh
    if (!m.isMesh) return
    const material = (m.material as MeshStandardMaterial).clone()
    material.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vLugar;\nvoid main() {\nvLugar = position;')
      s.fragmentShader = s.fragmentShader.replace('void main() {',
        `varying vec3 vLugar;\nvoid main() {\nif (length(vLugar.yz - vec2(${antigo.position.y.toFixed(3)}, 0.)) < ${RAIO.toFixed(3)}) discard;`)
    }
    m.material = material
  })
  const tanque = new Group()
  tanque.position.copy(antigo.position)
  caminhao.add(tanque)
  const contorno = [...PERFIL.slice(1).reverse().map(([x, r]) => new Vector2(r, -x)), ...PERFIL.slice(1).map(([x, r]) => new Vector2(r, x))]
  const vidro = new LatheGeometry(contorno, 48).rotateZ(-Math.PI / 2)
  const fundo = new Mesh(vidro, new MeshBasicMaterial({ color: '#0b1f57', side: BackSide, transparent: true, opacity: 0.8, depthWrite: false }))
  // Preto somado ao que está atrás: só o reflexo do vidro aparece.
  const brilho = new Mesh(vidro, new MeshStandardMaterial({ color: '#000', roughness: 0.12, metalness: 0, blending: AdditiveBlending, transparent: true, depthWrite: false, envMapIntensity: 1.6 }))
  brilho.renderOrder = 3
  const branco = new MeshStandardMaterial({ color: '#f1f5ff', roughness: 0.4, emissive: '#c9d8ff', emissiveIntensity: 0.1 })
  const liquido = criarLiquido()
  const leite = new Mesh(liquido.geometria, branco)
  leite.frustumCulled = false
  const metal = new MeshStandardMaterial({ color: '#dfe6f4', metalness: 0.7, roughness: 0.25 })
  const aro = new TorusGeometry(RAIO + 0.01, 0.05, 10, 56).rotateY(Math.PI / 2)
  tanque.add(fundo, brilho, leite, ...ANEIS.map((x) => { const m = new Mesh(aro, metal); m.position.x = x; return m }))

  const jato = new Mesh(new CylinderGeometry(0.11, 0.075, 1, 14), branco)
  jato.position.x = (0.5 - BOCAL) * COMPRIMENTO
  const gotas = new InstancedMesh(new SphereGeometry(0.075, 10, 8), branco, 8)
  gotas.frustumCulled = false
  tanque.add(jato, gotas)

  const asfalto = criarEstrada()
  const estrada = new Mesh(new PlaneGeometry(18, 6), asfalto)
  estrada.rotation.x = -Math.PI / 2
  estrada.renderOrder = -1
  conjunto.add(estrada)

  const camera = new PerspectiveCamera(13.6, 2, 1, 80)
  camera.position.set(-9.5, 6, -23.5)
  camera.lookAt(-0.1, 1.95, 0)

  const m4 = new Matrix4()
  const amarelo = new Color('#ffc933'), prata = new Color('#dfe6f4')
  const raio = new Raycaster()
  let nitidez = Math.min(devicePixelRatio, 2), lento = 0, w = 0, h = 0

  const ajustar = (largura: number, altura: number) => {
    if (!largura || !altura) return
    w = largura; h = altura
    renderer.setPixelRatio(nitidez)
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }

  return {
    canvas: renderer.domElement,
    ajustar,
    noTanque: (x, y) => {
      raio.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), camera)
      const [p] = raio.intersectObject(brilho)
      return p ? 0.5 - tanque.worldToLocal(p.point).x / COMPRIMENTO : null
    },
    desenhar: (v, dt, giro, excedido) => {
      // Aparelho que não acompanha passa a desenhar com menos pontos.
      lento = dt > 0.03 ? lento + 1 : Math.max(0, lento - 1)
      if (lento > 40 && nitidez > 1) { nitidez = 1; lento = 0; ajustar(w, h) }

      const andou = v.distancia * ESCALA
      conjunto.rotation.y = giro
      caminhao.position.y = v.solavanco * -0.022
      rodas.forEach((r) => { r.rotation.z = (andou / RAIO_RODA) % (2 * Math.PI) })
      asfalto.uniforms.d.value = andou % 2.6
      asfalto.uniforms.largura.value = renderer.domElement.width
      metal.color.copy(excedido ? amarelo : prata)

      leite.visible = v.nivel > 0.3
      liquido.atualizar(v)
      // A tampa do meio levanta enquanto o leite entra.
      const aberta = tampa.userData.aberta = Math.max(0, Math.min(1, (tampa.userData.aberta ?? 0) + (v.enchendo ? dt : -dt) * 4))
      tampa.position.set(1.86 + aberta * 0.75, tampaY + Math.sin(aberta * Math.PI) * 0.35, 0)
      jato.visible = v.enchendo
      const nivel = superficieEm(v, BOCAL) * ESCALA - RAIO
      const alto = 2.6
      jato.position.y = (alto + nivel) / 2
      jato.scale.set(1 + Math.sin(v.relogio * 31) * 0.1, alto - nivel + 0.1, 1)
      v.gotas.forEach((g, i) => {
        const s = g.viva ? 0.7 + (i % 3) * 0.25 : 0
        m4.makeScale(s, s, s).setPosition((0.5 - g.x) * COMPRIMENTO, g.y * ESCALA - RAIO, ((i % 5) - 2) * 0.16)
        gotas.setMatrixAt(i, m4)
      })
      gotas.instanceMatrix.needsUpdate = true
      renderer.render(cena, camera)
    },
  }
}

let palco: Promise<Palco> | undefined
/** Uma cena só para o app todo: trocar de tela não carrega o modelo de novo. */
export const abrirPalco = () => (palco ??= criarPalco())
