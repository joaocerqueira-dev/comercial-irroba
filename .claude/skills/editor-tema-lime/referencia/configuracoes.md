# Tela "Configurações" do tema (Irroba `design/template/settings`)

A página tem cinco acordeões, cada um com o ícone (i) de ajuda, e o botão **Publicar** no topo. No Studio esse botão é o **Salvar**.

## 1. Paleta de cores (`color_palette`)
Cada card mostra 8 amostras, nesta ordem e com estes títulos:
1. Cor primária
2. Texto sobre a cor primária
3. Cor secundária
4. Texto sobre a cor secundária
5. Cor neutra
6. Texto sobre a cor neutra
7. Fundo padrão
8. Texto sobre o fundo padrão

Mapeamento para o `theme` do blueprint: primaryBackground, primaryForeground, secondaryBackground, secondaryForeground, neutralBackground, neutralForeground, bodyBackground, bodyForeground.

| id | Nome | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|---|
| default | Padrão | #E7D158 | #171716 | #171716 | #FFFFFF | #968D58 | #171716 | #FFFFFF | #171716 |
| orange | Orange | #F97316 | #FFFFFF | #1C1917 | #FFFFFF | #FDBA74 | #1C1917 | #FFFAF5 | #1C1917 |
| indigo | Indigo | #4F46E5 | #FFFFFF | #1E1B4B | #FFFFFF | #A5B4FC | #1E1B4B | #F6F6F6 | #1E1B4B |
| emerald | Emerald | #10B981 | #113137 | #113137 | #FFFFFF | #A7F3D0 | #113137 | #FFFFFF | #113137 |
| terracotta | Terracotta | #C47A5A | #2F1F1A | #2F1F1A | #FFFFFF | #EAD2C7 | #2F1F1A | #FFFFFF | #2F1F1A |
| sand | Sand | #C9A27E | #2B211A | #2B211A | #FFFFFF | #EADCCF | #2B211A | #FFFFFF | #2B211A |
| custom | Personalizada | (valores do usuário) | | | | | | | |

Comportamento:
- **Layout:** o card selecionado fica no topo, com borda verde e o selo "Selecionado". Os demais aparecem em grade de 3 colunas. Abaixo vem o botão **"Personalizar Cores"**.
- **Personalizar Cores:** abre um modal com 8 campos `custom_colors[primary-background]`, `[primary-foreground]`, `[secondary-background]`, `[secondary-foreground]`, `[neutral-background]`, `[neutral-foreground]`, `[body-background]` e `[body-foreground]`. Ao confirmar, a paleta vira `custom`.
- **Ajuda:** "Escolha uma paleta pronta para as cores gerais do tema. Em Personalizar Cores, ajuste as cores, confirme no modal e depois clique em Salvar nesta página. Componentes com cores próprias definidas no editor mantêm essas cores."
- **Botões:** escolher uma paleta **não** muda as cores dos botões (seção 4).

## 2. Fonte (`typography`)
Cada card mostra o texto "Tipografia" com a fonte de título, uma amostra "Lorem ipsum…" com a fonte de texto e o nome do par.

| id | Título + Texto |
|---|---|
| default | Poppins + Poppins |
| modern | Montserrat + Poppins |
| classic | Playfair Display + Lora |
| clean | Lato + Roboto |
| strong | Oswald + Cabin |
| friendly | Quicksand + Fira Sans |
| custom | Personalizada |

O botão **"Personalizar fontes"** abre um modal com dois grupos, **Títulos** e **Textos**:

| Campo | Títulos (`typography_data[title-*]`) | Textos (`typography_data[text-*]`) |
|---|---|---|
| Fonte | `title-font-family` (≈1970 Google Fonts) | `text-font-family` |
| Tamanho | `title-font-size`: 14/16/18/20/22/24/32px | `text-font-size`: 12/14/16/18px |
| Formato | `title-transform`: none/uppercase/lowercase/capitalize | `text-transform` |
| Alinhamento | `title-align`: left/center/right | `text-align` |
| Negrito | `title-font-weight` | `text-font-weight` |
| Itálico | `title-font-style` | `text-font-style` |
| Decoração | `title-decoration`: none/underline | `text-decoration` |

No Studio, a lista de fontes vem de `src/components/studio/fontOptions.ts`, que pode ser ampliado. Não é preciso trazer as 1970 fontes.

Ajuda: "Cada combinação define uma fonte para títulos e outra para textos. Em Personalizar Tipografia, ajuste os dois grupos separadamente e confira as amostras. Confirme no modal e clique em Salvar nesta página."

## 3. Arredondamento (`theme_fields[border-radius]`)
Opções: `none` "Sem arredondamento", `small` "Pequeno", `medium` "Médio" e `large` "Grande", cada uma com amostra visual.

Ajuda: "Define o arredondamento padrão dos elementos que seguem o estilo do tema. As amostras mostram cada opção. Componentes com arredondamento próprio definido no editor podem manter esse ajuste."

O blueprint já tem `theme.radius`. Na loja, o body recebe a classe `radius-none|small|medium|large`.

## 4. Botões
- Toggle **"Botão secundário com contorno (outline)"** (`btn-secondary-outline`): "Remove o preenchimento e usa a cor de fundo do botão no texto e na borda."
- Quatro cores:
  - Fundo do botão primário (`btn-primary-background`)
  - Texto do botão primário (`btn-primary-color`)
  - Fundo do botão secundário (`btn-secondary-background`)
  - Texto do botão secundário (`btn-secondary-color`)
- O blueprint já tem `theme.btnPrimaryBackground`, `btnPrimaryColor`, `btnSecondaryBackground`, `btnSecondaryColor` e `btnSecondaryOutline`.
- Ajuda: "Define as cores de fundo e texto dos botões primários e secundários do tema. Fundo e texto são independentes: escolha cores com contraste. Botões personalizados por componente podem manter suas próprias cores."

## 5. Cabeçalho (`theme_fields[header-layout]`)
- Aviso no topo: "Se sua loja tiver muitas categorias, recomendamos posicionar o menu abaixo do logotipo, isso ajuda a manter o layout mais organizado e visualmente equilibrado."
- Três cards largos, um embaixo do outro, cada um com um **wireframe**: pílula escura "Logotipo", pílulas claras "Categoria 1…5" e três círculos (busca, conta, sacola).
  - **Layout 1**: "Logotipo à esquerda e categorias ao centro". Uma linha: logo, categorias, ícones.
  - **Layout 2**: "Logotipo à esquerda e categorias abaixo". Logo à esquerda e ícones à direita; abaixo, uma linha divisória e as categorias centralizadas.
  - **Layout 3**: "Logotipo centralizado e categorias abaixo". Busca à esquerda, logo no centro, conta e sacola à direita; abaixo, as categorias.
- O card selecionado tem borda verde.
- Ajuda: "Escolha a disposição do logo, busca e menu pelas imagens. Esta estrutura vale para toda a loja. No editor visual, os estilos do cabeçalho da Página inicial são separados dos estilos usados em todas as demais páginas."
- O blueprint já tem `theme.headerLayout`.

## Barra superior (Irroba × Studio)
- Na Irroba: Voltar | chip LIME | Restaurar | Tema | Código | Configurações | Layout de Preços | (seletor de página, viewports e Ver loja só aparecem no modo Tema) | Ajuda | Publicar.
- **No Studio (Fase 1):** Voltar | **Tema** | **Configurações** | seletor de página e Desktop/Tablet/Mobile (só no modo Tema) | Salvar | Compartilhar | Ver prévia.
