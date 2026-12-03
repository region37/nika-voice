/**
 * AI Sales — встраиваемый чат-виджет «Северного центра упаковки».
 * Подключение на любой странице сайта:
 *   <script src="https://ai.severupack.ru/widget.js" data-api="https://ai.severupack.ru" defer></script>
 */
(function () {
  "use strict";

  const script = document.currentScript;
  const API = (script && script.dataset.api) || "";
  const STORAGE_KEY = "ais-session-id";

  // ───────── утилиты ─────────
  const nf = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
  const rub = (n) => (n === null || n === undefined ? "по запросу" : nf.format(n) + " ₽");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const h = (tag, cls, html) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (html !== undefined) el.innerHTML = html;
    return el;
  };
  // Линейные значки одного набора (lucide), 16–18 px, штрих 1.5
  const ICONS = {
    package: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><path d="m3.3 7 7.7 4.7a2 2 0 0 0 2 0L20.7 7"/>',
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    send: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    minus: '<path d="M5 12h14"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    talk: '<path d="M2 10v3"/><path d="M6 6v11"/><path d="M10 3v18"/><path d="M14 8v7"/><path d="M18 5v13"/><path d="M22 10v3"/>',
    volume: '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/>',
    mute: '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/>',
  };
  const icon = (name, cls = "") => `<svg class="ais-ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  const thumb = (src, alt) => (src && !window.AIS_NO_IMAGES ? `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy">` : icon("package"));
  // Числа в подписях от сервера («3 кор. × 1000 шт») — в одном формате с остальными («1 000»)
  const fmtNums = (t) => String(t).replace(/\d{4,}/g, (n) => nf.format(+n));
  const sku = (a) => `<span class="ais-sku">${esc(a)}</span>`;
  const safeUrl = (u) => (/^https?:\/\//.test(u || "") ? u : "#");

  function sessionId() {
    let id = null;
    try { id = localStorage.getItem(STORAGE_KEY); } catch (_) {}
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/[^\w-]/g, "");
      try { localStorage.setItem(STORAGE_KEY, id); } catch (_) {}
    }
    return id;
  }
  const SID = sessionId();

  /** Мини-markdown: **жирный**, списки, абзацы. Сначала экранируем — HTML от модели не исполняется. */
  function md(text) {
    const lines = esc(text.trim()).split("\n");
    let out = "", list = null;
    const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<i>$2</i>");
    const close = () => { if (list) { out += `</${list}>`; list = null; } };
    for (const raw of lines) {
      const line = raw.trim();
      const ul = line.match(/^[-•*]\s+(.*)/), ol = line.match(/^\d+[.)]\s+(.*)/);
      if (ul || ol) {
        const kind = ul ? "ul" : "ol";
        if (list !== kind) { close(); out += `<${kind}>`; list = kind; }
        out += `<li>${inline((ul || ol)[1])}</li>`;
      } else if (!line) close();
      else { close(); out += `<p>${inline(line)}</p>`; }
    }
    close();
    return out;
  }

  // ───────── разметка ─────────
  // Виджет живёт в Shadow DOM: стили сайта не ломают виджет, а стили виджета — сайт
  const host = document.createElement("div");
  host.id = "ais-widget";
  document.body.appendChild(host);
  const shadow = host.attachShadow({ mode: "open" });
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = script ? new URL("widget.css", script.src).href : "widget.css";
  shadow.appendChild(css);

  const root = h("div", "ais-root");
  root.innerHTML = `
    <button class="ais-launcher" type="button" aria-label="Открыть чат с консультантом">
      ${icon("chat")} Подобрать упаковку
    </button>
    <section class="ais-panel" role="dialog" aria-label="AI-консультант Северного центра упаковки">
      <div class="ais-header">
        <div class="ais-avatar">${icon("package")}</div>
        <div class="ais-title"><b class="ais-name">Ника</b><span>Консультант по упаковке</span></div>
        <button class="ais-icon-btn ais-manager-btn" type="button" aria-label="Связаться с менеджером" title="Связаться с менеджером">${icon("phone")}</button>
        <button class="ais-icon-btn ais-cart-btn" type="button" aria-label="Корзина" title="Корзина">${icon("cart")}<span class="ais-badge" hidden>0</span></button>
        <button class="ais-icon-btn ais-close" type="button" aria-label="Свернуть" title="Свернуть">${icon("x")}</button>
      </div>
      <div class="ais-body">
        <div class="ais-messages" aria-live="polite"></div>
        <div class="ais-chips"></div>
        <form class="ais-input">
          <textarea rows="1" placeholder="Что упаковываете? Размеры, объём, количество…" aria-label="Сообщение"></textarea>
          <button class="ais-talk" type="button" aria-label="Поговорить голосом" title="Поговорить голосом" hidden>${icon("talk")}</button>
          <button class="ais-send" type="submit" aria-label="Отправить">${icon("send")}</button>
        </form>
        <div class="ais-voicebar" hidden>
          <span class="ais-meter" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
          <span class="ais-voice-state" role="status">Слушаю — говорите</span>
          <button class="ais-btn ais-voice-main" type="button">Отправить</button>
          <button class="ais-btn ais-ghost ais-voice-end" type="button">Завершить</button>
        </div>
        <div class="ais-footnote">Отвечает AI · <button class="ais-link ais-footnote-manager" type="button">Связаться с менеджером</button></div>
        <aside class="ais-cart" aria-label="Корзина">
          <div class="ais-cart-head"><span>Корзина</span><button class="ais-link ais-cart-close" type="button">${icon("back", "sm")} К чату</button></div>
          <div class="ais-cart-list"></div>
          <div class="ais-cart-foot"></div>
        </aside>
      </div>
    </section>`;
  shadow.appendChild(root);
  // Фото не загрузилось (нет на сайте, нет сети) — показываем значок вместо «битой» картинки
  root.addEventListener("error", (e) => {
    if (e.target && e.target.tagName === "IMG") e.target.outerHTML = icon("package");
  }, true);

  const $ = (sel) => root.querySelector(sel);
  const messagesEl = $(".ais-messages");
  const chipsEl = $(".ais-chips");
  const form = $(".ais-input");
  const input = form.querySelector("textarea");
  const sendBtn = $(".ais-send");
  const badge = $(".ais-badge");
  const cartPanel = $(".ais-cart");

  let busy = false;
  let started = false;
  let cart = { lines: [], positions: 0, itemsTotal: 0, minOrderForDelivery: 5000, leftToDeliveryMin: 5000 };
  let config = {};
  const DEFAULT_CONTACTS = { phones: [{ number: "+7 (800) 600-28-29" }, { number: "+7 (499) 284-33-05" }], email: "info@severupack.ru", hours: "Пн–пт 9:00–18:00, сб 9:00–15:00" };

  const scrollDown = () => { messagesEl.scrollTop = messagesEl.scrollHeight; };

  function addBubble(role, html) {
    const row = h("div", "ais-msg ais-" + role);
    const bubble = h("div", "ais-bubble", html);
    row.appendChild(bubble);
    messagesEl.appendChild(row);
    scrollDown();
    return bubble;
  }

  function setChips(list) {
    chipsEl.innerHTML = "";
    for (const text of list) {
      const b = h("button", "ais-chip");
      b.type = "button";
      b.textContent = text;
      b.onclick = () => send(text);
      chipsEl.appendChild(b);
    }
  }

  // ───────── корзина ─────────
  function renderCart(next) {
    if (next) cart = next;
    badge.hidden = cart.positions === 0;
    badge.textContent = cart.positions;

    const list = $(".ais-cart-list");
    const foot = $(".ais-cart-foot");
    if (!cart.lines.length) {
      list.innerHTML = `<div class="ais-cart-empty">Корзина пуста<br>Расскажите, что упаковываете, — подберу</div>`;
      foot.innerHTML = "";
      return;
    }
    list.innerHTML = "";
    for (const l of cart.lines) {
      const row = h("div", "ais-cart-line", `
        <div class="ais-card-img">${thumb(l.image, l.name)}</div>
        <div><div class="ais-card-name">${esc(l.name)}</div><div class="ais-cart-meta">${sku(l.sku)}<span>${rub(l.price)}${l.price === null ? "" : "/" + esc(l.unit)}</span>${l.contract ? `<span class="ais-contract" title="Цена сайта ${rub(l.sitePrice)}">по договору</span>` : ""}</div>
          <div class="ais-qty"><button type="button" data-d="-1" aria-label="Меньше">${icon("minus", "sm")}</button><input type="text" inputmode="numeric" value="${l.qty}" aria-label="Количество"><button type="button" data-d="1" aria-label="Больше">${icon("plus", "sm")}</button><span class="ais-unit">${esc(l.unit)}${l.step > 1 ? ", кратно " + nf.format(l.step) : ""}</span></div></div>
        <div class="ais-cart-sum">${l.sum === null ? "—" : rub(l.sum)}</div>`);
      const step = l.step || 1;
      row.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => {
        const next = l.qty + Number(b.dataset.d) * step;
        changeQty(l.sku, next < (l.minQty || 1) ? 0 : next); // ниже минимальной партии — удаляем позицию
      }));
      const qi = row.querySelector("input");
      qi.onchange = () => changeQty(l.sku, parseInt(qi.value, 10) || 0);
      list.appendChild(row);
    }
    const pct = Math.min(100, Math.round((cart.itemsTotal / cart.minOrderForDelivery) * 100));
    foot.innerHTML = `
      <div class="ais-cart-hint">${cart.leftToDeliveryMin > 0 ? `До доставки по Москве и МО не хватает <b>${rub(cart.leftToDeliveryMin)}</b> (от ${rub(cart.minOrderForDelivery)}). Самовывоз — от любой суммы` : "Сумма достаточна для доставки по Москве и МО"}</div>
      <div class="ais-progress"><i style="width:${pct}%"></i></div>
      <div class="ais-cart-total"><span>Итого${cart.hasPriceOnRequest ? " *" : ""}</span><span>${rub(cart.itemsTotal)}</span></div>
      ${cart.hasPriceOnRequest ? `<div class="ais-cart-hint" style="margin:-8px 0 12px">* без позиций с ценой по запросу</div>` : ""}
      <button class="ais-btn ais-wide" type="button">Оформить заявку</button>`;
    foot.querySelector(".ais-btn").onclick = () => { cartPanel.classList.remove("ais-show"); send("Хочу оформить заявку"); };
  }

  async function cartRequest(sku, qty, mode) {
    const r = await fetch(API + "/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: SID, sku, qty, mode }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || "Ошибка корзины");
    renderCart(data);
    if (data.notice) showCartNotice(data.notice);
    return data;
  }

  /** Короткое сообщение в ленте, если корзина поправила количество по правилам продажи */
  function showCartNotice(text) {
    const n = h("div", "ais-notice", icon("info", "sm") + "<span></span>");
    n.lastElementChild.textContent = text;
    messagesEl.appendChild(n);
    scrollDown();
  }
  const changeQty = (sku, qty) => cartRequest(sku, Math.max(0, qty), "set").catch((e) => alert(e.message));

  async function addFromButton(btn, skuCode, qty) {
    const label = btn.innerHTML;
    btn.disabled = true;
    try {
      await cartRequest(skuCode, qty, "add");
      btn.innerHTML = icon("check", "sm") + "Добавлено";
      btn.classList.add("ais-done");
      setTimeout(() => { btn.disabled = false; btn.innerHTML = label; btn.classList.remove("ais-done"); }, 1400);
    } catch (e) {
      btn.disabled = false;
      alert(e.message);
    }
  }

  // ───────── блоки от агента ─────────
  function productsBlock(title, items) {
    const block = h("div", "ais-block");
    block.appendChild(h("div", "ais-block-title", esc(title)));
    const carousel = h("div", "ais-carousel");
    for (const p of items) {
      const card = h("div", "ais-card");
      card.innerHTML = `
        <div class="ais-card-top"><div class="ais-card-img">${thumb(p.image, p.name)}</div>
          <div class="ais-card-head"><a class="ais-card-name" href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener" title="${esc(p.name)}">${esc(p.name)}</a>
          <div class="ais-card-tags">${sku(p.sku)}<span class="ais-stock ${p.inStock ? "" : "no"}">${p.inStock ? "в наличии" : esc(p.availability)}</span></div></div></div>
        ${p.specs && p.specs.length ? `<div class="ais-card-specs">${p.specs.map(esc).join(" · ")}</div>` : ""}
        ${p.reason ? `<div class="ais-card-reason">${esc(p.reason)}</div>` : ""}
        ${p.packInfo ? `<div class="ais-card-rule">${esc(fmtNums(p.packInfo))}</div>` : ""}
        <div class="ais-price">${p.oldPrice ? `<span class="ais-old">${rub(p.oldPrice)}</span>` : ""}${rub(p.price)}<span class="ais-unit">${p.price === null ? "" : " / " + esc(p.unit)}</span></div>
        <div class="ais-add-row"><input class="ais-qty-input" type="text" inputmode="numeric" value="${p.minQty || 1}" aria-label="Количество, ${esc(p.unit)}${p.step > 1 ? ", кратно " + p.step : ""}">
          <button class="ais-btn" type="button">В корзину</button></div>
        <button class="ais-link" type="button">Похожие товары ${icon("arrow", "sm")}</button>`;
      const qtyInput = card.querySelector(".ais-qty-input");
      card.querySelector(".ais-btn").onclick = (e) => addFromButton(e.currentTarget, p.sku, Math.max(1, parseInt(qtyInput.value, 10) || p.minQty || 1));
      card.querySelector(".ais-link").onclick = () => send(`Покажите аналоги для ${p.sku}`);
      carousel.appendChild(card);
    }
    block.appendChild(carousel);
    return block;
  }

  function quantityBlock(d) {
    const rows = d.plan.map((x) => `<div class="ais-ledger-row"><span>${esc(fmtNums(x.label))}</span><span>${nf.format(x.units)} ${esc(d.unit)}</span></div>`).join("");
    const block = h("div", "ais-block", `
      <div class="ais-ledger">
        <div class="ais-ledger-head">${sku(d.sku)}<span>Расчёт количества</span></div>
        <div class="ais-ledger-title">${esc(d.name)}</div>
        <div class="ais-ledger-sub">Нужно ${nf.format(d.neededPieces)} шт${d.piecesPerUnit > 1 ? ` · ${nf.format(d.piecesPerUnit)} шт в 1 ${esc(d.unit)}` : ""}</div>
        ${rows}
        <div class="ais-ledger-row ais-ledger-total"><span>Итого ${nf.format(d.totalUnits)} ${esc(d.unit)}${d.piecesPerUnit > 1 ? ` (${nf.format(d.totalPieces)} шт)` : ""}</span><span>${rub(d.total)}</span></div>
        ${d.note ? `<div class="ais-ledger-note">${esc(d.note)}</div>` : ""}
        <button class="ais-btn ais-wide" type="button">Добавить ${nf.format(d.totalUnits)} ${esc(d.unit)} в корзину</button>
      </div>`);
    block.querySelector(".ais-btn").onclick = (e) => addFromButton(e.currentTarget, d.sku, d.totalUnits);
    return block;
  }

  function orderBlock(o) {
    const lines = o.lines.map((l) => `<div class="ais-ledger-row"><span>${esc(l.name)} × ${nf.format(l.qty)} ${esc(l.unit)}</span><span>${l.sum === null ? "по запросу" : rub(l.sum)}</span></div>`).join("");
    const c = o.customer;
    return h("div", "ais-block", `
      <div class="ais-ledger">
        <div class="ais-ledger-head">${icon("check", "sm")}<span>Заявка отправлена</span></div>
        <div class="ais-ledger-title">Заявка ${esc(o.number)}</div>
        <div class="ais-ledger-sub">${esc(c.company || c.name)} · ${esc(c.phone)}${c.address ? " · " + esc(c.address) : ""}</div>
        ${lines}
        <div class="ais-ledger-row"><span>${esc(o.delivery.label)}</span><span>${o.delivery.price === null ? "по тарифу ТК" : o.delivery.price ? rub(o.delivery.price) : "бесплатно"}</span></div>
        <div class="ais-ledger-row ais-ledger-total"><span>Товары${o.hasPriceOnRequest ? " *" : ""}</span><span>${rub(o.itemsTotal)}</span></div>
        <div class="ais-ledger-note">${esc(o.status)}</div>
      </div>`);
  }

  // ───────── связь с менеджером ─────────
  // +7 (910) 997-00-77 → tel:+79109970077 (8 в начале → 7)
  const telHref = (p) => "tel:+" + p.replace(/\D/g, "").replace(/^8(?=\d{10}$)/, "7");

  async function copyText(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
      btn.innerHTML = icon("check", "sm");
    } catch (_) {
      btn.innerHTML = icon("x", "sm");
    }
    setTimeout(() => (btn.innerHTML = icon("copy", "sm")), 1200);
  }

  /** Карточка: телефоны, почта, часы + форма «Перезвоните мне» */
  function contactBlock(reason) {
    const c = config.contacts || DEFAULT_CONTACTS;
    const topics = config.callbackTopics || {};
    const fid = "ais-cb-" + Math.random().toString(36).slice(2, 8);
    const block = h("div", "ais-block", `
      <div class="ais-ledger ais-contact">
        <div class="ais-ledger-title">Связаться с менеджером</div>
        <div class="ais-ledger-sub">${esc(c.hours)}</div>
        ${c.phones
          .map((p) => (typeof p === "string" ? { number: p } : p))
          .map((p) => `<div class="ais-contact-row">
            <div class="ais-contact-num"><a href="${telHref(p.number)}">${esc(p.number)}</a>${p.label ? `<small>${esc(p.label)}</small>` : ""}</div>
            <div class="ais-contact-actions">
              <a class="ais-call" href="${telHref(p.number)}" target="_blank" rel="noopener" aria-label="Позвонить ${esc(p.number)}">${icon("phone", "sm")} Позвонить</a>
              <button class="ais-copy" type="button" data-copy="${esc(p.number)}" aria-label="Скопировать номер" title="Скопировать">${icon("copy", "sm")}</button>
            </div></div>`)
          .join("")}
        <div class="ais-contact-row"><div class="ais-contact-num"><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></div><div class="ais-contact-actions"><button class="ais-copy" type="button" data-copy="${esc(c.email)}" aria-label="Скопировать почту" title="Скопировать">${icon("copy", "sm")}</button></div></div>
        <form class="ais-cb-form" novalidate>
          <div class="ais-cb-title">Или оставьте телефон — перезвоним</div>
          <label for="${fid}-name">Имя</label>
          <input id="${fid}-name" name="name" autocomplete="name" required>
          <label for="${fid}-phone">Телефон</label>
          <input id="${fid}-phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" placeholder="+7 900 000-00-00" required>
          ${Object.keys(topics).length ? `<label for="${fid}-topic">Тема</label><select id="${fid}-topic" name="topic">${Object.entries(topics).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("")}</select>` : ""}
          <label for="${fid}-comment">Комментарий</label>
          <textarea id="${fid}-comment" name="comment" rows="2" placeholder="Что нужно обсудить">${esc(reason || "")}</textarea>
          <label class="ais-consent"><input type="checkbox" name="consent"> <span>Даю согласие на обработку персональных данных на условиях <a href="${esc(CONSENT_URL)}" target="_blank" rel="noopener">документа о согласии</a></span></label>
          <div class="ais-cb-error" hidden></div>
          <button class="ais-btn ais-wide" type="submit">Перезвоните мне</button>
        </form>
      </div>`);
    block.querySelectorAll("[data-copy]").forEach((b) => (b.onclick = () => copyText(b.dataset.copy, b)));
    // «Позвонить»: ссылка tel: открывает набор номера. Если площадка её заблокирует (например, изолированная
    // страница), номер уже скопирован — подсказываем вставить его в «Телефон».
    block.querySelectorAll(".ais-call").forEach((link) => {
      link.addEventListener("click", () => {
        const num = link.closest(".ais-contact-row").querySelector("[data-copy]").dataset.copy;
        navigator.clipboard?.writeText(num).catch(() => {});
        let hint = link.closest(".ais-contact-row").querySelector(".ais-call-hint");
        if (!hint) {
          hint = h("div", "ais-call-hint");
          link.closest(".ais-contact-row").appendChild(hint);
        }
        hint.textContent = `Открываем набор ${num}… Если не открылся — номер скопирован, вставьте его в приложение «Телефон».`;
      });
    });
    const f = block.querySelector("form");
    const err = f.querySelector(".ais-cb-error");
    f.onsubmit = async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(f));
      const fail = (m) => { err.textContent = m; err.hidden = false; };
      if (!String(data.name || "").trim()) return fail("Укажите имя");
      if (String(data.phone || "").replace(/\D/g, "").length < 10) return fail("Укажите телефон полностью, с кодом города или оператора");
      if (!data.consent) return fail("Отметьте согласие на обработку данных — без него не сможем перезвонить");
      err.hidden = true;
      const btn = f.querySelector("button[type=submit]");
      btn.disabled = true;
      btn.textContent = "Отправляю…";
      try {
        const r = await fetch(API + "/api/callback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: SID, name: data.name, phone: data.phone, topic: data.topic || undefined, comment: data.comment || undefined, consent: true }),
        });
        const res = await r.json();
        if (!r.ok) throw new Error(res.error || "Не удалось отправить");
        f.replaceWith(callbackDone(res));
      } catch (e2) {
        btn.disabled = false;
        btn.textContent = "Перезвоните мне";
        fail(e2.message);
      }
    };
    return block;
  }

  function callbackDone(req) {
    return h("div", "ais-ledger", `
      <div class="ais-ledger-head">${icon("check", "sm")}<span>Заявка на звонок принята</span></div>
      <div class="ais-ledger-title">${esc(req.number)} · ${esc(req.topicLabel)}</div>
      <div class="ais-ledger-sub">${esc(req.name)} · ${esc(req.phone)}</div>
      ${req.summary ? `<div class="ais-card-reason">«${esc(req.summary)}»</div>` : ""}
      <div class="ais-ledger-note">${esc(req.status)}</div>`);
  }

  // ───────── персональные данные, личный кабинет, согласования ─────────
  const CONSENT_URL = API ? API + "/consent.html" : "consent.html";

  /** Отдельное согласие на обработку ПДн (152-ФЗ): галочка + ссылка на документ; без него контакты менеджеру не уходят */
  function consentBlock(reason) {
    const block = h("div", "ais-block", `
      <div class="ais-ledger ais-gate">
        <div class="ais-ledger-title">Согласие на обработку персональных данных</div>
        <div class="ais-ledger-sub">${esc(reason || "Чтобы передать ваши контакты менеджеру")}, нужно ваше согласие. Это отдельный документ — его можно прочитать до отметки.</div>
        <label class="ais-consent"><input type="checkbox"> <span>Даю согласие на обработку моих персональных данных на условиях <a href="${esc(CONSENT_URL)}" target="_blank" rel="noopener">документа о согласии</a></span></label>
        <div class="ais-cb-error" hidden></div>
        <button class="ais-btn ais-wide" type="button">Подтвердить</button>
      </div>`);
    const box = block.querySelector("input");
    const btn = block.querySelector("button");
    const err = block.querySelector(".ais-cb-error");
    btn.onclick = async () => {
      if (!box.checked) { err.textContent = "Отметьте галочку согласия"; err.hidden = false; return; }
      btn.disabled = true;
      try {
        const r = await fetch(API + "/api/consent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: SID, version: config.consentVersion, consent: true }) });
        const res = await r.json();
        if (!r.ok) throw new Error(res.error || "Не удалось сохранить согласие");
        block.firstElementChild.innerHTML = `<div class="ais-ledger-head">${icon("check", "sm")}<span>Согласие получено</span></div><div class="ais-ledger-sub">Можно отозвать в любой момент: ${esc((config.contacts || DEFAULT_CONTACTS).email)}</div>`;
        whenIdle(() => send("Согласие отметил(а), продолжайте"));
      } catch (e) {
        btn.disabled = false;
        err.textContent = e.message;
        err.hidden = false;
      }
    };
    return block;
  }

  /** Повтор заказа и договорные цены — только для клиента, вошедшего в личный кабинет */
  function loginBlock(reason) {
    const demo = config.demoLogin;
    const block = h("div", "ais-block", `
      <div class="ais-ledger ais-gate">
        <div class="ais-ledger-title">Личный кабинет</div>
        <div class="ais-ledger-sub">${esc(reason || "Войдите, чтобы я видела вашу историю заказов и договорные цены.")}</div>
        <div class="ais-cb-error" hidden></div>
        ${demo ? `<button class="ais-btn ais-wide" type="button">Войти как демо-клиент</button><div class="ais-ledger-note">Демо: кафе «Тёплый угол» с двумя прошлыми заказами и договорными ценами.</div>` : `<a class="ais-btn ais-wide" href="/users/login/" target="_top">Войти в личный кабинет</a>`}
      </div>`);
    const btn = block.querySelector("button");
    if (btn) btn.onclick = () => login({ demo: "demo-kafe" }, block);
    return block;
  }

  async function login(payload, block) {
    try {
      const r = await fetch(API + "/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: SID, ...payload }) });
      const res = await r.json();
      if (!r.ok) throw new Error(res.error || "Не удалось войти");
      renderCart(res.cart);
      if (block) {
        block.firstElementChild.innerHTML = `<div class="ais-ledger-head">${icon("check", "sm")}<span>Вы вошли</span></div><div class="ais-ledger-title">${esc(res.customer.company)}</div>`;
        whenIdle(() => send("Я вошёл в личный кабинет"));
      }
      return res;
    } catch (e) {
      if (block) {
        const err = block.querySelector(".ais-cb-error");
        err.textContent = e.message;
        err.hidden = false;
      }
    }
  }

  const LEVEL_NOTE = { "У0": "решение примет менеджер", "У1": "менеджер проверит и отправит ответ", "У2": "менеджер проверит заказ" };
  const watched = new Set();
  let pollTimer = null;

  function approvalBlock(a) {
    watched.add(a.id);
    pollApprovals();
    return h("div", "ais-block", `
      <div class="ais-ledger ais-approval" data-approval="${esc(a.id)}">
        <div class="ais-ledger-head">${icon("info", "sm")}<span>На согласовании · ${esc(a.id)}</span></div>
        <div class="ais-ledger-title">${esc(a.title)}</div>
        <div class="ais-ledger-note">${esc(LEVEL_NOTE[a.level] || "ждёт решения менеджера")}. Ответ появится здесь.</div>
      </div>`);
  }

  /** Решения менеджера по заявкам этой сессии: проверяем раз в 15 с, пока есть ожидающие */
  function pollApprovals() {
    if (pollTimer || !watched.size) return;
    pollTimer = setInterval(async () => {
      try {
        const list = await fetch(API + "/api/my-approvals?sessionId=" + encodeURIComponent(SID)).then((r) => r.json());
        for (const a of list) {
          if (!watched.has(a.id) || a.status === "pending") continue;
          watched.delete(a.id);
          const ok = a.status === "approved";
          const b = h("div", "ais-block", `
            <div class="ais-ledger ais-approval ${ok ? "ais-ok" : "ais-no"}">
              <div class="ais-ledger-head">${icon(ok ? "check" : "x", "sm")}<span>Менеджер ${ok ? "одобрил" : "отклонил"} · ${esc(a.id)}</span></div>
              <div class="ais-ledger-title">${esc(a.title)}</div>
              ${a.comment ? `<div class="ais-card-reason">«${esc(a.comment)}»</div>` : ""}
            </div>`);
          messagesEl.appendChild(b);
          scrollDown();
        }
      } catch (_) {}
      if (!watched.size) { clearInterval(pollTimer); pollTimer = null; }
    }, 15000);
  }

  /** Выполнить, когда агент закончит текущий ответ */
  function whenIdle(fn) {
    if (!busy) return fn();
    const t = setInterval(() => { if (!busy) { clearInterval(t); fn(); } }, 300);
  }

  function showContacts(reason) {
    cartPanel.classList.remove("ais-show");
    setChips([]);
    const block = contactBlock(reason);
    messagesEl.appendChild(block);
    block.scrollIntoView({ block: "start", behavior: "smooth" });
  }



  // ───────── голосовой разговор ─────────
  // Голос — только уши и рот. Сказанное уходит в тот же /api/chat, что и текст (channel: "voice"),
  // то есть под оркестратор: Claude → при сбое демо-агент, инструменты, сверка с сайтом, журнал.
  // Уши и рот берём, где есть:
  //   claude.ai — диктовка и голос Claude (платформа; только Chrome и приложение Claude на компьютере);
  //   обычный браузер — распознавание речи и голос браузера (Chrome, Edge, Safari на iPhone и Mac).
  const speakable = (m) => String(m || "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/https?:\/\/\S+/g, "")
    .replace(/^\s*[-*•]\s+/gm, "").replace(/^\s*#+\s*/gm, "").replace(/[*_`|>#]/g, "")
    .replace(/\(([А-ЯA-Z]{2,4}\d{2,6})\)/g, "").replace(/×/g, " на ").replace(/₽/g, " руб.")
    .replace(/\n{2,}/g, "\n").replace(/[ \t]+/g, " ").trim().slice(0, 1800);

  /** Уши и рот платформы claude.ai */
  function claudeEngine() {
    let d = null, t = null, h = null;
    const eng = {
      name: "claude", ok: false, autoListen: false, // платформа включает микрофон только по нажатию
      ready: Promise.all([window.claude.use("dictation").catch(() => null), window.claude.use("tts").catch(() => null)]).then(([dd, tt]) => {
        d = dd; t = tt; eng.ok = !!d;
        if (!d) return;
        d.onPartial(({ text }) => h && h.partial(text));
        d.onFinal(({ text }) => h && h.final(text));
        d.onState(({ state, reason }) => { if (state === "idle" && h) { const x = h; h = null; if (reason && !/stopped|hidden/.test(reason)) x.error(reason); x.end(); } });
      }),
      listen(handlers) { h = handlers; d.start().catch((e) => { const x = h; h = null; if (x) { x.error(e && e.code); x.end(); } }); },
      stopListening() { if (d) d.stop(); },
      speak: (text) => (t ? t.speak(text, { language: "ru" }).catch(() => {}) : Promise.resolve()),
      stopSpeaking() { if (t) t.stop(); },
      unsupported: "Голосовой разговор на claude.ai работает на компьютере — в Chrome или в приложении Claude. На телефоне нажмите в поле ввода и надиктуйте вопрос микрофоном клавиатуры.",
    };
    return eng;
  }

  /** Уши и рот браузера: Web Speech API */
  function webEngine() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const synth = window.speechSynthesis;
    let rec = null, voice = null;
    // Самый естественный русский голос из имеющихся: улучшенные и нейронные — первыми, женские — выше
    const pick = () => {
      const ru = (synth ? synth.getVoices() : []).filter((v) => /^ru/i.test(v.lang));
      const score = (v) => (/(enhanced|premium|natural|neural|улучш)/i.test(v.name) ? 8 : 0) + (/google/i.test(v.name) ? 5 : 0) +
        (/(milena|милена|katya|катя|dariya|дарья|irina|ирина|svetlana|светлана|alena|алёна|alyona|ekaterina|екатерина)/i.test(v.name) ? 3 : 0) + (v.localService ? 0 : 1);
      voice = ru.sort((a, b) => score(b) - score(a))[0] || null;
    };
    if (synth) { pick(); synth.addEventListener && synth.addEventListener("voiceschanged", pick); }
    return {
      name: "web", ok: !!(SR && synth), autoListen: true, ready: Promise.resolve(),
      unlock() { // iOS разрешает звук только из нажатия: «пустая» фраза в момент нажатия
        try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; synth.speak(u); } catch {}
      },
      listen(h) {
        rec = new SR();
        rec.lang = "ru-RU"; rec.interimResults = true; rec.continuous = true;
        rec.onresult = (e) => {
          let interim = "";
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const r = e.results[i];
            if (r.isFinal) h.final(r[0].transcript); else interim += r[0].transcript;
          }
          h.partial(interim);
        };
        rec.onerror = (e) => h.error(e.error);
        rec.onend = () => { rec = null; h.end(); };
        try { rec.start(); } catch (e) { rec = null; h.error("not-allowed"); h.end(); }
      },
      stopListening() { if (rec) rec.stop(); },
      speak(text) {
        return new Promise((res) => {
          const u = new SpeechSynthesisUtterance(text);
          u.lang = "ru-RU"; if (voice) u.voice = voice; u.rate = 1.03;
          u.onend = u.onerror = () => res();
          synth.cancel(); synth.speak(u);
        });
      },
      stopSpeaking() { if (synth) synth.cancel(); },
      unsupported: "Этот браузер не умеет распознавать речь. Откройте страницу в Chrome, Edge или Safari.",
    };
  }

  const Talk = (() => {
    const talkBtn = $(".ais-talk");
    const bar = $(".ais-voicebar");
    const stateEl = $(".ais-voice-state");
    const mainBtn = $(".ais-voice-main");
    const form = $(".ais-input");
    const eng = window.claude && window.claude.use ? claudeEngine() : webEngine();
    let on = false, phase = "idle", said = "", live = "", timer = 0, gen = 0, byTap = false;
    if (eng.name === "web" && !eng.ok) return { stop() {} }; // нет распознавания речи — кнопку не показываем
    talkBtn.hidden = false;

    const PHASES = {
      listening: ["Слушаю — говорите", "Отправить"],
      thinking: ["Ника думает…", ""],
      speaking: ["Ника отвечает", "Перебить"],
      waiting: ["Нажмите «Ответить» и говорите", "Ответить"],
    };
    function setPhase(p, text) {
      phase = p;
      bar.dataset.state = p;
      stateEl.textContent = text || PHASES[p][0];
      mainBtn.textContent = PHASES[p][1];
      mainBtn.hidden = !PHASES[p][1];
    }
    function show(v) {
      form.hidden = v;
      bar.hidden = !v;
      root.classList.toggle("ais-talking", v);
      if (!v) input.focus();
    }
    const arm = () => { clearTimeout(timer); timer = setTimeout(() => eng.stopListening(), 1500); }; // пауза 1,5 с — реплика закончена

    function listen(tap) {
      const my = ++gen;
      said = ""; live = ""; byTap = tap;
      setPhase("listening");
      eng.listen({
        partial(t) { if (my !== gen) return; live = t; stateEl.textContent = `«${(said + " " + t).trim()}»`; if (t) arm(); },
        final(t) { if (my !== gen) return; said = (said + " " + t).trim(); live = ""; stateEl.textContent = `«${said}»`; arm(); },
        error(code) {
          if (my !== gen || !code || /no-speech|aborted|stopped/.test(code)) return;
          if (/not-allowed|service-not-allowed|not_granted/.test(code) && byTap) { stop(); showCartNotice("Нет доступа к микрофону — разрешите его для этой страницы в настройках браузера."); }
          else if (/dismissed/.test(code)) { stop(); }
          else if (/unavailable/.test(code)) { stop(); showCartNotice(eng.unsupported); }
        },
        end() {
          if (my !== gen || !on) return;
          clearTimeout(timer);
          const text = (said + " " + live).trim();
          said = live = "";
          if (text) answer(text); else setPhase("waiting");
        },
      });
    }
    async function answer(text) {
      const my = ++gen;
      setPhase("thinking");
      const reply = await send(text, "voice");
      if (!on || my !== gen) return;
      if (reply.trim()) {
        setPhase("speaking");
        await eng.speak(speakable(reply));
      }
      if (!on || my !== gen) return;
      if (eng.autoListen) listen(false); else setPhase("waiting");
    }
    function begin() {
      if (on || busy) return;
      if (!eng.ok) return showCartNotice(eng.ready && eng.name === "claude" && !eng.ok ? eng.unsupported : eng.unsupported);
      on = true;
      setChips([]);
      show(true);
      if (eng.unlock) eng.unlock();
      listen(true); // из нажатия — браузер разрешит микрофон
    }
    function stop() {
      if (!on) return;
      on = false; gen++;
      clearTimeout(timer);
      eng.stopListening();
      eng.stopSpeaking();
      show(false);
      setPhase("listening");
      bar.dataset.state = "";
    }
    mainBtn.onclick = () => {
      if (phase === "listening") eng.stopListening(); // отправить сказанное сразу
      else if (phase === "speaking") { eng.stopSpeaking(); listen(true); } // перебить
      else if (phase === "waiting") listen(true);
    };
    $(".ais-voice-end").onclick = stop;
    talkBtn.onclick = () => {
      if (eng.name === "claude" && !eng.ok) {
        // ответ платформы мог ещё не прийти
        return eng.ready.then(() => (eng.ok ? showCartNotice("Голос готов — нажмите кнопку ещё раз.") : showCartNotice(eng.unsupported)));
      }
      begin();
    };
    return { stop };
  })();

  // ───────── отправка и поток ответа ─────────
  async function send(text, channel = "text") {
    text = (text || "").trim();
    if (!text || busy) return "";
    let reply = "";
    busy = true;
    sendBtn.disabled = true;
    setChips([]);
    addBubble("user", esc(text).replace(/\n/g, "<br>"));
    input.value = "";
    autosize();

    const status = h("div", "ais-status", `<span class="ais-typing"><i></i><i></i><i></i></span><span>Печатает…</span>`);
    messagesEl.appendChild(status);
    scrollDown();

    let bubble = null, buffer = "";
    const placeStatusLast = () => { messagesEl.appendChild(status); scrollDown(); };
    const newBlock = (el) => { messagesEl.appendChild(el); bubble = null; buffer = ""; placeStatusLast(); };
    const handle = (e) => {
      switch (e.type) {
        case "text":
          reply += e.delta;
          buffer += e.delta;
          if (!bubble) { bubble = addBubble("bot", ""); placeStatusLast(); }
          bubble.innerHTML = md(buffer);
          scrollDown();
          break;
        case "status":
          status.lastElementChild.textContent = e.label + "…";
          break;
        case "products": newBlock(productsBlock(e.title, e.items)); break;
        case "quantity": newBlock(quantityBlock(e.data)); break;
        case "order": newBlock(orderBlock(e.order)); break;
        case "contact": newBlock(contactBlock(e.reason)); break;
        case "callback": {
          const b = h("div", "ais-block");
          b.appendChild(callbackDone(e.request));
          newBlock(b);
          break;
        }
        case "consent": newBlock(consentBlock(e.reason)); break;
        case "login": newBlock(loginBlock(e.reason)); break;
        case "approval": newBlock(approvalBlock(e.approval)); break;
        case "cart": renderCart(e.cart); break; // о поправке количества агент скажет сам
        case "error": addBubble("bot", esc(e.message)).parentElement.classList.add("ais-error"); break;
      }
    };

    try {
      const res = await fetch(API + "/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: SID, message: text, channel }),
      });
      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Сервер недоступен");
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let pending = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        pending += value;
        let idx;
        while ((idx = pending.indexOf("\n\n")) >= 0) {
          const chunk = pending.slice(0, idx);
          pending = pending.slice(idx + 2);
          const data = chunk.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
          if (data) handle(JSON.parse(data));
        }
      }
    } catch (err) {
      handle({ type: "error", message: err.message || "Нет связи с сервером" });
    } finally {
      status.remove();
      busy = false;
      sendBtn.disabled = false;
      if (!root.classList.contains("ais-talking")) input.focus();
    }
    return reply;
  }

  // ───────── события UI ─────────
  function autosize() {
    // Пустое поле — одна строка (Chrome учитывает длинную подсказку в scrollHeight)
    if (!input.value) { input.style.height = ""; return; }
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 110) + "px";
  }
  input.addEventListener("input", autosize);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input.value); }
  });
  form.addEventListener("submit", (e) => { e.preventDefault(); send(input.value); });

  async function open() {
    root.classList.add("ais-open");
    if (window.matchMedia("(max-width: 520px), (max-height: 520px)").matches) document.documentElement.style.overflow = "hidden";
    input.focus();
    if (started) return;
    started = true;
    try {
      let cartData;
      [config, cartData] = await Promise.all([
        fetch(API + "/api/config").then((r) => r.json()),
        fetch(API + "/api/cart?sessionId=" + encodeURIComponent(SID)).then((r) => r.json()),
      ]);
      if (config.assistantName) $(".ais-name").textContent = config.assistantName;
      if (config.demo) $(".ais-title > span").textContent = "Демо-режим без AI";
      addBubble("bot", md(config.greeting));
      setChips(config.quickReplies || []);
      renderCart(cartData);
      // Сайт передаёт подписанный токен вошедшего клиента: <script … data-customer-token="…">
      const token = script && script.dataset.customerToken;
      if (token) login({ token });
    } catch (_) {
      addBubble("bot", "Здравствуйте! Чем помочь?");
    }
  }
  $(".ais-launcher").onclick = open;
  $(".ais-close").onclick = () => { Talk.stop(); root.classList.remove("ais-open"); };
  $(".ais-cart-btn").onclick = () => { renderCart(); cartPanel.classList.toggle("ais-show"); };
  $(".ais-cart-close").onclick = () => cartPanel.classList.remove("ais-show");
  $(".ais-manager-btn").onclick = () => showContacts();
  $(".ais-footnote-manager").onclick = () => showContacts();

  // Полноэкранный чат на телефоне: подгоняем высоту под видимую область, чтобы клавиатура не закрывала поле ввода
  const fullscreen = window.matchMedia("(max-width: 520px), (max-height: 520px)");
  const vv = window.visualViewport;
  function fitViewport() {
    if (vv && fullscreen.matches) {
      root.style.setProperty("--ais-vh", Math.round(vv.height) + "px");
      root.style.setProperty("--ais-vtop", Math.round(vv.offsetTop) + "px");
    } else {
      root.style.removeProperty("--ais-vh");
      root.style.removeProperty("--ais-vtop");
    }
  }
  vv?.addEventListener("resize", fitViewport);
  vv?.addEventListener("scroll", fitViewport);
  fullscreen.addEventListener?.("change", fitViewport);
  fitViewport();
  // На узких экранах — короткая подсказка в поле ввода
  if (window.matchMedia("(max-width: 400px)").matches) input.placeholder = "Что упаковываете?";

  // На телефоне чат открыт поверх страницы — блокируем прокрутку страницы под ним
  const lockScroll = (on) => { if (fullscreen.matches) document.documentElement.style.overflow = on ? "hidden" : ""; };
  root.querySelector(".ais-launcher").addEventListener("click", () => lockScroll(true));
  root.querySelector(".ais-close").addEventListener("click", () => lockScroll(false));

  renderCart();
  // Публичный API для интеграции с сайтом: window.AISales.open() / .ask("текст") / .contactManager()
  window.AISales = { open, ask: (t) => open().then(() => send(t)), contactManager: () => open().then(() => showContacts()) };
})();
