# CLAUDE.md — MMASS

Jogo de luta de MMA em **3D, câmera em terceira pessoa**, para navegador. Tem controles
**touch** (celular/tablet) e **teclado + mouse** (desktop). Roda **abrindo o `index.html`
direto** (duplo clique, `file://`), sem servidor, sem build e sem instalar nada.

Este arquivo é a fonte de verdade das decisões do projeto. Se uma mudança contrariar algo
daqui, atualize este arquivo no mesmo commit.

---

## 1. Restrições obrigatórias (não quebre)

O jogo precisa funcionar em `file:///…/index.html`. Nessa origem o navegador bloqueia várias
coisas, então:

| Proibido | Motivo | Use no lugar |
|---|---|---|
| `<script type="module">` com `import` de arquivo local | CORS bloqueia módulos em `file://` | `<script src>` clássico + namespace global `MMA` |
| `fetch()` / `XMLHttpRequest` de arquivos locais (JSON, GLTF, áudio) | bloqueado em `file://` | dados em `.js` (`MMA.DATA = {...}`) |
| `GLTFLoader`, `TextureLoader` com imagem local | textura local em WebGL vira cross-origin → `SecurityError` | geometria procedural; texturas via `CanvasTexture` ou data URI |
| `decodeAudioData` de arquivo local | depende de `fetch` | sons sintetizados com Web Audio API |
| Bundler, npm, TypeScript, JSX, transpilação | não há etapa de build | JavaScript puro (ES2020) |
| CDN obrigatório em tempo de execução | precisa rodar offline | Three.js vendorizado em `vendor/` |
| Service Worker | não registra em `file://` | — |
| Fontes externas (Google Fonts etc.) | offline | pilha de fontes do sistema |

Outras regras:
- Os únicos globais permitidos são `THREE` (da lib) e `MMA` (nosso).
- `localStorage` pode falhar ou não persistir em `file://`. Envolva **toda** leitura e escrita em
  `try/catch` e tenha um valor padrão. O jogo precisa funcionar sem storage.
- Política de autoplay: crie ou retome o `AudioContext` só no primeiro gesto do usuário.

## 2. Stack

- **Three.js r160**, build UMD minificado em `vendor/three.min.js`. **Não atualize:** a r160 é a
  última versão com build UMD; da r161 em diante só existem ES modules, que não funcionam em
  `file://`. O `console.warn` de depreciação que a lib emite ao carregar é esperado.
  - Para (re)obter o arquivo: `npm pack three@0.160.0` e extraia `package/build/three.min.js`.
  - Os addons (`OrbitControls`, `GLTFLoader`…) **não** fazem parte do UMD. Câmera, controles e
    modelos são nossos.
- HTML + CSS + JavaScript puro. Nenhuma outra dependência de execução.
- Navegadores-alvo: Chrome/Edge/Firefox desktop atuais, Chrome Android e Safari iOS 15+.

## 3. Estrutura de pastas

```
index.html              # ponto de entrada; carrega todos os scripts EM ORDEM
css/style.css           # HUD, menus, controles touch
vendor/three.min.js     # Three.js r160 UMD (commitado no repo)
vendor/THREE-LICENSE.txt
js/
  core/namespace.js     # window.MMA = {} — sempre o 1º script nosso
  core/config.js        # constantes e números de balanceamento (MMA.CONFIG)
  core/utils.js         # math, clamp, lerp, easing, temporários reutilizáveis
  core/rng.js           # PRNG com seed (mulberry32) → MMA.rng
  core/loop.js          # game loop de passo fixo
  core/strings.js       # todos os textos da UI em PT-BR (MMA.STR)
  input/actions.js      # enum de ações + bindings padrão
  input/input.js        # agrega as fontes → InputState por passo
  input/keyboardMouse.js
  input/touch.js        # joystick, zona de câmera e botões (pointer events)
  render/scene.js       # renderer, luzes, sombras, resize, qualidade, faíscas de impacto
  render/arena.js       # octógono, grade, lona, público
  render/camera.js      # câmera em terceira pessoa
  fighter/rig.js        # boneco procedural (hierarquia de juntas)
  fighter/poses.js      # poses e clipes de animação (dados)
  fighter/animator.js   # interpolação, camadas, blending
  fighter/moves.js      # tabela de golpes (frame data, dano, custo)
  fighter/fighter.js    # máquina de estados do lutador
  combat/hitboxes.js    # hitbox/hurtbox e detecção
  combat/damage.js      # dano, guarda, contra-ataque, knockdown
  combat/grappling.js   # clinch, queda, solo, finalização
  control/playerController.js
  control/aiController.js
  game/match.js         # passo da luta, rounds, tempo, juízes, condições de vitória
  audio/sfx.js          # sons sintetizados
  ui/hud.js
  ui/menus.js
  ui/touchControls.js   # monta e posiciona os botões e o joystick na tela
  debug/debug.js        # overlay de debug (só com ?debug=1)
  main.js               # bootstrap + fluxo do app (MMA.App) — sempre o último script
```

**Ordem de carregamento:** `index.html` lista os `<script src>` na ordem de dependência
(vendor → core → input → render → fighter → combat → control → game → audio → ui → debug →
main). **Criou um arquivo novo? Adicione a tag `<script>` no `index.html`.** Esquecer isso é o
erro mais comum neste projeto. Um arquivo só pode usar, no momento em que carrega, o que foi
carregado antes dele. Dentro de funções chamadas depois, em tempo de execução, pode usar
qualquer coisa.

## 4. Convenções de código

- Cada arquivo é uma IIFE que registra o que exporta no namespace:
  ```js
  (function (MMA) {
    'use strict';
    class Fighter { /* ... */ }
    MMA.Fighter = Fighter;
  })(window.MMA);
  ```
- ES2020 é permitido (classes, `const`/`let`, arrow functions, `?.`, `??`). Não use `import`,
  `export`, `await` no topo do arquivo nem campos privados `#x` (Safari antigo).
- Identificadores em **inglês**. Comentários e textos da UI em **português (PT-BR)**. Todo texto
  visível ao jogador fica em `js/core/strings.js`.
- Nomes: `PascalCase` para classes, `camelCase` para funções, variáveis e arquivos,
  `UPPER_SNAKE` para constantes.
- Unidades: **metros**, **segundos** e **radianos**, com eixo Y para cima. Frame data é contado em
  **frames de simulação (60 Hz)**, com sufixo `F` (`startupF`, `activeF`, `recoveryF`).
- Nada de número mágico de balanceamento na lógica: tudo fica em `config.js` ou `moves.js`.
- Toda aleatoriedade de gameplay usa `MMA.rng` (com seed). `Math.random` só em efeitos
  puramente cosméticos (partículas, público).
- Hot loop sem alocação: reutilize `THREE.Vector3`/`Quaternion` temporários do módulo em vez de
  dar `new` dentro do `update` (o GC trava no celular).
- No reset ou revanche, faça `dispose()` de geometrias, materiais e texturas que não forem
  reaproveitados.

## 5. Arquitetura

### Game loop
- Simulação em **passo fixo de 1/60 s** com acumulador (máx. 5 passos por frame para evitar
  espiral da morte). Render a cada `requestAnimationFrame`.
- Pausa automática quando `document.hidden` ou quando o pointer lock é perdido.
- Ordem de cada passo (`Match.update`): controllers geram `Intent` → `collectBuffer` →
  hitstop (congela 2–6 frames no impacto) → sessão de agarramento (`Grappling.update`) →
  `fighter.update()` (FSM) → separação → `fighter.animate()` (pose + IK + hurtboxes) →
  `Combat.checkStanding` (testa os dois lados antes de resolver: trocação simultânea).
  A câmera, o HUD e o áudio rodam no render e reagem a eventos (`MMA.events`).
- Fluxo do app (`MMA.App`, em `main.js`): `menu` (luta-demonstração parada ao fundo) →
  `fight` → `paused` → `result`. A partida (`MMA.Match`) tem as fases `intro` → `fight` →
  `break` (intervalo) → … → `ended`.

### Input desacoplado do gameplay
- O gameplay **nunca** lê eventos do DOM. As fontes (`keyboardMouse.js`, `touch.js`) escrevem num
  estado bruto. `input.poll()` gera, a cada passo, um `InputState`:
  ```js
  { move: {x, y},        // [-1, 1], y+ = frente
    look: {dx, dy},      // delta de câmera do passo (px normalizados)
    pressed: Set<Action>, held: Set<Action> }
  ```
- Uma borda de "pressionado" fica travada até ser consumida, então um toque rápido entre dois
  passos não se perde. Com vários passos no mesmo frame, a borda só vale no primeiro.
- **Buffer de input de 8 frames:** um golpe apertado durante a recuperação sai assim que a janela
  de cancelamento abrir.
- Ações (`input/actions.js`): `JAB, CROSS, HOOK, UPPERCUT, LOW_KICK, HIGH_KICK, BLOCK, DODGE,
  GRAPPLE, PAUSE`. No solo e na finalização, as mesmas ações ganham significado contextual (ver §8).

### Controllers
- `PlayerController` e `AIController` têm a mesma interface:
  `getIntent(self, opponent, dt) → Intent`, com `move` em coordenadas de mundo.
  Um `Fighter` não sabe se é humano ou IA.
- O `PlayerController` usa **lock-on no eixo da luta**: W = em direção ao oponente,
  S = afastar, A/D = circular (direita do lutador). Com a câmera atrás em diagonal, isso
  coincide com "para dentro da tela" e esquerda/direita da tela.
- A IA só "vê" estado observável (estado e fase do golpe do oponente, distância, vida, stamina),
  com **atraso de reação**. Nunca lê o input bruto do jogador.

### Máquina de estados do lutador
Estados: `IDLE, MOVE, ATTACK, BLOCK, DODGE, HITSTUN, BLOCKSTUN, STAGGER, KNOCKDOWN, GETUP,
CLINCH, TAKEDOWN, SPRAWL, GROUND_TOP, GROUND_BOTTOM, SUB_ATTACK, SUB_DEFEND, KO, VICTORY,
DEFEATED`.
- Transição só via `fighter.setState(name, data)`, que também escolhe o clipe de animação.
  Nunca altere `fighter.state` diretamente (a única exceção é `startAttack`, que reinicia o
  estado `ATTACK` para permitir cancelamentos).
- `ATTACK` tem as fases `startup → active → recovery`, conduzidas pela frame data de `moves.js`.
- Clinch, queda, solo e finalização envolvem os dois lutadores ao mesmo tempo: quem conduz é
  a **sessão** em `match.session` (`combat/grappling.js`). Nesses estados o `Fighter` não se
  move sozinho; golpes dentro da sessão usam `fighter.action` (não `fighter.attack`).

## 6. Câmera em terceira pessoa (`render/camera.js`)

- Fica atrás do jogador em **diagonal** (`BASE_YAW` = 45° em relação ao eixo da luta; 2,9 m de
  distância, 1,9 m de altura), mirando o ponto médio entre os dois. Exatamente atrás, o jogador
  tampava o oponente; na diagonal **os dois lutadores ficam sempre enquadrados**.
- Segue com suavização exponencial (amortecimento independente do frame rate:
  `1 - Math.exp(-k * dt)`).
- Mouse ou arrasto no touch aplicam um offset de órbita: yaw limitado a ±70° e pitch entre −10° e
  +35°. Depois de ~1,5 s sem input de câmera, o offset volta suavemente para 0.
- A câmera fica sempre dentro do octógono (raio menos 0,3 m). A grade é semitransparente para
  nunca esconder a luta.
- Em knockdown e KO há um leve zoom e um tremor de câmera (`shake`, com intensidade decaindo).
- Quando a luta vai para o chão (ou alguém está caído), a câmera se aproxima do centro da ação
  e mira mais baixo (`GROUND_*`).
- O lutador sempre encara o oponente quando está em pé (lock-on automático) e o movimento é
  relativo ao eixo da luta (ver §5): **W = avançar, S = recuar, A/D = circular**.

## 7. Controles

Os bindings são dados (tabela em `input/actions.js`), não código espalhado. Use `event.code`
(posição física da tecla) em vez de `event.key`, para funcionar em layouts ABNT2, AZERTY etc.

### Teclado + mouse

| Ação | Tecla |
|---|---|
| Mover | `W A S D` (alternativa: setas) |
| Câmera | Mouse (pointer lock) |
| Jab | Botão esquerdo |
| Direto (cross) | Botão direito |
| Gancho | `Q` |
| Uppercut | `E` |
| Chute baixo | `F` |
| Chute alto | `R` |
| Guarda (segurar) | `Shift` |
| Esquiva (+ direção) | `Espaço` |
| Agarrar: clinch / queda / finalizar | `G` |
| Pausa | `Esc` ou `P` |
| Mudo | `M` |

- O pointer lock é pedido no clique sobre o canvas durante a luta. O navegador usa `Esc` para
  sair do pointer lock: escute `pointerlockchange` e pause o jogo quando ele for perdido.
- Chame `preventDefault` em `contextmenu` (botão direito), `Espaço`, `Tab` e setas (evita rolar a
  página).
- Ao perder o foco (`blur`), limpe todas as teclas seguradas, senão o lutador fica "andando
  sozinho".

### Touch (celular e tablet, em paisagem)

```
┌──────────────────────────────────────────────────────────┐
│ [vida/stamina P1]     ⏱ R1 1:42      [vida/stamina P2] ⏸ │
│                                                          │
│                      (arraste aqui = câmera)             │
│                                   [CH.BAIXO] [CH.ALTO]   │
│                                [AGARRAR]  [GANCHO]       │
│   ( joystick                 [ESQUIVA] [JAB]   [DIRETO]  │
│     dinâmico )               [GUARDA ]    [UPPER]        │
└──────────────────────────────────────────────────────────┘
```
- **Joystick dinâmico**: aparece onde o polegar toca nos 40% esquerdos da tela. Raio máximo de
  60 px e zona morta de 15%.
- **Câmera**: arrastar numa área vazia da metade direita (fora dos botões).
- **Botões**: alvo mínimo de 58×58 px (`--btn: clamp(58px, 15vmin, 80px)`; Guarda maior, pois
  é segurado), com `env(safe-area-inset-*)` respeitado. Os rótulos mudam conforme o contexto
  (`Match.playerContext()`: stand, pounce, clinch, groundTop, groundBottom, subAtk, subDef, down)
  e os botões relevantes piscam (ex.: os dois a alternar na finalização).
- Use **Pointer Events** com `pointerId` para multitoque real (andar, defender e golpear ao mesmo
  tempo). Use `setPointerCapture` no joystick.
- CSS: `touch-action: none`, `user-select: none`, `-webkit-touch-callout: none` e
  `overscroll-behavior: none`. Viewport:
  `width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover`.
  Use `100dvh` em vez de `100vh`.
- Os controles touch aparecem quando o último input foi `pointerType === 'touch'` e somem ao usar
  mouse ou teclado (dispositivos híbridos).
- Em retrato num aparelho touch, mostre um overlay "Gire o aparelho".
- Mostre o botão de tela cheia só se `document.fullscreenEnabled` (o iPhone não suporta).
- Vibração curta (`navigator.vibrate`) ao acertar e ao ser acertado, quando disponível e
  habilitada nas opções.

## 8. Combate

Valores atuais, já balanceados com o teste de simulação (§14). Ajuste em `config.js`/`moves.js`,
nunca na lógica.

### Golpes (frame data a 60 Hz)

| Golpe | Startup | Ativo | Recup. | Dano | Stamina | Alcance (m) | Alvo |
|---|---|---|---|---|---|---|---|
| Jab | 6 | 3 | 10 | 2 | 3 | 1,20 | cabeça |
| Direto | 9 | 3 | 14 | 4 | 5 | 1,20 | cabeça |
| Gancho | 11 | 3 | 16 | 6 | 7 | 0,90 | cabeça |
| Uppercut | 12 | 3 | 18 | 7 | 8 | 0,85 | cabeça |
| Chute baixo | 12 | 4 | 16 | 4 | 6 | 1,15 | pernas |
| Chute alto | 20 | 4 | 24 | 10 | 12 | 1,30 | cabeça |
| Agarrar | 14 | 6 | 26 | — | 15 | 0,90 | queda |
| Soco no solo E / D | 8 / 11 | 3 | 12 / 14 | 3 / 4 | 4 / 5 | — | cabeça |
| Joelhada (clinch) | 10 | 3 | 14 | 4 | 6 | — | corpo |
| Soco curto (clinch) | 8 | 3 | 12 | 3 | 4 | — | cabeça |

- **Alcance** é a distância centro a centro em que a hitbox realmente conecta (medida pelo
  teste do §14) e é o que a IA usa para decidir. Mudou pose, `lunge` ou hitbox? Meça de novo.
- Golpes de clinch e de solo não usam hitbox: acertam no frame de contato e só checam a defesa.
- **Hitstop:** 4 frames no acerto, 6 no contra-ataque e 2 no bloqueio.

- O keyframe de **contato** da animação tem que coincidir com o primeiro frame ativo. Se mudar um,
  mude o outro.
- **Cancelamento:** jab e direto podem ser cancelados em outro soco nos 4 primeiros frames de
  recuperação (combos).
- **Hit:** cada ataque acerta no máximo uma vez (`attack.hasHit`). O hitstun é proporcional ao
  dano.

### Vida, stamina e dano
- Três áreas de dano: **cabeça**, **corpo** e **pernas**, com 100 pontos cada.
  - Cabeça a 0 → **KO**.
  - Dano no corpo reduz a regeneração de stamina. Corpo ou pernas a 0 dão chance de knockdown.
  - Dano nas pernas reduz a velocidade de movimento (até −40%).
- **Recuperação:** parte do dano é permanente (cabeça 50%, corpo 60%, pernas 100%) e baixa o
  "teto" da barra (faixa listrada no HUD). O resto volta a 2,5 pontos/s depois de 2 s sem
  apanhar. Sem isso, as lutas acabavam em ~30 s.
- **Stamina** de 0 a 100. Regenera 12/s parado, 6/s andando e 0 atacando. Abaixo de 25: startup
  +30%, dano ×0,7 e quedas mais fáceis de defender.
- **Guarda:** bloqueia 80% do dano de socos e chute alto vindos da frente e 40% do chute baixo.
  Quem defende gasta 50% do custo de stamina do golpe recebido.
- **Contra-ataque:** acertar durante o startup ou a recuperação do oponente dá dano ×1,5. Se a
  cabeça estiver abaixo de 30%, há chance de **knockdown** (35%, +15% se o golpe tiver dano ≥ 7;
  o chute alto também derruba sem ser contra-ataque). Contra-ataque com dano ≥ 7 sem
  knockdown deixa o oponente **atordoado**.
- **Esquiva:** 20 frames, com invulnerabilidade do frame 3 ao 12, custa 8 de stamina. A direção do
  joystick ou de WASD define slip lateral ou recuo.

### Agarramento e solo (`combat/grappling.js`)
- `GRAPPLE` a até 0,9 m tenta a **queda**. Chance base de 50%, mais `(stamina_atk − stamina_def)/200`,
  mais 25% se o defensor estiver em recuperação. O defensor que aperta `BLOCK` dentro de uma janela
  de 10 frames faz **sprawl** e anula a queda.
- Queda bem-sucedida → `GROUND_TOP` / `GROUND_BOTTOM`. Ações contextuais:

| Ação | Por cima (montada) | Por baixo |
|---|---|---|
| JAB / CROSS | ground and pound (ver tabela) | — |
| BLOCK | — | proteger (dano −60%) |
| DODGE | levantar e se afastar | apertar repetido enche a barra de escape |
| GRAPPLE | finalização (Americana) | finalização (Triângulo) |

- Escape: +5 por toque (× agarrão × fôlego), perde 12/s e cada soco limpo de quem está por cima
  tira 8. Em 100 os dois levantam. Sem golpe por 8 s, o árbitro levanta os lutadores.

- **Finalização:** minigame de alternância. Quem ataca alterna JAB/CROSS, quem defende alterna
  BLOCK/DODGE. No touch são dois botões, também alternados. Começa em 35 (por cima) ou 30
  (por baixo); cada toque alternado vale +4 para quem ataca e −4,5 para quem defende (repetir o
  mesmo botão vale 25%), ponderado por fôlego e agarrão, e a barra cai 4/s a favor de quem
  defende. Em 100 → finalização (o oponente bate); em 0 ou após 8 s → escape e os dois levantam.
  A IA aperta em ritmo definido pela dificuldade.

### Partida (`game/match.js`)
- 3 rounds de **2 min** (1/2/3 min no menu) com 5 s de intervalo. No intervalo a stamina volta a
  100, o dano superficial some e 20% do dano permanente é recuperado.
- Vitórias:
  - **KO**;
  - **TKO**: 5 golpes sem resposta em 4 s no solo com a cabeça abaixo de 20%;
  - **Finalização**;
  - **Decisão**: 3 juízes pontuam 10-9 por round, considerando golpes significativos, dano, quedas
    e tempo de controle, com um pequeno ruído por juiz (`MMA.rng`). Pode ser unânime, dividida
    ou empate.

### IA (`control/aiController.js`)
- Decisão por utilidade a cada intervalo de decisão: gerencia distância (usa o `range` de cada
  golpe), stamina, pune golpes que erram, faz combos e varia padrões para não ficar previsível.
- Defesa por **reação** (vê o golpe começar com o atraso da dificuldade; o jab de 100 ms é mais
  rápido que qualquer reação) e por **antecipação** (sobe a guarda na distância de troca).
  Lê tentativas de queda um pouco mais rápido (60% do atraso) para poder fazer sprawl.

| Dificuldade | Reação | Defender (reação) | Guarda antecipada | Decisão | Agressividade |
|---|---|---|---|---|---|
| Fácil | 450 ms | 30% | 25% | 700 ms | baixa |
| Médio | 300 ms | 55% | 42% | 520 ms | média |
| Difícil | 180 ms | 75% | 55% | 380 ms | alta, pune erros |

- Resultado típico em IA × IA (rounds de 2 min): KO no R2–R3, algumas finalizações e decisões.

## 9. Lutadores e animação (sem assets externos)

- **Rig procedural** (`fighter/rig.js`): hierarquia de `THREE.Group` com juntas
  `hips → spine → chest → neck → head`, braços `shoulder → upperArm → foreArm → hand` e pernas
  `thigh → shin → foot`, todos com lado `L`/`R`. As malhas usam `CapsuleGeometry`, `SphereGeometry`
  (luvas, cabeça) e `BoxGeometry` (pés). A altura é de cerca de 1,80 m.
- A aparência é parametrizada (tom de pele, cor do calção e das luvas, físico) para gerar
  lutadores diferentes. **Personagens, nomes e marca são originais.** Não use nomes, aparência ou
  identidade visual de atletas, eventos ou organizações reais.
- **Animação por dados** (`fighter/poses.js`): uma pose é `{ jointName: [x, y, z] }` em radianos;
  um clipe é uma lista de keyframes `{ f: frame, pose, ease }`. O `animator.js` interpola com
  quaternions (`slerp`) e tem camadas:
  1. base: clipe do estado atual, com blend de ~6 frames entre clipes;
  2. aditiva: respiração e balanço da guarda no idle, inclinação ao andar;
  3. aditiva: reação de impacto (cabeça e tronco jogados na direção do golpe).
- **Hitboxes e hurtboxes** são esferas presas a juntas:
  - ataque: punho ou pé, com raio de 0,12 m;
  - defesa: cabeça (0,13), tronco (2 × 0,18), coxas e canelas.
  - Calcule tudo em espaço de mundo após atualizar as matrizes (`updateMatrixWorld`).
- **Física simples**, sem motor de física:
  - colisão lutador × lutador como cilindros de raio 0,35 m com separação;
  - os dois ficam presos dentro do octógono (usar o apótema);
  - knockback por velocidade com amortecimento.

## 10. Cenário, render e áudio

- **Arena** (`render/arena.js`):
  - octógono com 9 m de diâmetro;
  - lona com logo desenhado em `CanvasTexture`;
  - grade com textura de alambrado em canvas, `alphaTest` e `DoubleSide`;
  - postes acolchoados;
  - público em `InstancedMesh` low-poly na penumbra.
- **Luz:** `HemisphereLight` mais uma `DirectionalLight` principal com sombra (PCFSoft), mais spots
  sobre o octógono. Materiais `MeshStandardMaterial`. Use os padrões de cor da r160
  (`outputColorSpace = SRGBColorSpace`).
- **Áudio** (`audio/sfx.js`), todo sintetizado com Web Audio:
  - soco: ruído curto com envelope e lowpass;
  - golpe bloqueado: clique mais agudo;
  - gongo: parciais senoidais;
  - público: ruído filtrado em loop, com volume que reage à ação.
  - O estado de mudo é salvo em `localStorage` (com `try/catch`).

## 11. UI

- HUD e menus são **DOM sobre o canvas** (HTML e CSS), não WebGL. Use `<button>` de verdade.
- Fluxo: **Título → Escolha de lutador e dificuldade → Luta → Pausa → Resultado (revanche / menu)**.
- HUD:
  - vida de cabeça, corpo e pernas de cada lutador;
  - stamina;
  - round e cronômetro;
  - textos de evento ("KNOCKDOWN!", "FINALIZAÇÃO!").
- Opções: sensibilidade da câmera, inverter eixo Y, volume/mudo, vibração, qualidade gráfica
  (auto/baixa/alta).

## 12. Performance (meta: 60 FPS em celular intermediário)

- `renderer.setPixelRatio(Math.min(devicePixelRatio, isTouch ? 1.5 : 2))`.
- Sombras: mapa de 1024 no desktop. No celular, 512 ou sombra falsa (disco escuro sob o
  lutador). Só a luz principal projeta sombra.
- Mire em menos de 100 draw calls: reaproveite geometrias e materiais e use `InstancedMesh` no
  público.
- Qualidade "auto": se a média de frame passar de 20 ms por 3 s, reduza pixel ratio e sombras.
- Redimensione o renderer e a câmera em `resize` e `orientationchange`.

## 13. Debug (parâmetros de URL funcionam em `file://`)

| Parâmetro | Efeito |
|---|---|
| `?debug=1` | painel FPS/ms, hitboxes e hurtboxes em wireframe, nome do estado sobre cada lutador, `MMA` exposto no console |
| `?seed=123` | seed fixa do `MMA.rng` (reproduzir bugs) |
| `?autostart=1` | pula os menus e vai direto para a luta |
| `?ai=off` | oponente parado (saco de pancada) |
| `?round=30` | duração do round em segundos |
| `?touch=1` | força os controles touch no desktop |

Com `?debug=1`: `H` alterna as hitboxes e `.` avança 1 frame enquanto o jogo está pausado.

## 14. Como verificar uma mudança

1. **Sintaxe:** `for f in $(find js -name '*.js'); do node --check "$f" || break; done`
   (`node --check` só verifica o primeiro arquivo que recebe, por isso o loop). Confira também
   se todo `.js` aparece no `index.html`:
   `for f in $(find js -name '*.js'); do grep -q "$f" index.html || echo "FALTA $f"; done`.
2. **Abrir de verdade via `file://`:** é obrigatório testar assim, não com um servidor local, que
   mascara os problemas da §1. No ambiente em nuvem, use o Playwright já instalado. O WebGL no
   headless precisa do SwiftShader:
   ```js
   // salve FORA do repo (ex.: no scratchpad) e rode com: node smoke.js /caminho/abs/index.html
   const { chromium, devices } = require('playwright');
   (async () => {
     const browser = await chromium.launch({
       args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
     for (const ctxOpts of [{ viewport: { width: 1280, height: 720 } },
                            devices['Pixel 7 landscape']]) {
       const page = await (await browser.newContext(ctxOpts)).newPage();
       const errors = [];
       page.on('pageerror', e => errors.push(e.message));
       page.on('console', m => m.type() === 'error' && errors.push(m.text()));
       await page.goto('file://' + process.argv[2] + '?autostart=1&seed=1');
       await page.waitForTimeout(2000);
       await page.screenshot({ path: `shot-${ctxOpts.hasTouch ? 'touch' : 'desktop'}.png` });
       console.log(ctxOpts.hasTouch ? 'touch' : 'desktop', errors.length ? errors : 'OK');
     }
     await browser.close();
   })();
   ```
3. **Zero erros no console** (o warning de depreciação do Three r160 é aceitável). Olhe os
   screenshots: os dois lutadores enquadrados e o HUD visível. No touch, os botões não podem se
   sobrepor e precisam respeitar a área segura.
4. Ao mexer em input, teste os **dois** esquemas. No headless, `page.touchscreen.tap` gera
   pointer events de touch reais; para o joystick, despache `PointerEvent` sintéticos
   (`pointerType: 'touch'`) na `.tz-left`.
5. **Balanceamento: simulação acelerada IA × IA.** Com o jogo aberto (`?autostart=1&seed=N`),
   pare o loop e chame o passo direto, sem render:
   ```js
   // dentro de page.evaluate
   const A = MMA.App; A.loop.simulating = false; A.state = 'paused';
   const m = A.match; m.f1.controller = new MMA.AIController('hard');
   while (m.phase !== 'ended') m.update(MMA.CONFIG.DT);
   // m.result → { method: 'KO'|'TKO'|'SUB'|'DEC'|'DRAW', round, time, ... }
   ```
   Rode ~12 lutas com seeds e dificuldades diferentes e veja a distribuição de resultados.
   Para medir o alcance de um golpe: `m.f1.reset(0,-D/2,0); m.f2.reset(0,D/2,Math.PI);
   m.f1.startAttack('JAB')`, avance ~80 passos e veja `m.f1.attack.hasHit` para vários `D`.

## 15. Checklist antes de concluir

- [ ] Abre e joga via `file://` sem servidor, sem internet e sem erros no console.
- [ ] Todo arquivo `.js` novo tem a tag `<script>` no `index.html`, na ordem certa.
- [ ] Nenhum `import`/`export`, `fetch` local ou asset binário externo foi introduzido.
- [ ] Funciona com teclado + mouse **e** com touch (multitoque).
- [ ] Números de balanceamento em `config.js`/`moves.js`; textos em `strings.js`.
- [ ] Nada de alocação nova no hot loop; recursos descartados no reset.
- [ ] Este CLAUDE.md foi atualizado se alguma decisão mudou.
