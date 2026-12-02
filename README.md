# MMASS

Jogo de luta de MMA em 3D com câmera em terceira pessoa, feito com HTML, CSS, JavaScript puro e
Three.js. Não tem servidor, build nem dependências para instalar.

## Como jogar

Abra o `index.html` no navegador (duplo clique). Funciona offline, inclusive direto do disco
(`file://`), no desktop e no celular (na horizontal).

## Controles

| Ação | Teclado + mouse | Touch |
|---|---|---|
| Mover | W A S D / setas | Joystick (lado esquerdo) |
| Câmera | Mouse | Arrastar no lado direito |
| Jab / Direto | Botão esquerdo / direito | Jab / Direto |
| Gancho / Uppercut | Q / E | Gancho / Upper |
| Chute baixo / alto | F / R | Ch. baixo / Ch. alto |
| Guarda (segurar) | Shift | Guarda |
| Esquiva (+ direção) | Espaço | Esquiva |
| Clinch / queda / finalizar | G | Agarrar |
| Pausa / mudo | Esc ou P / M | ⏸ |

No chão, por cima: socos com os cliques, **G** tenta a finalização e **Espaço** levanta.
Por baixo: segure **Shift** para proteger e aperte **Espaço** repetidamente para escapar.
Na finalização, alterne os dois botões indicados o mais rápido que puder.

## Parâmetros de URL (debug)

`?debug=1` (FPS e hitboxes), `?seed=123`, `?autostart=1`, `?ai=off`, `?round=30` e `?touch=1`.

## Para desenvolver

Leia o [`CLAUDE.md`](CLAUDE.md): ele traz as restrições (o jogo precisa rodar em `file://`), a
arquitetura, as convenções e como testar.
