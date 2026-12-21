# DERIVA

Jogo de sobrevivência no mar em pixel art, direto no navegador.

**Jogar:** https://enio-123.github.io/deriva-v1/

## Controles
- WASD ou clique: andar. No barco, clique na água para traçar o rumo.
- J ou clique no inimigo: atacar. Espaço: esquivar (no barco, remar).
- E: embarcar e desembarcar. F: lanterna. Esc: pausa (salvar e sair, opções, modo foto).
- Controle Xbox também funciona.

## Jogar com amigos (até 4)
1. Abra o link acima. Nova expedição > **Com amigos: criar sala**. Aparece um código de 5 letras.
2. O amigo abre o mesmo link, Nova expedição > **Entrar na sala de um amigo** e digita o código.
3. Um barco para todos: quem chega primeiro no leme pilota, os outros remam com Espaço.
4. Amigo caído: chegue perto e segure E para levantar. Se todos caírem, a expedição acaba.

O online funciona pelo link do GitHub (não pela prévia do claude.ai). Só quem criou a sala salva a expedição.

O código fica em `src/`. O `tools/build.py` junta tudo em `index.html`. As novidades de cada versão estão em `NOTAS.md`.
