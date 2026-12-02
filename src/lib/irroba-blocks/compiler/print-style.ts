/** Para capturas (?print=1 e aberturas): animações vão direto ao quadro final e transições somem. */
export const PRINT_STYLE =
  "<style>*,*::before,*::after{animation-delay:-1ms!important;animation-duration:1ms!important;animation-iteration-count:1!important;animation-fill-mode:both!important;transition:none!important;scroll-behavior:auto!important}</style>";
