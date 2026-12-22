# DERIVA

Jogo de sobrevivência no mar em pixel art, direto no navegador.

**Versão nova, 0.3.2 (3D):** https://enio-123.github.io/deriva-v1/novo/

**Versão antiga, 0.2.0 (2D):** https://enio-123.github.io/deriva-v1/

## Versão nova (0.3.2)
Abra em um computador com placa de vídeo, no Chrome ou no Edge. A primeira abertura baixa uns 80 MB.

### Controles
- WASD: andar. Mouse: olhar e mirar. Shift: correr. Espaço: pular (segure perto da água para mergulhar). C: agachar e afundar.
- F: usar, pegar, subir e abrir. Q e E: girar a câmera. Botão esquerdo: atacar ou usar o que está na mão. Botão direito: defender e mirar.
- Tab: mochila. M: mapa. N: caderno. B: construir. H: cuidar do corpo. P: fotografar. L: luz. X: largar. 1 a 8: itens.
- V (segurar): falar com os amigos por perto. G: acenar; segurando, apontar.
- Esc: pausa, opções e salvar. As teclas mudam nas opções.

### Jogar com amigos (até 4)
1. Todos abrem o mesmo link. Um escolhe **Jogar com amigos** e cria a sala: aparece um código de 5 letras.
2. Os outros escolhem **Jogar com amigos**, digitam o código e entram.
3. Quando todos aparecerem na sala, o dono começa a expedição.
4. Amigo caído: chegue perto e segure F para levantar.

O mundo, o clima, as coisas, os baús, as construções, os barcos, os animais, os monstros e os piratas são os mesmos para todos. Por enquanto, os chefes e o que vive dentro de cavernas e ruínas são de cada computador. Só quem criou a sala salva o mundo; o corpo e a mochila de cada amigo ficam guardados no computador dele.

## Versão antiga (0.2.0)

### Controles
- WASD ou clique: andar. No barco, clique na água para traçar o rumo (W/S vela, A/D leme).
- J ou clique no inimigo: atacar. Espaço: esquivar (no barco, remar).
- E: embarcar, desembarcar, abrir e falar. F: lanterna ou ferramenta na mão. Q: trocar de ferramenta.
- Tab ou M: carta. G: pescar. Segure B: baldear. Segure R: consertar. C: mergulhar.
- Esc: pausa (salvar e sair, opções, controles, modo foto). Controle Xbox também funciona.

### Como zerar
Vença os 8 chefes e junte as 8 relíquias. Com as 8, o Olho do Mar abre na carta: vença o Kraken ancião. Depois o mar continua aberto.

### Jogar com amigos (até 4)
1. Abra o link acima. Nova expedição > **Com amigos: criar sala**. Aparece um código de 5 letras.
2. O amigo abre o mesmo link, Nova expedição > **Entrar na sala de um amigo** e digita o código.
3. Um barco para todos: quem chega primeiro no leme pilota, os outros remam com Espaço.
4. Amigo caído: chegue perto e segure E para levantar. Se todos caírem, a expedição acaba.

O online funciona pelo link do GitHub (não pela prévia do claude.ai). Só quem criou a sala salva a expedição.

O código fica em `src/`. O `tools/build.py` junta tudo em `index.html`. As novidades de cada versão estão em `NOTAS.md`.
