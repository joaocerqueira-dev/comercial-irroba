import { escapeAttr, escapeHtml } from "../../sanitize";
import type { StoreBlueprint } from "@/lib/types/blueprint";
import type { StorefrontContext } from "../context";

/**
 * Tarja (overline) no DOM do LIME: `#overlineModule.overlineModule` renderizado dentro do
 * `<header>`, depois do `.container`. Mensagem fixa ou ticker rolante (`#irb-overline-ticker`).
 */
export function renderAnnouncementBar(bp: StoreBlueprint, ctx: StorefrontContext): string {
  const { announcementMessages, announcementRolling, announcementIntervalMs, announcementTransition } = ctx;
  const messages = announcementMessages.filter((m) => m.trim());
  if (messages.length === 0) return "";

  const item = (msg: string, extraClass = "", attrs = "") =>
    `<div class="overlineModule__item swiper-slide${extraClass}"${attrs}><div class="overlineModule__text">${escapeHtml(msg)}</div></div>`;

  const list = announcementRolling
    ? `<div class="overlineModule__list swiper overlineModule--ticker" id="irb-overline-ticker" data-interval-ms="${announcementIntervalMs}" data-transition="${escapeAttr(announcementTransition)}"><div class="swiper-wrapper">
      ${(messages.length === 1 ? [messages[0], messages[0]] : messages)
        .map((msg, idx) =>
          item(msg, ` overlineModule__slide${idx === 0 ? " is-active" : ""}`, ` data-overline-idx="${idx}"`)
        )
        .join("\n      ")}
    </div></div>`
    : `<div class="overlineModule__list swiper"><div class="swiper-wrapper">
      ${item(messages[0])}
    </div></div>`;

  return `    <div id="overlineModule" class="overlineModule" data-irb-overline><div class="container">
    ${list}
    </div></div>`;
}
