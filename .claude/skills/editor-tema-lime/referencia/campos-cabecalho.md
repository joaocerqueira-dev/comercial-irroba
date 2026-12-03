# Painel "Cabeçalho" do editor LIME

O painel é flutuante e arrastável:
- **Título:** "Cabeçalho".
- **Selo:** "Estilos do cabeçalho: somente na Home". Quando a página selecionada é Produto, o selo indica as demais páginas.
- **Seções:** acordeões, cada campo com o link "desfazer" e o ícone (i) com o texto "Como configurar".
- **Rodapé:** "Clique em Publicar para salvar as alterações". No Studio o texto é "Clique em Salvar para salvar as alterações".

Clicar numa área do cabeçalho no preview (categorias, logo, botões, fundo) abre o mesmo painel, com o acordeão daquela área aberto.

Valores observados na loja analisada estão entre colchetes. Os defaults do LIME estão na coluna "default".

## 1. Layout
| Rótulo | Campo LIME | Tipo | Opções | Default |
|---|---|---|---|---|
| Posicionamento | `header-position` | select | `relative` "Padrão" / `sticky` "Fixo ao rolar" / `fixed` "Fixo na tela (sobrepõe conteúdo)" | Home: `fixed`; demais páginas: `sticky` [sticky] |
| Ocultar cabeçalho ao rolar | `header-hide-on-scroll` | radio Não/Sim | 0/1 | 0 |
| Expandir cabeçalho | `config_header_filled` | radio | 0/1 | 0 [1] |
| Aplicar transição de cores | `config_header_gradient_enabled` | radio | 0/1 | 0 |

Ajuda:
- **Posicionamento:** Padrão acompanha o fluxo da página; Fixo ao rolar gruda no topo; Fixo na tela fica sobre o conteúdo (banner).
- **Ocultar:** "Oculta o cabeçalho ao rolar para baixo e volta a mostrá-lo ao rolar para cima. Use com um cabeçalho fixo para liberar espaço durante a leitura."
- **Expandir:** "Remove o espaçamento externo e os cantos arredondados do cabeçalho, estendendo seu fundo até as bordas da página. Esta configuração é compartilhada entre a Página inicial e as demais páginas."

## 2. Aparência padrão do menu
| Rótulo | Campo | Tipo | Default |
|---|---|---|---|
| Cor de fundo | `headerContent-background` | cor | #ffffff |
| Cor de fundo secundária | `headerContent-before-background` | cor | (vazio) |
| Cor inicial do gradiente | `headerContent-gradient-start` | cor (só com gradiente ligado) | primária |
| Cor final do gradiente | `headerContent-gradient-end` | cor (só com gradiente ligado) | secundária |
| Transparência | `headerContent-background-opacity` | range 0–1 | 1 [0] |
| Desfoque | `header-background-blur` | range 0–100px | 20px no CSS [10] |

## 3. Aparência na interação
| Rótulo | Campo | Tipo | Default |
|---|---|---|---|
| Cor de fundo | `headerContent-background-hover` | cor | #ffffff |
| Opacidade | `headerContent-background-hover-opacity` | range 0–1 | 1 |

Ajuda: "Fundo do cabeçalho ao passar o mouse sobre ele ou após rolar a página. Também é usado com a busca, menu lateral ou menu suspenso do cabeçalho aberto."

## 4. Aparência padrão dos botões
Os botões são busca, conta, sacola e o menu no mobile.

| Rótulo | Campo | Tipo | Default |
|---|---|---|---|
| Cor de fundo | `headerContent-btn-background` | cor | #ffffff |
| (opacidade) | `headerContent-btn-background-opacity` | range 0–1 | 1 |
| Cor do texto | `headerContent-btn-foreground` | cor | #000000 |
| Cor da busca | `search-foreground` | cor | #000000 |

## 5. Aparência na interação no cabeçalho (botões)
| Rótulo | Campo | Tipo | Default |
|---|---|---|---|
| Cor de fundo | `headerContent-btn-background-hover` | cor | #ffffff |
| (opacidade) | `headerContent-btn-background-hover-opacity` | range 0–1 | 1 |
| Cor do texto | `headerContent-btn-foreground-hover` | cor | #000000 |
| Cor da busca | `search-foreground-hover` | cor | #000000 |

Ajuda:
- **Fundo:** "Fundo dos botões quando o mouse está sobre o cabeçalho ou a página já foi rolada. Não é necessário passar o mouse diretamente sobre cada botão."
- **Texto:** "Cor dos textos e ícones dos botões quando o mouse está sobre o cabeçalho ou a página já foi rolada. Combine com o fundo dos botões nesse mesmo estado."

## 6. Ícones no mobile
| Rótulo | Campo | Tipo | Default |
|---|---|---|---|
| Cor de fundo | `mobileHeaderIcon-background` | cor | #ffffff |
| (opacidade) | `mobileHeaderIcon-background-opacity` | range 0–1 | 1 |
| Cor dos ícones | `mobileHeaderIcon-foreground` | cor | #000000 |
| Cor de fundo ao tocar | `mobileHeaderIcon-background-hover` | cor | #ffffff |
| (opacidade) | `mobileHeaderIcon-background-hover-opacity` | range 0–1 | 1 |
| Cor dos ícones ao tocar | `mobileHeaderIcon-foreground-hover` | cor | [#026526] |

## 7. Links das categorias
| Rótulo | Campo | Tipo | Opções | Default |
|---|---|---|---|---|
| Cor do texto | `categoryLink-foreground` | cor | | #000000 |
| Cor do texto (interação) | `categoryLink-foreground-hover` | cor | | #000000 |
| Tamanho da Fonte | `categoryLink-font-size` | select | 12px/14px/16px/18px | 14px |
| Decoração | `categoryLink-text-decoration` | segmentado (—, U) | none/underline | none |
| Formato de texto | `categoryLink-text-transform` | segmentado (—, AG, ag, Ag) | none/uppercase/lowercase/capitalize | uppercase |
| Alinhamento | `categoryLink-align` | segmentado (esq., centro, dir.) | flex-start/center/flex-end | center |

Ajuda da interação: "Cor dos nomes das categorias ao passar o mouse sobre o cabeçalho ou após rolar a página."

## 8. Subcategorias
| Rótulo | Campo | Tipo | Default |
|---|---|---|---|
| Cor de fundo | `subcategory-background` | cor | #ffffff |
| (opacidade) | `subcategory-background-opacity` | range 0–1 | 1 |
| Desfoque | `subcategory-background-blur` | range 0–100px | 0 |
| Cor do texto | `subcategory-foreground` | cor | #000000 |
| Tamanho da Fonte | `subcategory-font-size` | select 12/14/16/18 | 12px |
| Decoração | `subcategory-text-decoration` | none/underline | none |
| Formato de texto | `subcategory-text-transform` | none/uppercase/lowercase/capitalize | none |
| Alinhamento | `subcategory-align` | flex-start/center/flex-end | flex-start |
| Negrito | `subcategory-font-weight` | checkbox (`bold`) | off |
| Itálico | `subcategory-font-style` | checkbox (`italic`) | off |

## 9. Logotipo
| Rótulo | Campo | Tipo | Default |
|---|---|---|---|
| Efeito na interação | `logo-filter` | radio | `none` / `grayscale(100%) invert(1)` |
| Logo da Página inicial | `config_logo_home` | imagem | |
| Logo da Página inicial na interação | `config_hover_logo_home` | imagem | |
| Logo das demais páginas | `config_logo_other_pages` | imagem | |
| Logo das demais páginas na interação | `config_hover_logo_other_pages` | imagem | |
| Largura / Altura | `config_image_logo_width` / `_height` | número (px), proporcional | [23 × 40] |
| Largura / Altura no mobile | `config_image_mobile_logo_width` / `_height` | número (px) | [32 × 56] |

Ajuda:
- **Filtro:** "Aplica tons de cinza e inverte as cores do logo ao passar o mouse sobre o cabeçalho ou após rolar a página. O efeito também aparece com a busca ou o menu do cabeçalho aberto."
- **Logo da Home:** "Imagem do logo usada na Página inicial no estado inicial do cabeçalho. Para alterar o logo das outras páginas, selecione Produto ou outra página no editor."
- **Logo da Home na interação:** "Logo da Página inicial ao passar o mouse sobre o cabeçalho ou após rolar a página, também usado com menus ou busca abertos. No celular, essa imagem também pode ser usada como logo principal."
- **Logo das demais páginas:** "Imagem do logo usada em todas as páginas fora da Home, incluindo Produto e Categoria. A Página inicial mantém seu próprio logo."
- **Logo das demais páginas na interação:** igual à da Home, para as demais páginas.

O LIME guarda o tamanho original da imagem (`config_image_logo_original_width/height`) para manter a proporção ao editar largura e altura.

## Escopo Home e demais páginas
- Os estilos das seções 2 a 8 e as imagens do logo são **por escopo**: a Página inicial de um lado, todas as outras páginas (Produto, Categoria...) do outro.
- O **layout** (`header-layout`, na tela Configurações) e o "Expandir" são **compartilhados**.
- O padrão de "Posicionamento" muda: `fixed` na Home, `sticky` nas demais.

# Painel "Tarja informativa" (overline)
Seções: Aparência; Tipografia; Configurações (este último é um link para o módulo e não entra no Studio).

| Rótulo | Campo | Tipo | Default |
|---|---|---|---|
| Cor de fundo | `overline-background` | cor | primária [#000000] |
| (opacidade) | `overline-background-opacity` | range 0–1 | 1 |
| Cor do texto | `overline-foreground` | cor | [#ffffff] |
| Arredondamento | `overline-radius` | px | `--default-radius` (80px); 0 com `filled` |
| Tamanho da fonte | `overline-font-size` | select | 14px (`--font-size-sm`) |
| Formato de texto | `overline-text-transform` | none/uppercase/lowercase/capitalize | none |
| Decoração | `overline-text-decoration` | none/underline | none |
| Negrito | `overline-font-weight` | checkbox | 400 |
| Itálico | `overline-font-style` | checkbox | normal |
