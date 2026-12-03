# Checklist de conferência visual (agente lime-verificador)

## Preparação
- Suba o Studio numa **worktree ou cópia**, em outra porta (por exemplo 3100). **Nunca** na pasta principal nem na porta 3000.
- Crie ou abra um preview com as cores da loja de referência: fundo do header #ffffff, textos #000000, tarja preta com texto branco, categorias TESTE, KIMONOS (subcategorias Essenciais, Assinatura, Raros), PANÔS, ACESSÓRIOS e "Expandir" ligado.
- Referência real: `https://tessjbaf.irroba.com.br/` (loja pública). **Não** use o admin para salvar ou publicar nada.
- Compare lado a lado, em duas abas, nas larguras **1440px** e **390px**.

## Itens (marque OK ou registre a divergência com print e medida)
1. **Estrutura:** a ordem visual de cada layout bate com o LIME.
   - layout-1: logo | categorias | busca, conta, sacola
   - layout-2: logo … ícones, e as categorias numa segunda linha
   - layout-3: busca | logo central | conta, sacola, e as categorias embaixo
2. **Medidas (desktop):**
   - menu com 72px de altura, padding 16/24, container de 1280;
   - botões de 40×40;
   - links de 14px, com 8px de gap e 40px de altura;
   - tarja com 40px, dentro do header e abaixo do menu;
   - header total com 112px.
3. **Raio:** o `headerContent` tem os cantos do tema; layout-2 com 40px, layout-3 com 24px; zero com "Expandir".
4. **Interação:** passar o mouse no header troca o fundo, os botões e os links para as cores de interação e troca o logo pelo de interação (se houver), com o filtro.
5. **Rolagem:** com `scrollY > 0` o header fica no estado de interação.
   - "Fixo na tela" sobrepõe o banner na Home; "Fixo ao rolar" gruda no topo; "Padrão" rola junto.
   - Com "Ocultar ao rolar", o header some ao descer e volta ao subir.
6. **Subcategorias (desktop):** passar o mouse em KIMONOS abre o dropdown de 360px com fundo, blur, cor, tamanho e alinhamento configurados.
7. **Mobile (390px):**
   - ordem menu | conta | logo | busca | sacola;
   - o botão de menu abre o drawer à esquerda (Menu, X, Entrar/Criar conta, lista);
   - KIMONOS abre como acordeão;
   - os ícones usam as cores de "Ícones no mobile";
   - o logo usa o tamanho mobile.
8. **Gradiente:** "Aplicar transição de cores" pinta o fundo com gradiente horizontal (início → fim).
9. **Escopo:** mudar um estilo com "Página Inicial" selecionada não altera a página de produto, e o inverso também vale. "Expandir" e o layout valem nos dois escopos.
10. **Configurações:**
    - cada paleta aplica as 8 cores sem mudar os botões;
    - cada tipografia troca as fontes;
    - o arredondamento muda os cantos;
    - os botões mudam as cores;
    - o layout do cabeçalho muda a estrutura.
    - Tudo se mantém depois de Salvar e recarregar.
11. **Painel:**
    - clicar no logo, nas categorias, numa subcategoria, nos botões, no fundo ou na tarja abre o painel e o acordeão corretos;
    - "desfazer" volta ao default;
    - o selo mostra o escopo certo.
12. **Regressão:** um blueprint antigo abre sem erro e com aparência equivalente. Busca, conta e sacola continuam funcionando.

## Relatório
Devolva uma tabela `item | status | divergência | arquivo provável | agente dono (B compilador / C studio-ui)`.
