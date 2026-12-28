// Documentation pages (Portuguese and English; Spanish readers see English).
// GIFs in ./docs/ are recorded from the app itself by scripts/media.mjs in GitHub Actions.
const P = (slug, group, icon, title, pt, en) => ({ slug, group, icon, title, body: { pt, en } });

export const DOCS = [
  P('start', 'start', 'flag', { pt: 'Primeiros passos', en: 'First steps', es: 'Primeros pasos' }, `
# Primeiros passos

O RoboForge Arena é uma plataforma de competição de robôs em 3D que roda no navegador. Tudo é feito em JavaScript: abre em poucos segundos, funciona em computadores simples da escola e pode ser **instalado como aplicativo** (botão :icon:install_desktop: no topo, quando o navegador oferecer).

![Visão geral](./docs/overview.gif)

## As quatro áreas

- :icon:precision_manufacturing: **Montar**: você monta o robô em 3D com blocos, rodas, sensores, servos e modelos importados.
- :icon:code_blocks: **Programar e testar**: você escreve o programa (blocos, JavaScript, Python ou Portugol) e roda na arena ao lado.
- :icon:emoji_events: **Torneios**: o professor cria torneios, as equipes se inscrevem e as partidas são transmitidas ao vivo.
- :icon:groups: **Equipe**: a equipe trabalha no mesmo robô e no mesmo código ao mesmo tempo.

## Projetos

Cada projeto guarda **um robô e seus programas** (um em cada linguagem). O botão com o nome do projeto, no topo, abre a lista de projetos:

- **Novo projeto**: começa de um robô pronto (seguidor de linha, sumô, mini sumô, resgate com garra) ou vazio.
- **Salvar arquivo** baixa um arquivo \`.rfa.json\` com robô e programas. **Abrir arquivo** carrega de volta.
- Tudo é salvo sozinho neste navegador. Não precisa de conta para montar, programar e testar, nem de internet depois que o app foi aberto uma vez.

> Dica: use **Salvar arquivo** para entregar trabalhos ao professor ou para levar o robô para outro computador.

## Seu primeiro teste em 1 minuto

1. Abra **Programar e testar**.
2. Escolha a competição **Corrida de seguidor de linha** no topo da arena.
3. Clique em :icon:play_arrow: **Rodar**. O robô pronto já vem com um programa de exemplo.
4. Veja o painel de sensores embaixo da arena e a linha do programa que está sendo executada (fica destacada no editor).
`, `
# First steps

RoboForge Arena is a 3D robot competition platform that runs in the browser. Everything is JavaScript: it opens in seconds, runs on simple school computers and can be **installed as an app** (the :icon:install_desktop: button at the top, when the browser offers it).

![Overview](./docs/overview.gif)

## The four areas

- :icon:precision_manufacturing: **Build**: assemble the robot in 3D with blocks, wheels, sensors, servos and imported models.
- :icon:code_blocks: **Program & test**: write the program (blocks, JavaScript, Python or Portugol) and run it in the arena next to it.
- :icon:emoji_events: **Tournaments**: teachers create tournaments, teams register and matches are broadcast live.
- :icon:groups: **Team**: the team works on the same robot and the same code at the same time.

## Projects

Each project holds **one robot and its programs** (one per language). The button with the project name at the top opens the project list:

- **New project** starts from a ready robot (line follower, sumo, mini sumo, rescue with gripper) or an empty one.
- **Save file** downloads a \`.rfa.json\` file with the robot and programs. **Open file** loads it back.
- Everything is saved automatically in this browser. You need no account to build, program and test, and no internet after the app was opened once.

## Your first test in one minute

1. Open **Program & test**.
2. Pick **Line follower race** at the top of the arena.
3. Click :icon:play_arrow: **Run**. The ready robot comes with an example program.
4. Watch the sensor panel under the arena and the program line being executed (highlighted in the editor).
`),

  P('build-basics', 'build', 'precision_manufacturing', { pt: 'Como montar um robô', en: 'How to build a robot', es: 'Cómo construir un robot' }, `
# Como montar um robô

![Montador](./docs/builder.gif)

## Direções do robô

- **+Z é a frente** (seta verde no chão).
- **+X é a esquerda** do robô e **−X a direita**.
- **+Y é para cima**. O chão fica em Y = 0.

As medidas aparecem em **centímetros** e a massa em **gramas**.

## Adicionar e ajustar peças

1. Clique numa peça da paleta (bloco, placa, cilindro, roda, sensor...).
2. Clique na peça no 3D para selecionar. Arraste as **setas** para mover (tecla **W**) e os **anéis** para girar (tecla **E**).
3. No painel da direita ajuste posição, rotação, tamanho, cor, massa e **porta**.
4. **Duplicar** (Ctrl+D) e **Espelhar** criam cópias. Espelhar coloca a cópia do outro lado, ótimo para rodas e sensores laterais.
5. **Desfazer** (Ctrl+Z) e **Refazer** (Ctrl+Y ou Ctrl+Shift+Z) funcionam para tudo.

## Alinhar peças

1. Clique na peça que deve **ficar parada** (ela é a referência).
2. Segure **Shift** ou **Ctrl** e clique nas outras peças (no 3D ou na lista). Elas ficam com contorno azul-claro.
3. Na primeira peça aparecem **bolinhas coloridas**: vermelhas no eixo X (lados), verdes no Y (base e topo), azuis no Z (frente e trás) e uma branca no centro. As mais claras centralizam naquele eixo.
4. Passe o mouse numa bolinha para ver o que ela faz e clique: as outras peças se alinham com a primeira, que não sai do lugar. Os mesmos comandos ficam em botões no painel da direita.

## Peças disponíveis

| Peça | Para que serve |
|---|---|
| Bloco, placa, cilindro, esfera | Estrutura do robô (chassi, para-choque, lastro) |
| Roda | Tração, com motor próprio (porta M1, M2...) |
| Roda boba | Apoio que desliza sem atrito |
| Sensor de distância | Mede até um objeto à frente (porta D1...) |
| Sensor de cor | Lê cor e claridade, serve para linhas (porta C1...) |
| Sensor de toque | Avisa quando encosta em algo (porta T1...) |
| Servo | Gira peças presas a ele: braços, garras, elevadores (porta S1...) |
| LED | Acende com a cor que o programa mandar |
| Modelo 3D | Importa GLB, STL ou OBJ |

## Massa e tamanho

A barra embaixo do 3D mostra **largura × comprimento × altura** e a **massa total**. Escolha uma competição em "Conferir com as regras" para ver se o robô está dentro dos limites.

> A massa muda o comportamento: robôs pesados empurram mais no sumô, mas aceleram e freiam devagar.
`, `
# How to build a robot

![Builder](./docs/builder.gif)

## Robot directions

- **+Z is the front** (green arrow on the floor).
- **+X is the robot's left** and **−X its right**.
- **+Y is up**. The floor is at Y = 0.

Sizes are shown in **centimetres** and mass in **grams**.

## Adding and adjusting parts

1. Click a part in the palette (block, plate, cylinder, wheel, sensor...).
2. Click the part in 3D to select it. Drag the **arrows** to move (key **W**) and the **rings** to rotate (key **E**).
3. In the right panel set position, rotation, size, colour, mass and **port**.
4. **Duplicate** (Ctrl+D) and **Mirror** make copies. Mirror puts the copy on the other side, great for wheels and side sensors.
5. **Undo** (Ctrl+Z) and **Redo** (Ctrl+Y or Ctrl+Shift+Z) work for everything.

## Aligning parts

1. Click the part that must **stay still** (the reference).
2. Hold **Shift** or **Ctrl** and click the other parts (in 3D or in the list). They get a light-blue outline.
3. **Coloured balls** appear on the first part: red on X (sides), green on Y (bottom and top), blue on Z (front and back) and a white one in the centre. The lighter ones centre on that axis.
4. Hover a ball to see what it does and click it: the other parts line up with the first one, which does not move. The same commands are buttons in the right panel.

## Available parts

| Part | What it is for |
|---|---|
| Block, plate, cylinder, sphere | Robot structure (chassis, bumper, ballast) |
| Wheel | Traction with its own motor (port M1, M2...) |
| Caster ball | Support that slides without friction |
| Distance sensor | Measures to an object ahead (port D1...) |
| Colour sensor | Reads colour and brightness, used for lines (port C1...) |
| Touch sensor | Tells when it bumps into something (port T1...) |
| Servo | Rotates the parts attached to it: arms, grippers, lifts (port S1...) |
| LED | Lights up with the colour the program sets |
| 3D model | Imports GLB, STL or OBJ |

## Mass and size

The bar under the 3D view shows **width × length × height** and the **total mass**. Pick a competition in "Check against rules" to see whether the robot fits.
`),

  P('build-wheels', 'build', 'trip_origin', { pt: 'Rodas e motores', en: 'Wheels and motors', es: 'Ruedas y motores' }, `
# Rodas e motores

![Rodas girando](./docs/wheels.gif)

Cada roda tem o seu motor, identificado pela **porta** (M1, M2, M3...). A roda gira em torno do seu **eixo X** (vermelho).

## Fazer as rodas girarem certo

- **Sentido de giro = Automático** (recomendado): velocidade positiva sempre leva o robô **para frente**, não importa para que lado você girou a roda.
- **Normal** e **Invertido** servem para casos especiais, como rodas montadas em ângulo ou robôs que andam de lado.
- Clique em :icon:autorenew: **Mostrar como as rodas giram para frente** para ver a animação.

## Esquerda e direita

Os comandos \`frente\`, \`girarDireita\` e \`motores(esquerda, direita)\` usam o **lado** de cada roda:

- Rodas em **X positivo** são da **esquerda**; em **X negativo**, da **direita**.
- Dá para forçar o lado no campo **Lado**.
- Com 4 rodas, as duas de cada lado recebem a mesma velocidade (tração 4x4).

## Ajustes do motor

| Campo | Efeito |
|---|---|
| Raio | Rodas maiores andam mais rápido com o mesmo giro |
| Velocidade máxima (rpm) | Giro quando o programa manda 100 |
| Torque | Força do motor. Mais torque empurra mais no sumô |
| Aderência | Atrito com o chão. Pouca aderência faz a roda patinar |

> Velocidades vão de −100 a 100. A distância em cm por segundo é aproximadamente \`velocidade/100 × rpm/60 × 2π × raio\`.
`, `
# Wheels and motors

![Wheels turning](./docs/wheels.gif)

Each wheel has its own motor, identified by the **port** (M1, M2, M3...). The wheel spins around its **X axis** (red).

## Making wheels turn the right way

- **Turning direction = Automatic** (recommended): a positive speed always drives the robot **forward**, whichever way you rotated the wheel.
- **Normal** and **Inverted** are for special cases, like angled wheels or robots that drive sideways.
- Click :icon:autorenew: **Show how wheels turn when driving forward** to see the animation.

## Left and right

\`forward\`, \`turnRight\` and \`motors(left, right)\` use each wheel's **side**:

- Wheels at **positive X** are **left**; at **negative X**, **right**.
- You can force the side in the **Side** field.
- With 4 wheels, the two wheels of each side get the same speed (4x4 drive).

## Motor settings

| Field | Effect |
|---|---|
| Radius | Bigger wheels go faster at the same rotation |
| Top speed (rpm) | Rotation when the program asks for 100 |
| Torque | Motor force. More torque pushes harder in sumo |
| Grip | Friction with the floor. Low grip makes the wheel slip |
`),

  P('build-sensors', 'build', 'sensors', { pt: 'Sensores', en: 'Sensors', es: 'Sensores' }, `
# Sensores

Todo sensor olha ao longo do seu **eixo Z local** (seta azul). Gire o sensor para apontar para onde precisa. A arena mostra os **feixes** dos sensores (botão :icon:flare:): verde quando acertam algo, vermelho quando não veem nada, amarelo para os de cor.

![Feixes dos sensores](./docs/sensors.gif)

## Sensor de distância (D1, D2...)

- Mede em **cm** até o primeiro objeto. Retorna **999** quando não vê nada dentro do alcance.
- Use na frente para paredes e adversários, e nas laterais para seguir paredes no labirinto.

## Sensor de cor (C1, C2...)

- Já vem apontado para baixo. Deixe **1 a 3 cm acima do chão**.
- \`cor(1)\` devolve o nome da cor ("preto", "branco", "verde", "vermelho", "azul", "amarelo", "cinza"...). \`luz(1)\` devolve a claridade de 0 a 100. \`rgb(1)\` devolve [R, G, B].
- **Seguidor de linha**: dois sensores, um de cada lado da linha (por exemplo X = +2,2 cm e −2,2 cm).
- **Sumô**: sensores perto das bordas da frente veem a borda branca do ringue.

## Sensor de toque (T1...)

- Fica **verdadeiro** enquanto encosta em parede, objeto ou outro robô. O chão não conta.
- Ótimo como para-choque.

## Giroscópio e encoders

- \`giroscopio()\` dá a direção do robô de 0 a 360 graus (aumenta ao virar à direita). É ele que faz \`girarGraus(90)\` funcionar.
- \`encoder("M1")\` diz quanto a roda girou em graus. \`andarCm(20)\` usa os encoders para andar uma distância.
`, `
# Sensors

Every sensor looks along its **local Z axis** (blue arrow). Rotate the sensor to point it where you need. The arena shows the sensor **beams** (the :icon:flare: button): green when they hit something, red when they see nothing, yellow for colour sensors.

![Sensor beams](./docs/sensors.gif)

## Distance sensor (D1, D2...)

- Measures in **cm** to the first object. Returns **999** when nothing is within range.
- Use it at the front for walls and opponents, and on the sides to follow walls in mazes.

## Colour sensor (C1, C2...)

- It comes pointing down. Keep it **1 to 3 cm above the floor**.
- \`color(1)\` returns the colour name in English ("black", "white", "green"...), \`cor(1)\` in Portuguese. \`light(1)\` returns brightness 0–100. \`rgb(1)\` returns [R, G, B].
- **Line follower**: two sensors, one on each side of the line (for example X = +2.2 cm and −2.2 cm).
- **Sumo**: sensors near the front corners see the white edge of the ring.

## Touch sensor (T1...)

- It is **true** while touching a wall, an object or another robot. The floor does not count.

## Gyro and encoders

- \`gyro()\` gives the robot heading from 0 to 360 degrees (grows when turning right). It powers \`turnDegrees(90)\`.
- \`encoder("M1")\` tells how far the wheel turned in degrees. \`driveCm(20)\` uses the encoders to drive a distance.
`),

  P('build-grippers', 'build', 'back_hand', { pt: 'Servos, braços e garras', en: 'Servos, arms and grippers', es: 'Servos, brazos y garras' }, `
# Servos, braços e garras

![Garra](./docs/claw.gif)

Um **servo** gira as peças **presas a ele** em torno do seu eixo X (vermelho), até um ângulo entre o mínimo e o máximo.

## Garra pronta

O botão :icon:back_hand: **Garra pronta** adiciona na frente do robô:

- um servo **elevador** (positivo = sobe),
- dois servos de **dedo** (positivo = abre, negativo = fecha),
- o braço e os dois dedos amarelos.

\`\`\`python
servo("S1", 0)      # braço embaixo
servo("S2", 40)     # abre os dedos
servo("S3", 40)
esperar(400)
andarCm(8)
servo("S2", -20)    # fecha
servo("S3", -20)
esperar(500)
servo("S1", 45)     # levanta
\`\`\`

## Montando a sua própria garra

1. Adicione um **Servo** e posicione onde fica o eixo (a "dobradiça").
2. Gire o servo para o eixo X apontar na direção da dobradiça. Ex.: rotação Z = 90 faz o eixo ficar vertical (os dedos abrem para os lados).
3. Adicione blocos (dedos, pá, braço) e, em **Preso em**, escolha o servo. Essas peças vão girar com ele.
4. Servos podem ficar presos em outros servos: um elevador carregando dois dedos, por exemplo.
5. Ajuste **ângulo mínimo, máximo e inicial** e o **torque** (força).

> Para pegar bolinhas de 5 cm, deixe os dedos uns 6 cm afastados quando abertos.
`, `
# Servos, arms and grippers

![Gripper](./docs/claw.gif)

A **servo** rotates the parts **attached to it** around its X axis (red), to an angle between its minimum and maximum.

## Ready gripper

The :icon:back_hand: **Ready gripper** button adds at the front of the robot:

- a **lift** servo (positive = up),
- two **finger** servos (positive = open, negative = close),
- the arm and the two yellow fingers.

\`\`\`python
servo("S1", 0)      # arm down
servo("S2", 40)     # open fingers
servo("S3", 40)
esperar(400)
andarCm(8)
servo("S2", -20)    # close
servo("S3", -20)
esperar(500)
servo("S1", 45)     # lift
\`\`\`

## Building your own gripper

1. Add a **Servo** and place it where the hinge is.
2. Rotate the servo so its X axis points along the hinge. Rotation Z = 90 makes the axis vertical (fingers open sideways).
3. Add blocks (fingers, scoop, arm) and set **Attached to** to the servo. Those parts rotate with it.
4. Servos can be attached to other servos: a lift carrying two fingers, for example.
5. Set **minimum, maximum and start angle** and the **torque** (strength).
`),

  P('build-models', 'build', 'deployed_code', { pt: 'Importar modelos 3D', en: 'Importing 3D models', es: 'Importar modelos 3D' }, `
# Importar modelos 3D

Use :icon:deployed_code_account: **Importar modelo 3D** para trazer peças feitas no Tinkercad, Fusion, Blender, SketchUp ou baixadas da internet.

- Formatos: **GLB/GLTF** (metros), **STL** e **OBJ** (milímetros). Até 1,5 MB.
- Ajuste a **escala** se o modelo vier grande ou pequeno demais.
- **Forma de colisão**: *Caixa* (rápida), *Forma envolvente* (segue o contorno, boa para pás e rampas) ou *Só enfeite* (não bate em nada).
- O modelo pode ser preso a um servo, como qualquer peça.

> Modelos pesados deixam o projeto da equipe lento para sincronizar. Prefira modelos simples.
`, `
# Importing 3D models

Use :icon:deployed_code_account: **Import 3D model** to bring parts made in Tinkercad, Fusion, Blender, SketchUp or downloaded from the internet.

- Formats: **GLB/GLTF** (metres), **STL** and **OBJ** (millimetres). Up to 1.5 MB.
- Change the **scale** if the model is too big or too small.
- **Collision shape**: *Box* (fast), *Wrapped shape* (follows the outline, good for scoops and ramps) or *Decoration only*.
- A model can be attached to a servo, like any part.
`),

  P('guides', 'build', 'construction', { pt: 'Guias: robôs para cada desafio', en: 'Guides: robots for each challenge', es: 'Guías' }, `
# Guias: robôs para cada desafio

Todos estes robôs estão em **Novo projeto** como ponto de partida.

## Seguidor de linha

- Chassi leve (cerca de 600 g), duas rodas de 3,5 cm atrás do centro e uma **roda boba** na traseira.
- **Dois sensores de cor** na frente, 2 cm acima do chão, separados cerca de 4,5 cm (a linha tem 2 cm).
- Quanto mais à frente estiverem os sensores, mais cedo o robô vê as curvas.

## Sumô (3 kg e mini sumô)

- Pesado e baixo: massa perto do limite (3 kg no sumô, 500 g no mini sumô).
- Uma **lâmina** inclinada na frente, quase tocando o chão, para entrar por baixo do adversário.
- **Sensor de distância** na frente para achar o adversário e **dois sensores de cor** nos cantos da frente para não cair.
- Mini sumô: no máximo **10 × 10 cm**. Sumô 3 kg: **20 × 20 cm**.

## Combate

- Robô largo e baixo, com para-choque forte. O objetivo é empurrar o outro para um buraco.
- Robô parado por 10 s perde: mantenha-se em movimento.

## Resgate (RoboCup Junior Rescue Line e OBR)

- Seguidor de linha + **garra** + sensor de distância na frente (obstáculo e vítimas).
- Até **25 × 25 × 25 cm**.
- Um **sensor de cor** a mais ajuda a ver os marcadores verdes das interseções.

## Labirinto (RoboCup Junior Rescue Maze)

- Robô compacto (menor que um ladrilho de 30 cm) com **distância na frente e nas laterais**.
- Sensor de cor apontado para baixo para ver ladrilhos pretos, e outro de lado para achar as vítimas coloridas nas paredes.
`, `
# Guides: robots for each challenge

All these robots are in **New project** as a starting point.

## Line follower

- Light chassis (about 600 g), two 3.5 cm wheels behind the centre and a **caster** at the back.
- **Two colour sensors** at the front, 2 cm above the floor, about 4.5 cm apart (the line is 2 cm wide).

## Sumo (3 kg and mini sumo)

- Heavy and low: mass near the limit (3 kg in sumo, 500 g in mini sumo).
- A sloped **blade** at the front, almost touching the floor.
- A **distance sensor** at the front to find the opponent and **two colour sensors** at the front corners so you do not fall.
- Mini sumo: at most **10 × 10 cm**. Sumo 3 kg: **20 × 20 cm**.

## Combat

- Wide and low robot with a strong bumper. Push the other robot into a pit. A robot that stays still for 10 s loses.

## Rescue (RoboCup Junior Rescue Line and OBR)

- Line follower + **gripper** + front distance sensor (obstacle and victims). Up to **25 × 25 × 25 cm**.

## Maze (RoboCup Junior Rescue Maze)

- Compact robot (smaller than a 30 cm tile) with **distance sensors at the front and sides**, a colour sensor pointing down for black tiles and one to the side for colour victims.
`),

  P('code-basics', 'code', 'code_blocks', { pt: 'Como o programa roda', en: 'How programs run', es: 'Cómo corre el programa' }, `
# Como o programa roda

![Programa rodando](./docs/program.gif)

- O programa começa quando você clica em **Rodar** e controla **um robô**.
- A física roda **120 vezes por segundo**. A cada passo o programa lê os sensores e manda os motores.
- Os motores **continuam** com a última velocidade até você mandar outra (ou \`parar()\`).
- \`esperar(500)\` espera 500 ms do **tempo da simulação** (não do relógio). Por isso a simulação pode rodar em 2× ou 4× sem mudar o resultado.
- Laços infinitos são normais: \`enquanto (verdadeiro)\`, \`while True:\` ou \`while (true)\`. A plataforma divide o tempo entre o seu programa e a física.

## Portas e números

Os sensores podem ser chamados pelo **número** (1 = primeiro sensor daquele tipo) ou pela **porta**:

\`\`\`javascript
distancia(1)      // primeiro sensor de distância
distancia("D2")   // o sensor com porta D2
motor("M3", 50)   // um motor específico
\`\`\`

## Encontrando erros

- O editor sublinha erros enquanto você digita e mostra a mensagem ao passar o mouse.
- Durante a execução, a **linha atual** fica destacada (nos blocos, o bloco atual).
- O **console** mostra o que você mandar escrever e os erros com o número da linha.
- O **painel de sensores** mostra os valores ao vivo.

## Os comandos

Todos os comandos têm nome em português, inglês e espanhol e funcionam nas quatro linguagens.

{{API_TABLE}}
`, `
# How programs run

![Program running](./docs/program.gif)

- The program starts when you click **Run** and controls **one robot**.
- Physics runs **120 times per second**. At each step the program reads the sensors and sets the motors.
- Motors **keep** their last speed until you set another (or \`stop()\`).
- \`wait(500)\` waits 500 ms of **simulation time**, so the simulation can run at 2× or 4× with the same result.
- Endless loops are normal: \`while True:\` or \`while (true)\`. The platform shares time between your program and the physics.

## Ports and numbers

Sensors can be named by **number** (1 = first sensor of that kind) or by **port**:

\`\`\`javascript
distance(1)      // first distance sensor
distance("D2")   // the sensor on port D2
motor("M3", 50)  // one motor
\`\`\`

## Finding mistakes

- The editor underlines errors while you type.
- While running, the **current line** is highlighted (in blocks, the current block).
- The **console** shows your messages and errors with line numbers.
- The **sensor panel** shows live values.

## Commands

Every command has a Portuguese, English and Spanish name and works in all four languages.

{{API_TABLE}}
`),

  P('code-blocks', 'code', 'extension', { pt: 'Blocos (Blockly 13)', en: 'Blocks (Blockly 13)', es: 'Bloques (Blockly 13)' }, `
# Blocos (Blockly 13)

![Blocos](./docs/blocks.png)

- Arraste blocos das categorias **Movimento**, **Sensores**, **Servos** e **Controle**. Lógica, Repetição, Matemática, Texto, Variáveis e Funções são os blocos padrão do Blockly.
- Comece com **repetir para sempre** e coloque dentro um **se / senão**.
- O bloco **sensor de cor vê** compara a cor com uma lista (preto, branco, verde...).
- **Ver código** mostra o JavaScript e o Python que seus blocos geram, e copia para o editor de texto. É um ótimo jeito de passar dos blocos para o código.
`, `
# Blocks (Blockly 13)

![Blocks](./docs/blocks.png)

- Drag blocks from **Movement**, **Sensors**, **Servos** and **Control**. Logic, Loops, Math, Text, Variables and Functions are the standard Blockly blocks.
- Start with **repeat forever** and put an **if / else** inside.
- **See code** shows the JavaScript and Python your blocks make and copies it to the text editor.
`),

  P('code-js', 'code', 'javascript', { pt: 'JavaScript', en: 'JavaScript', es: 'JavaScript' }, `
# JavaScript

JavaScript moderno completo: \`let\`, \`const\`, funções, arrays, objetos, \`Math\`, template strings. Não precisa de \`await\`: a plataforma espera os comandos sozinha.

\`\`\`javascript
// Seguidor de linha proporcional
const base = 45, ganho = 0.8;
while (true) {
  const erro = luz(1) - luz(2);      // claridade esquerda - direita
  motores(base + erro * ganho, base - erro * ganho);
}
\`\`\`

\`\`\`javascript
function procurar() {
  girarDireita(35);
  while (distancia(1) > 80) esperar(10);
  parar();
}
procurar();
frente(100);
\`\`\`

- \`escrever(x)\` (ou \`log\`, \`print\`) mostra no console.
- Funções passadas para \`map\` e \`forEach\` não devem usar \`esperar\`. Use um laço \`for\`.
- O programa não acessa a internet nem a página: ele roda isolado.
`, `
# JavaScript

Full modern JavaScript: \`let\`, \`const\`, functions, arrays, objects, \`Math\`, template strings. No \`await\` needed: the platform waits for commands by itself.

\`\`\`javascript
// Proportional line follower
const base = 45, gain = 0.8;
while (true) {
  const error = light(1) - light(2);
  motors(base + error * gain, base - error * gain);
}
\`\`\`

- \`log(x)\` (or \`print\`, \`escrever\`) writes to the console.
- Functions passed to \`map\` and \`forEach\` should not call \`wait\`. Use a \`for\` loop.
- Programs can not reach the internet or the page: they run isolated.
`),

  P('code-python', 'code', 'code', { pt: 'Python', en: 'Python', es: 'Python' }, `
# Python

O Python da plataforma é traduzido para JavaScript (por isso é rápido e funciona sem internet). Ele aceita o Python usado para programar robôs:

- variáveis, números, textos, **f-strings**, listas, dicionários, tuplas;
- \`if / elif / else\`, \`while\`, \`for ... in range(...)\`, \`break\`, \`continue\`;
- \`def\` com valores padrão e argumentos nomeados, \`return\`, \`global\`, \`lambda\`;
- **list comprehensions**, \`try / except\`;
- funções \`print, len, range, int, float, str, abs, min, max, sum, round, sorted, enumerate, zip...\`;
- módulos \`math\`, \`time\` (\`time.sleep\`) e \`random\`.

Não existem classes, \`yield\`, \`with\` nem outros módulos.

\`\`\`python
import math

def ler_linha():
    return cor(1) == "preto", cor(2) == "preto"

velocidade = 40
while True:
    esq, dir = ler_linha()
    if esq and not dir:
        motores(-5, velocidade)
    elif dir and not esq:
        motores(velocidade, -5)
    else:
        frente(velocidade)
\`\`\`

\`\`\`python
# girar até ver o adversário e mostrar a distância
while distancia(1) > 80:
    girarDireita(30)
print(f"achei a {distancia(1):.0f} cm, giroscópio {giroscopio():.0f} graus")
frente(100)
\`\`\`
`, `
# Python

The platform's Python is translated to JavaScript (so it is fast and works offline). It supports the Python used to program robots:

- variables, numbers, text, **f-strings**, lists, dicts, tuples;
- \`if / elif / else\`, \`while\`, \`for ... in range(...)\`, \`break\`, \`continue\`;
- \`def\` with default and keyword arguments, \`return\`, \`global\`, \`lambda\`;
- **list comprehensions**, \`try / except\`;
- \`print, len, range, int, float, str, abs, min, max, sum, round, sorted, enumerate, zip...\`;
- the \`math\`, \`time\` (\`time.sleep\`) and \`random\` modules.

Classes, \`yield\`, \`with\` and other modules are not available.

\`\`\`python
while distance(1) > 80:
    turnRight(30)
print(f"found it at {distance(1):.0f} cm")
forward(100)
\`\`\`
`),

  P('code-portugol', 'code', 'translate', { pt: 'Portugol', en: 'Portugol', es: 'Portugol' }, `
# Portugol

No estilo do **Portugol Studio**. O programa fica dentro de \`programa { }\` e começa pela \`funcao inicio()\`.

\`\`\`
programa {
  inclua biblioteca Matematica --> mat

  funcao inteiro velocidade_curva(inteiro base) {
    retorne base / 2
  }

  funcao inicio() {
    inteiro base = 50
    cadeia esq, dir
    enquanto (verdadeiro) {
      esq = cor(1)
      dir = cor(2)
      se (esq == "preto" e dir != "preto") {
        motores(0, base)
      } senao se (dir == "preto" e esq != "preto") {
        motores(base, 0)
      } senao {
        frente(base)
      }
    }
  }
}
\`\`\`

## O que existe

| Portugol | Significado |
|---|---|
| \`inteiro, real, cadeia, caracter, logico\` | tipos de variáveis |
| \`se / senao\`, \`escolha / caso / caso contrario\` | decisões |
| \`enquanto\`, \`faca ... enquanto\`, \`para\` | repetições |
| \`e, ou, nao\`, \`verdadeiro, falso\` | lógica |
| \`funcao\`, \`retorne\`, \`pare\` | funções e saída de laços |
| \`inteiro v[5]\`, \`real m[2][3]\` | vetores e matrizes |
| \`escreva(...)\`, \`limpa()\` | console |
| \`inclua biblioteca Matematica, Util, Texto, Tipos\` | bibliotecas |

Os comandos do robô (\`frente\`, \`distancia\`, \`cor\`, \`servo\`...) são chamados direto, sem biblioteca. \`leia\` não existe, porque o robô não tem teclado.

> A divisão \`/\` dá resultado com vírgula. Para divisão inteira use \`Tipos.real_para_inteiro(a / b)\`.
`, `
# Portugol

Portugol Studio style, in Portuguese. The program lives inside \`programa { }\` and starts at \`funcao inicio()\`. Types: \`inteiro, real, cadeia, caracter, logico\`. Control: \`se / senao\`, \`enquanto\`, \`faca ... enquanto\`, \`para\`, \`escolha / caso\`. Logic: \`e, ou, nao\`. Libraries: \`Matematica, Util, Texto, Tipos\`. Robot commands are called directly.

\`\`\`
programa {
  funcao inicio() {
    enquanto (verdadeiro) {
      se (distancia(1) < 20) {
        girarGraus(90)
      } senao {
        frente(50)
      }
    }
  }
}
\`\`\`
`),

  P('competitions', 'compete', 'emoji_events', { pt: 'Competições e regras', en: 'Competitions and rules', es: 'Competiciones y reglas' }, `
# Competições e regras

![Sumô](./docs/sumo.gif)

Os campos são de **treino**, inspirados nas regras públicas de cada evento. O professor pode mudar tempo, número de rounds e limites do robô ao criar um torneio.

| Competição | Robôs | Como se ganha | Limites iniciais |
|---|---|---|---|
| Mini Sumô | 2 | Tirar o adversário do ringue de 77 cm. Melhor de 3 | 10 × 10 cm, 500 g |
| Sumô 3 kg | 2 | Tirar o adversário do ringue de 154 cm. Melhor de 3 | 20 × 20 cm, 3 kg |
| Combate | 2 | Derrubar o adversário num buraco ou deixá-lo parado 10 s | 30 × 30 × 25 cm, 1,36 kg |
| RoboCup Jr Rescue Line | 1 | Regras 2026: ladrilhos, elementos, sala e chegada. 6 arenas | 25 × 25 × 25 cm |
| RoboCup Jr Rescue Maze | 1 | Pontos por ladrilhos visitados, vítimas sinalizadas e saída. 5 arenas | 25 × 25 × 25 cm |
| OBR resgate | 1 | Regras 2026: percurso, desafios, vítimas e chegada. 6 arenas | 25 × 25 × 25 cm |
| Corrida de seguidor | 1 | Completar uma volta no menor tempo. 4 pistas | livre |
| Fuga do labirinto | 1 | Chegar ao quadrado vermelho. 4 labirintos | livre |
| Sala de resgate | 1 | Levar as bolinhas para a área verde. 4 salas | livre |

Cada competição tem várias arenas: escolha o número ao lado da competição em **Programar e testar**. O Combate tem 3 arenas. O Sumô tem um ringue só, porque a regra fixa o tamanho dele.

## Resgate de linha (RoboCup Jr e OBR), regras 2026

![Resgate](./docs/rescue.gif)

- Ladrilhos de 30 cm com linha preta de 2 cm. **Marcadores verdes** antes das interseções mostram para que lado virar; **dois verdes** são beco sem saída (meia-volta); sem verde, siga reto.
- Cada arena tem **gap**, **obstáculo de 15 cm**, interseções, **checkpoints** (discos laranja), sala de resgate de 120 × 90 cm com entrada **prateada** e saída **preta**, e o ladrilho de **chegada** com faixa **vermelha**.

| Pontuação 2026 | RoboCup Junior | OBR |
|---|---|---|
| Ladrilho desde o último checkpoint | 5 / 3 / 1 / 0 pela tentativa | 5 / 3 / 1 / 0 pela tentativa |
| Gap, lombada, detritos, interseção, beco, ladrilho de rampa | 10 | 10 |
| Obstáculo, gangorra | 20 | 20 |
| Vítima viva no canto verde | ×1,4 (menos 0,05 por falha na sala, mínimo 1,25) | ×1,3 |
| Vítima morta no canto vermelho | ×1,4, só depois das duas vivas | ×1,3 |
| Vítima no canto errado | não conta | ×1,1 |
| Chegada (parado 5 s no ladrilho vermelho) | 60 − 5 por falha de progresso | 60 − 5 por falha de progresso |
| Tempo | 8 min | 5 min; 10 s parado é falha de progresso |

**Pontuação = (percurso + chegada) × multiplicadores.** Um elemento conta quando o robô chega ao ladrilho seguinte.

**Nota final da RoboCup (torneio):** cada rodada é dividida pela melhor nota daquela rodada entre todas as equipes, a pior rodada sai e a média vale 60%. As rubricas (TDP 60%, vídeo 20%, pôster 20%) valem 20% e o desafio técnico 20%, cada um comparado com a melhor equipe. O professor digita as notas dos juízes em **Juízes: rubricas e desafio técnico**, na página do torneio. Sem notas dos juízes, a classificação usa só a pista. Na OBR, a nota é a soma das rodadas sem a pior.

**Falha de progresso**: o botão **Falha de progresso** (em Programar e testar e no torneio) devolve o robô ao último checkpoint e começa uma nova tentativa. Ela também acontece sozinha quando o robô cai ou sai do campo e, na OBR, quando fica 10 s parado.

## Rescue Maze

![Labirinto](./docs/maze.gif)

- Ladrilhos de 30 cm, paredes de 15 cm.
- Evite os **ladrilhos pretos** (perde pontos). O **azul** é só um ladrilho especial e os **prateados** são pontos de controle.
- Vítimas são **quadrados coloridos nas paredes** (vermelho, amarelo, verde). Pare ao lado e chame \`sinalizarVitima()\`. Sinalizar onde não há vítima tira pontos.
- Volte ao ladrilho inicial depois de explorar para ganhar o bônus de saída.
`, `
# Competitions and rules

![Sumo](./docs/sumo.gif)

Fields are **practice** fields inspired by the public rules of each event. Teachers can change time, rounds and robot limits when they create a tournament.

| Competition | Robots | How to win | Default limits |
|---|---|---|---|
| Mini Sumo | 2 | Push the opponent out of the 77 cm ring. Best of 3 | 10 × 10 cm, 500 g |
| Sumo 3 kg | 2 | Push the opponent out of the 154 cm ring. Best of 3 | 20 × 20 cm, 3 kg |
| Robot combat | 2 | Knock the opponent into a pit or leave it still for 10 s | 30 × 30 × 25 cm, 1.36 kg |
| RoboCup Jr Rescue Line | 1 | 2026 rules: tiles, elements, room and exit. 6 arenas | 25 × 25 × 25 cm |
| RoboCup Jr Rescue Maze | 1 | Points for visited tiles, reported victims and exit | 25 × 25 × 25 cm |
| OBR rescue | 1 | 2026 rules: course, elements, victims and exit. 6 arenas | 25 × 25 × 25 cm |

## Line rescue (RoboCup Jr and OBR)

![Rescue](./docs/rescue.gif)

- Every competition has several arenas: pick the number next to the competition in **Program & test**. Sumo has one ring because its rules fix the size.
- 2026 scoring: 5/3/1/0 points per tile by attempt since the last checkpoint; 10 per gap, speed bump, debris, intersection, dead end and ramp tile; 20 per obstacle and seesaw; victims multiply the score (RoboCup ×1.4, OBR ×1.3, OBR wrong corner ×1.1); exit bonus 60 − 5 per lack of progress after stopping 5 s on the red goal tile.
- **Lack of progress** puts the robot back on the last checkpoint (button in Program & test and in tournaments; automatic when it falls, and after 10 s stopped in OBR).
- **RoboCup final ranking (tournaments):** each round is divided by the best score of that round, the worst round is left out and the mean is 60%; rubrics (TDP 60%, video 20%, poster 20%) are 20% and the technical challenge 20%, each compared with the best team. Teachers type the judges' scores under **Judges: rubrics and technical challenge**. OBR adds the rounds without the worst one.

## Rescue Maze

![Maze](./docs/maze.gif)

- Avoid **black tiles**. Victims are **coloured squares on the walls**: stop next to one and call \`reportVictim()\`.
`),

  P('teams', 'school', 'groups', { pt: 'Equipes: trabalhar juntos', en: 'Teams: working together', es: 'Equipos' }, `
# Equipes: trabalhar juntos

1. Clique em **Entrar** > **Criar conta**, escolha um nome de usuário e **Aluno(a)**. O app mostra um código secreto: guarde uma cópia com **Enviar para meu e-mail**, **Salvar no navegador** ou **Baixar**, porque é com o nome e esse código que você entra em qualquer aparelho.
2. Em **Equipe**, clique em **Criar equipe**. Você recebe um **código da equipe** com 12 letras e números (ex.: ABCD-EFGH-JKMN).
3. Os colegas entram em **Equipe** e digitam o código em **Entrar numa equipe**.
4. Clique em **Trabalhar no robô**. Todos que estiverem online editam **o mesmo robô e os mesmos programas ao mesmo tempo**.

- No código, cada colega aparece com um **cursor colorido** e o nome.
- As peças do robô mudam na tela de todos na hora.
- As bolinhas no topo mostram quem está online.
- Tudo fica salvo, criptografado, em retransmissores Nostr públicos e continua lá na próxima aula. Só quem tem o código da equipe consegue ler.
- Guarde o código da equipe: quem tiver o código consegue editar o robô.

> Dica: combinem quem cuida de qual parte (um no robô, outro no código) para evitar mexer na mesma peça ao mesmo tempo.
`, `
# Teams: working together

1. Click **Sign in** > **Create account**, pick a user name and **Student**. The app shows a secret code: keep a copy with **Send to my e-mail**, **Save in the browser** or **Download**, because the name and that code are how you sign in on any device.
2. In **Team**, click **Create team**. You get a **team code** with 12 letters and digits (e.g. ABCD-EFGH-JKMN). Anyone with the code can edit the robot, so share it only with your team.
3. Teammates open **Team** and type the code in **Join a team**.
4. Click **Work on the robot**. Everyone online edits **the same robot and programs at the same time**, with coloured cursors and names in the code.
`),

  P('tournaments', 'school', 'emoji_events', { pt: 'Torneios (professor e alunos)', en: 'Tournaments (teachers and students)', es: 'Torneos' }, `
# Torneios

## Para o professor

1. Crie uma conta escolhendo **Professor(a)** (ou troque o papel no menu da conta).
2. Em **Torneios**, clique em **Novo torneio**: escolha a competição, o tempo, as rodadas e os limites do robô.
   - **Arena**: uma das arenas da competição, **uma arena diferente a cada rodada** (como na OBR: 3 rodadas em 3 arenas) ou uma arena que você montou no editor.
   - **Pior rodada descartada**: soma as rodadas sem a pior, como na OBR e na RoboCup.
   - **Torneio privado**: não aparece na lista pública. Use **Copiar link do torneio** e envie o link para os seus alunos.
3. Os pedidos de inscrição aparecem no **Painel do professor**. Para cada equipe você vê tamanho e massa do robô e se está dentro dos limites. Clique em **Testar** para ver o robô rodando antes de aprovar.
4. **Aprovar** ou **Recusar**. Só equipes aprovadas jogam.
5. Mude a situação para **Inscrições encerradas** e clique em **Montar as chaves** (competições de 2 robôs) ou **Montar a ordem das rodadas** (1 robô).
6. Clique em **Jogar** em cada partida. Use **Transmitir ao vivo**: os alunos veem o botão **Assistir ao vivo** na página do torneio. Depois clique em **Salvar resultado**. Os vencedores avançam sozinhos nas chaves.

## Para os alunos

1. Abra o robô da equipe.
2. Em **Torneios**, abra um torneio com **Inscrições abertas** e clique em **Inscrever equipe**.
3. A inscrição fica **Aguardando aprovação** até o professor decidir.
4. Enquanto as inscrições estiverem abertas, **Enviar nova versão do robô** atualiza o robô e o programa enviados.
5. No dia, acompanhe pela página do torneio e clique em **Assistir ao vivo**.

> O robô e o programa enviados ficam guardados no torneio. Mudanças depois disso não valem para as partidas.
`, `
# Tournaments

## For teachers

1. Create an account choosing **Teacher** (or switch role in the account menu).
2. In **Tournaments**, click **New tournament**: pick the competition, time, rounds and robot limits. Choose the **arena** (one of the competition's, a **different arena each round**, or one of yours), whether the **worst round is dropped**, and whether it is **private** (hidden from the public list; share it with **Copy tournament link**).
3. Requests appear in the **Teacher panel** with robot size, mass and limit check. **Test** runs the robot before you decide.
4. **Approve** or **Reject**. Only approved teams play.
5. Close registration and click **Make the bracket** (2-robot competitions) or **Make the run order** (1 robot).
6. Click **Play** on each match. **Broadcast live** lets students watch from the tournament page. Then **Save result**; winners advance automatically.

## For students

1. Open your team robot. 2. Open a tournament with **Registration open** and click **Register team**. 3. Wait for approval. 4. While registration is open, **Send new robot version** updates what you sent. 5. Watch live on match day.
`),

  P('arena-editor', 'school', 'stadium', { pt: 'Editor de arenas', en: 'Arena editor', es: 'Editor de arenas' }, `
# Editor de arenas

Em **Arenas** (no menu de cima) professores e alunos montam arenas próprias, sem precisar de conta: pistas de seguidor de linha, ringues de sumô, arenas de combate, salas de resgate, labirintos e ladrilhos da OBR e da RoboCup Jr.

![Editor de arenas](./docs/arena-editor.gif)

## Biblioteca de peças

À esquerda fica a biblioteca, com mais de 80 peças separadas por competição:

| Categoria | Exemplos |
|---|---|
| Piso e fitas | área colorida, círculo, anel, fita, seta, quadriculado, faixas de cores |
| Paredes e estruturas | parede reta, em L, em U, redonda, rampa, ponte, lombada, degraus, portal, túnel, pilar |
| Objetos | caixa móvel, caixote, lata, cone, bola, fileiras de cubos e latas |
| Sumô | dohyo, mini sumô de 77 cm, linhas de largada |
| Combate | buraco, faixa de perigo, cunha, bloco pesado, para-choque, chapa de aço |
| Seguidor de linha | reta, curva, curva em S, zigue-zague, circuito oval, tracejada, cruzamento, T, falha, linha branca |
| Ladrilhos OBR / RoboCup Jr | largada, reto, curva, zigue-zague, cruzamento e T com verdes, falha, obstáculo, lombada, rampa, entrada prateada, beco |
| Resgate | área de resgate, cantos verde e vermelho, sala de evacuação, vítimas vivas e mortas, fita prateada |
| Labirinto | paredes, células, ladrilhos preto, azul e prateado, placa de vítima, rampa |
| Largada e pontuação | largada dos robôs 1 e 2, pontos de controle, chegada |

Use a busca para achar uma peça pelo nome.

## Como montar

1. Toque em **Arenas > Nova arena a partir de um modelo**, ou comece do piso vazio.
2. Escolha uma peça e clique no chão para colocar.
3. Arraste as setas para mover. **R** gira 90°, **E** liga o giro livre, **Ctrl+D** duplica, **Delete** apaga, **Ctrl+Z / Ctrl+Y** desfazem e refazem.
4. À direita, com a peça selecionada, mude tamanho, cor e outras opções. Sem peça selecionada, ficam as configurações da arena: **regras**, tamanho, cor do chão, parede em volta, tempo e número de robôs.
5. O editor avisa o que falta para as regras escolhidas, por exemplo um ringue para o sumô ou pontos de controle para a corrida.

## Arenas maiores e paredes

- O tamanho vai até **30 × 30 m**.
- **Separar paredes** transforma a borda em 4 paredes que dá para mover, encurtar ou apagar. Use **Bloco de parede** para criar outras.
- **Arenas > Copiar uma arena das competições** abre qualquer arena oficial como cópia: cada parede, faixa e objeto vira uma peça.

## Percurso da OBR e da RoboCup (regras 2026)

Escolha as regras **Resgate na linha / OBR** e, logo abaixo, **OBR 2026** ou **RoboCup Junior 2026**.

- Cada **ladrilho** da biblioteca conta como ladrilho do percurso. Os de interseção, beco, gap, lombada, detritos, rampa, obstáculo e gangorra já levam o elemento que pontua.
- Em **Pontuação do percurso** ficam os marcadores: **Ladrilho do percurso** (marca um ladrilho e até dois elementos), **Checkpoint**, **Área de chegada** e **Área da sala de resgate**. Os marcadores não aparecem para os sensores.
- Os pontos de cada elemento, os pontos por tentativa, o bônus de chegada e os multiplicadores podem ser mudados no painel. Os torneios usam esses pontos.

## Salvar, testar e usar no torneio

- **Salvar** guarda a arena neste aparelho. **Exportar** baixa um arquivo .json que pode ser aberto em outro computador.
- **Testar arena** abre **Programar e testar** com a arena. Ela também aparece na lista de competições, em **Minhas arenas**.
- No **torneio**, escolha a arena em **Arena** ao criar ou editar. Ela vai junto com o torneio, então todas as equipes jogam nela.
- Alunos usam o editor para treinar: montam a pista que quiserem e testam o robô nela.
- **Publicar** compartilha a arena com outros professores e alunos (é preciso estar na conta). Em **Arenas > Arenas compartilhadas**, qualquer um pode fazer uma cópia.
`, `
# Arena editor

In **Arenas** (top menu) teachers and students build their own arenas, no account needed: line follower tracks, sumo rings, combat arenas, rescue rooms, mazes and OBR / RoboCup Jr tiles.

![Arena editor](./docs/arena-editor.gif)

## Piece library

The library on the left has more than 80 pieces grouped by competition: floor and tape, walls and structures (ramps, bridges, see-saws), objects, sumo, combat (pits, danger strips, wedges, heavy blocks), line following (loops, checkpoints), OBR / RoboCup Jr tiles (start, straight, curve, green crossings, gap, obstacle, speed bump, ramp, silver entrance), rescue (zone, green and red corners, live and dead victims), maze (walls, cells, black, blue and silver tiles, wall victims, ramp) and start and scoring markers. Search finds a piece by name.

## Building

1. **Arenas > New arena from a template**, or start from the empty floor.
2. Pick a piece and click on the floor to place it.
3. Drag the arrows to move. **R** turns 90°, **E** switches to free rotation, **Ctrl+D** duplicates, **Delete** removes, **Ctrl+Z / Ctrl+Y** undo and redo.
4. On the right, change the selected piece's size, color and options. With nothing selected you see the arena settings: **rules**, size, floor color, border wall, time limit and robots.
5. The editor tells you what the chosen rules still need, such as a ring for sumo or checkpoints for a race.

## Bigger arenas and walls

Size goes up to **30 × 30 m**. **Separate walls** turns the border into 4 wall pieces you can move or delete; **Wall block** adds new ones. **Arenas > Copy a competition arena** opens any official arena as a copy where each wall, stripe and object is a piece.

## OBR and RoboCup course (2026 rules)

Pick the **Rescue Line / OBR** rules and then **OBR 2026** or **RoboCup Junior 2026**. Every library tile is a course tile, and the tiles with intersections, dead ends, gaps, bumps, debris, ramps, obstacles and seesaws carry their scoring element. The **Course scoring** markers (course tile, checkpoint, goal area, evacuation zone) are invisible to sensors. Points can be changed in the panel and tournaments use them.

## Save, test and use in tournaments

- **Save** keeps the arena on this device. **Export** downloads a .json file you can open on another computer.
- **Test arena** opens **Program & test** on it. It also shows in the competition list under **My arenas**.
- In a **tournament**, pick it under **Arena** when you create or edit it. The arena travels with the tournament, so every team plays on it.
- Students use the editor to practice: they build any track they want and test their robot on it.
- **Publish** shares the arena with other teachers and students (you need to be signed in). Anyone can copy it from **Arenas > Shared arenas**.
`),

  P('broadcast', 'school', 'live_tv', { pt: 'Transmissão ao vivo (OBS e Kastel)', en: 'Live broadcast (OBS and Kastel)', es: 'Transmisión en vivo (OBS y Kastel)' }, `
# Transmissão ao vivo com chave e várias câmeras

Na página do torneio, o professor tem a seção **Transmissão ao vivo**. Ela funciona como a chave de transmissão do YouTube: a **chave** é a mesma durante todo o torneio, então os links das câmeras continuam valendo de uma partida para a outra.

1. Clique em **Iniciar transmissão**. Deixe essa página aberta: é o seu computador que roda as partidas.
2. Copie os links das **câmeras**. Cada link mostra um ângulo da arena, sem botões nem menus:
   - **Programa**: troca de ângulo sozinho, como um diretor de TV.
   - **Geral**, **Vista de cima**, **Lateral** e **Órbita**.
   - **Câmera do robô 1** e **do robô 2**: seguem cada robô por trás.
   - **Placar**: fundo transparente, para pôr por cima de outra cena.
3. Abra cada partida com **Jogar**. As câmeras mostram a partida na hora; entre uma partida e outra mostram "próxima partida em instantes".
4. Os alunos assistem pelo botão **Assistir ao vivo** da página do torneio.

## No OBS Studio

1. **Fontes > + > Navegador**.
2. Cole o link da câmera em **URL**, largura **1920**, altura **1080**.
3. Crie uma cena para cada ângulo e troque durante a partida. Coloque o **Placar** por cima das outras fontes.
4. Transmita do OBS para o YouTube, Twitch etc. como sempre.

## No Kastel

1. Abra cada link de câmera numa aba do navegador (Chrome ou Edge).
2. No Kastel, adicione um **compartilhamento de tela** e escolha a aba daquele ângulo. Repita para cada ângulo.
3. Monte as cenas e transmita para o YouTube pelo Kastel.

> Não passe a chave nem os links das câmeras aos alunos. Se vazar, clique em **Nova chave**: os links antigos param de funcionar.
`, `
# Live broadcast with a stream key and several cameras

On the tournament page the teacher has a **Live broadcast** section. It works like a YouTube stream key: the **key** stays the same for the whole tournament, so camera links keep working from one match to the next.

1. Click **Start broadcast** and keep the page open: your computer runs the matches.
2. Copy the **camera** links. Each one shows one angle of the arena with no buttons or menus: **Program** (switches angles by itself), **Wide**, **Top view**, **Side**, **Orbit**, **Robot 1/2 camera** and the transparent **Scoreboard overlay**.
3. Play each match with **Play**. Between matches the cameras show "next match soon".
4. Students watch with **Watch live** on the tournament page.

**OBS Studio:** Sources > + > Browser, paste the link, width 1920, height 1080. One scene per angle; put the scoreboard on top.

**Kastel:** open each camera link in its own tab, then in Kastel add a screen share and pick that tab. Repeat for each angle.

> Do not share the key or camera links with students. If it leaks, click **New key**: old links stop working.
`),

  P('remote-control', 'code', 'stadia_controller', { pt: 'Celular como controle e sensor', en: 'Phone as remote and sensor', es: 'Celular como control y sensor' }, `
# Celular como controle remoto e sensor

Em **Programar e testar**, clique no botão do controle (ícone de joystick) na barra da arena. Aparece um **código de 6 números** e um link.

- **No navegador do celular**: abra o link (ou entre em RoboForge > \`#/remote\` e digite o código). Use o joystick, os botões **A B C D**, a barra de velocidade e, se quiser, **Usar inclinação**.
- **Num app feito no CapForge Studio**: abra **Arquivo > Exemplos > RoboForge Remote**, instale no celular e digite o código. O app lê o acelerômetro e a orientação do celular e manda para o robô. Tudo o que o app escrever no **WebViewer** (em JSON) chega ao programa: \`{"x": 20, "y": 80, "A": true, "luz": 35}\` vira \`remotoX()\`, \`remotoY()\`, \`botaoRemoto("A")\` e \`valorRemoto("luz")\`.

## Exemplo pronto: robô com garra e sensor

No painel do controle, clique em **Carregar o exemplo pronto**, ou escolha **Controle pelo celular (app CapForge)** na lista de exemplos (blocos, JavaScript, Python e Portugol). Ele carrega o robô com garra e sensor de distância:

- joystick ou inclinação do celular dirige; a barra de velocidade limita a velocidade;
- **A** abre a garra, **B** fecha, **C** levanta o braço, **D** abaixa;
- o **sensor de distância** freia: com algo a menos de 8 cm à frente, o robô só gira;
- chacoalhe o celular para buzinar.

![Robô controlado pelo celular](./docs/remote.gif)

## No programa, em todas as linguagens

O exemplo pronto vem nas quatro linguagens: ao carregar, as abas **Blocos**, **JavaScript**, **Python** e **Portugol** ficam com o mesmo programa. Nos blocos, os comandos ficam na categoria **Controle remoto**.

JavaScript:

\`\`\`javascript
while (true) {
  if (remotoConectado()) {
    const v = remotoY(), g = remotoX();
    motores(v + g / 2, v - g / 2);
    if (botaoRemoto("A")) servo("S1", 90); else servo("S1", 0);
  } else {
    parar();
  }
  esperar(20);
}
\`\`\`

Python:

\`\`\`python
while True:
    if remotoConectado():
        v = remotoY()
        g = remotoX()
        motores(v + g / 2, v - g / 2)
        if botaoRemoto("A"):
            servo("S1", 90)
        else:
            servo("S1", 0)
    else:
        parar()
    esperar(20)
\`\`\`

Portugol:

\`\`\`portugol
programa {
  funcao inicio() {
    enquanto (verdadeiro) {
      se (remotoConectado()) {
        real v = remotoY()
        real g = remotoX()
        motores(v + g / 2, v - g / 2)
        se (botaoRemoto("A")) { servo("S1", 90) } senao { servo("S1", 0) }
      } senao {
        parar()
      }
      esperar(20)
    }
  }
}
\`\`\`

| Comando | O que devolve |
|---|---|
| \`remotoConectado()\` | verdadeiro com o celular conectado |
| \`remotoX()\` / \`remotoY()\` | joystick ou inclinação, de -100 a 100 |
| \`botaoRemoto("A")\` | verdadeiro enquanto o botão está apertado |
| \`valorRemoto("velocidade")\` | velocidade, inclinacaoX, inclinacaoY, chacoalhar ou um nome seu |

> O celular controla o primeiro robô só em **Programar e testar**. Nas partidas de torneio ele é ignorado, para a disputa ser justa.
`, `
# Phone as remote control and sensor

In **Program & test**, click the controller button on the arena bar. A **6-digit code** and a link appear.

- **Phone browser**: open the link and use the joystick, buttons **A B C D**, the speed bar and optionally **Use tilt**.
- **Ready example**: in the controller panel click **Load the ready example**, or pick **Phone remote (CapForge app)** in the examples list. It loads the gripper robot with a distance sensor: joystick or tilt drives, **A** opens the claw, **B** closes it, **C** lifts the arm, **D** lowers it, and the distance sensor brakes 8 cm before obstacles.
- **App made with CapForge Studio**: open **File > Examples > RoboForge Remote**, install it and type the code. The app reads the phone's accelerometer and orientation. Anything the app writes to the **WebViewer** as JSON reaches your program: \`{"x": 20, "y": 80, "A": true, "light": 35}\` becomes \`remoteX()\`, \`remoteY()\`, \`remoteButton("A")\` and \`remoteValue("light")\`.

The ready example comes in all four languages: loading it fills the **Blocks**, **JavaScript**, **Python** and **Portugol** tabs with the same program. In blocks, the commands are in the **Remote** category.

JavaScript:

\`\`\`javascript
while (true) {
  if (remoteConnected()) {
    motors(remoteY() + remoteX() / 2, remoteY() - remoteX() / 2);
  } else stop();
  wait(20);
}
\`\`\`

Python:

\`\`\`python
while True:
    if remoteConnected():
        motors(remoteY() + remoteX() / 2, remoteY() - remoteX() / 2)
    else:
        stop()
    wait(20)
\`\`\`

Portugol:

\`\`\`portugol
programa {
  funcao inicio() {
    enquanto (verdadeiro) {
      se (remotoConectado()) {
        motores(remotoY() + remotoX() / 2, remotoY() - remotoX() / 2)
      } senao {
        parar()
      }
      esperar(20)
    }
  }
}
\`\`\`

> The phone drives the first robot in **Program & test** only. Tournament matches ignore it.
`),

  P('faq', 'school', 'help', { pt: 'Perguntas frequentes', en: 'FAQ', es: 'Preguntas frecuentes' }, `
# Perguntas frequentes

**Preciso de internet?** Para montar, programar e testar, só na primeira vez que abrir o site. Os apps para **Windows, Mac, Linux, Android e iOS** (na página inicial, em **Baixar o app**, ou em [Releases](https://github.com/iagolirapasssos/roboforge-arena/releases/latest)) funcionam sem internet. Contas, equipes e torneios usam internet.

**O robô não anda.** Confira se as rodas tocam o chão, se há rodas dos dois lados (+X e −X) e se o programa manda velocidade diferente de zero.

**O robô anda para trás.** Deixe o sentido de giro das rodas em **Automático**.

**O sensor de cor só vê "nenhuma".** Ele está alto demais ou apontado para cima. Deixe a 1–3 cm do chão, apontado para baixo (rotação X = 90).

**O programa parou de responder.** Um laço muito grande sem comandos do robô pode travar. Coloque um \`esperar(10)\` dentro dele.

**A transmissão ao vivo não abre.** Ela usa conexão direta entre computadores (WebRTC). Algumas redes de escola bloqueiam: tente pelo celular com dados móveis.

**Como posso apoiar o projeto?** O RoboForge Arena é grátis. Se quiser ajudar, faça uma doação de qualquer valor em [https://buy.stripe.com/14A8wO2Efb9teHd2JK04802](https://buy.stripe.com/14A8wO2Efb9teHd2JK04802), ou pelo coração no alto da tela e no fim da página inicial.
`, `
# FAQ

**Do I need internet?** Only the first time you open the site. The **Windows, Mac, Linux, Android and iOS** apps (home page, **Download the app**, or [Releases](https://github.com/iagolirapasssos/roboforge-arena/releases/latest)) work offline. Accounts, teams and tournaments need internet.

**The robot does not move.** Check that the wheels touch the floor, that there are wheels on both sides (+X and −X) and that the program sets a speed.

**The robot drives backwards.** Set the wheels turning direction to **Automatic**.

**The colour sensor only sees "none".** It is too high or pointing up. Keep it 1–3 cm above the floor, pointing down (rotation X = 90).

**The live broadcast does not open.** It uses direct WebRTC connections; some school networks block them.

**How can I support the project?** RoboForge Arena is free. If you want to help, donate any amount at [https://buy.stripe.com/14A8wO2Efb9teHd2JK04802](https://buy.stripe.com/14A8wO2Efb9teHd2JK04802), or use the heart at the top of the screen and at the end of the home page.
`)
];
