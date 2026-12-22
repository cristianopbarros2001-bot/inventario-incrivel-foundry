export const MODULE_ID = "inventario-incrivel";
export const SOCKET_CHANNEL = `module.${MODULE_ID}`;

export const COIN_ARCHETYPES = {
  neutral: {
    label: "Neutro / Livre",
    hint: "Defina nome, símbolo e valor unitário como preferir.",
    sample: { name: "Crédito", symbol: "CR", value: 1, note: "Unidade padrão" }
  },
  dark_sun: {
    label: "Dark Sun — Cacos de Cerâmica",
    hint: "Moedas de barro cozido: qualidade e valor acompanham tamanho e integridade.",
    sample: { name: "Caco de Cerâmica", symbol: "CC", value: 1, note: "Integridade = tamanho" }
  },
  medieval: {
    label: "Fantasia Clássica",
    hint: "Ouro, prata e cobre com conversões diretas.",
    sample: { name: "Peça de Ouro", symbol: "PO", value: 10, note: "10x Prata" }
  },
  cyberpunk: {
    label: "Cyberpunk / Eurodólar",
    hint: "Saldo digital, chips anônimos ou vales de corporação.",
    sample: { name: "Eurodólar", symbol: "E$", value: 1, note: "Rastreável / Anônimo" }
  },
  barter: {
    label: "Escambo / Bens",
    hint: "Munição, rações, combustível ou peças de sucata.",
    sample: { name: "Lote de Sucata", symbol: "SC", value: 1, note: "Peso por unidade" }
  }
};

export const BUILTIN_THEMES = {
  neutral: {
    id: "neutral",
    name: "Neutro / Minimalista",
    vars: {
      "--inv-bg": "#121316",
      "--inv-surface": "#1b1d22",
      "--inv-surface-2": "#242730",
      "--inv-border": "#343844",
      "--inv-text": "#eef0f4",
      "--inv-muted": "#9aa2b2",
      "--inv-accent": "#7c9cff",
      "--inv-accent-2": "#38bdf8"
    }
  },
  medieval: {
    id: "medieval",
    name: "Fantasia Medieval",
    vars: {
      "--inv-bg": "#14100c",
      "--inv-surface": "#201913",
      "--inv-surface-2": "#2c2219",
      "--inv-border": "#4a3828",
      "--inv-text": "#f3e8d2",
      "--inv-muted": "#b8a384",
      "--inv-accent": "#d99b26",
      "--inv-accent-2": "#e06d3b"
    }
  },
  cyberpunk: {
    id: "cyberpunk",
    name: "Cyberpunk / Noir",
    vars: {
      "--inv-bg": "#0b0f14",
      "--inv-surface": "#121923",
      "--inv-surface-2": "#192331",
      "--inv-border": "#26415c",
      "--inv-text": "#e6f7ff",
      "--inv-muted": "#7fa3bd",
      "--inv-accent": "#00e5ff",
      "--inv-accent-2": "#ff2a85"
    }
  },
  horror: {
    id: "horror",
    name: "Horror / Investigação",
    vars: {
      "--inv-bg": "#101311",
      "--inv-surface": "#181d1a",
      "--inv-surface-2": "#212824",
      "--inv-border": "#36423b",
      "--inv-text": "#e3e7e2",
      "--inv-muted": "#94a098",
      "--inv-accent": "#8da37e",
      "--inv-accent-2": "#c08457"
    }
  },
  scifi: {
    id: "scifi",
    name: "Sci-Fi Espacial",
    vars: {
      "--inv-bg": "#0d121a",
      "--inv-surface": "#151e2b",
      "--inv-surface-2": "#1e2b3d",
      "--inv-border": "#314661",
      "--inv-text": "#eef5ff",
      "--inv-muted": "#8fa6c4",
      "--inv-accent": "#60a5fa",
      "--inv-accent-2": "#cbd5e1"
    }
  }
};

export function createDefaultState() {
  return {
    revision: 1,
    activeThemeId: "neutral",
    customThemes: {},
    weightUnit: "kg",
    activeTabId: "shared",
    tabs: [
      {
        id: "shared",
        name: "Inventário Compartilhado",
        icon: "fa-boxes-stacked",
        weightMode: "weighted", // "weighted" | "unlimited"
        maxWeight: 100
      }
    ],
    items: [],
    tags: [
      { id: "arma", name: "Arma", color: "#ef4444" },
      { id: "consumivel", name: "Consumível", color: "#22c55e" },
      { id: "chave", name: "Chave/Pista", color: "#eab308" }
    ],
    coins: [
      {
        id: "coin-1",
        archetype: "neutral",
        name: "Moeda Padrão",
        symbol: "MP",
        amount: 0,
        value: 1,
        note: ""
      }
    ],
    logs: []
  };
}

export class InventorySyncManager {
  constructor(onStateChange) {
    this.onStateChange = onStateChange;
    this._seenRequests = new Set();
  }

  getState() {
    const raw = game.settings.get(MODULE_ID, "state");
    return foundry.utils.mergeObject(createDefaultState(), raw ?? {}, { inplace: false });
  }

  _rememberRequest(requestId) {
    if (!requestId) return false;
    if (this._seenRequests.has(requestId)) return true;
    this._seenRequests.add(requestId);
    if (this._seenRequests.size > 400) {
      const first = this._seenRequests.values().next().value;
      this._seenRequests.delete(first);
    }
    return false;
  }

  _appendLog(state, entry) {
    state.logs.unshift({
      id: foundry.utils.randomID(),
      user: game.user.name,
      timestamp: Date.now(),
      ...entry
    });
    state.logs = state.logs.slice(0, 120);
  }

  applyOperation(state, op) {
    const next = foundry.utils.deepClone(state);
    const { type, tabId, payload = {} } = op;

    switch (type) {
      case "tab:add": {
        const id = `tab-${foundry.utils.randomID(6)}`;
        next.tabs.push({
          id,
          name: payload.name || "Nova Aba",
          icon: payload.icon || "fa-sack",
          weightMode: payload.weightMode === "unlimited" ? "unlimited" : "weighted",
          maxWeight: Number(payload.maxWeight) || 50
        });
        next.activeTabId = id;
        this._appendLog(next, { type, text: `Criou a aba "${payload.name || "Nova Aba"}"` });
        break;
      }
      case "tab:select": {
        if (next.tabs.some((t) => t.id === tabId)) next.activeTabId = tabId;
        break;
      }
      case "tab:toggleWeight": {
        const tab = next.tabs.find((t) => t.id === tabId);
        if (tab) {
          tab.weightMode = tab.weightMode === "weighted" ? "unlimited" : "weighted";
          this._appendLog(next, {
            type,
            text: `Alterou carga de "${tab.name}" para ${tab.weightMode === "unlimited" ? "Sem limite" : "Por peso"}`
          });
        }
        break;
      }
      case "tab:maxWeight": {
        const tab = next.tabs.find((t) => t.id === tabId);
        if (tab) tab.maxWeight = Math.max(0, Number(payload.maxWeight) || 0);
        break;
      }
      case "item:add": {
        const targetTab = tabId || next.activeTabId || "shared";
        const item = {
          id: foundry.utils.randomID(),
          tabId: targetTab,
          name: (payload.name || "Item sem nome").trim(),
          qty: Math.max(1, Number(payload.qty) || 1),
          weight: Math.max(0, Number(payload.weight) || 0),
          img: payload.img || "icons/svg/item-bag.svg",
          uuid: payload.uuid || null,
          tags: Array.isArray(payload.tags) ? payload.tags : []
        };
        next.items.push(item);
        this._appendLog(next, { type, text: `Adicionou ${item.qty}x ${item.name}` });
        break;
      }
      case "item:qty": {
        const item = next.items.find((i) => i.id === payload.itemId);
        if (!item) break;
        const nextQty = Number(item.qty) + Number(payload.delta || 0);
        if (nextQty <= 0) {
          next.items = next.items.filter((i) => i.id !== item.id);
          this._appendLog(next, { type, text: `Removeu ${item.name}` });
        } else {
          item.qty = nextQty;
          this._appendLog(next, { type, text: `Atualizou ${item.name} para ${item.qty}x` });
        }
        break;
      }
      case "item:move": {
        const item = next.items.find((i) => i.id === payload.itemId);
        const destTab = next.tabs.find((t) => t.id === payload.toTabId);
        if (item && destTab) {
          item.tabId = destTab.id;
          this._appendLog(next, { type, text: `Moveu ${item.name} para "${destTab.name}"` });
        }
        break;
      }
      case "tag:add": {
        const name = (payload.name || "").trim();
        if (!name) break;
        const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || foundry.utils.randomID(6);
        if (!next.tags.some((t) => t.id === id)) {
          next.tags.push({ id, name, color: payload.color || "#7c9cff" });
          this._appendLog(next, { type, text: `Criou a tag "${name}"` });
        }
        break;
      }
      case "coin:add": {
        next.coins.push({
          id: foundry.utils.randomID(),
          archetype: payload.archetype || "neutral",
          name: payload.name || "Moeda",
          symbol: payload.symbol || "M",
          amount: Number(payload.amount) || 0,
          value: Number(payload.value) || 1,
          note: payload.note || ""
        });
        this._appendLog(next, { type, text: `Cadastrou moeda "${payload.name || "Moeda"}"` });
        break;
      }
      case "coin:delta": {
        const coin = next.coins.find((c) => c.id === payload.coinId);
        if (coin) {
          coin.amount = Number(coin.amount) + Number(payload.delta || 0);
          this._appendLog(next, {
            type,
            text: `Moeda ${coin.symbol}: ${Number(payload.delta) >= 0 ? "+" : ""}${payload.delta} (total ${coin.amount})`
          });
        }
        break;
      }
      case "theme:select": {
        next.activeThemeId = payload.themeId || "neutral";
        break;
      }
      case "theme:save": {
        const id = payload.id || `custom-${foundry.utils.randomID(6)}`;
        next.customThemes[id] = {
          id,
          name: payload.name || "Tema Customizado",
          vars: payload.vars
        };
        next.activeThemeId = id;
        this._appendLog(next, { type, text: `Salvou tema "${next.customThemes[id].name}"` });
        break;
      }
      case "state:import": {
        if (payload.state && typeof payload.state === "object") {
          const imported = foundry.utils.mergeObject(createDefaultState(), payload.state, { inplace: false });
          imported.revision = (state.revision || 1) + 1;
          this._appendLog(imported, { type, text: "Importou backup JSON do inventário" });
          return imported;
        }
        break;
      }
      case "log:clear": {
        next.logs = [];
        break;
      }
      default:
        break;
    }

    next.revision = (state.revision || 1) + 1;
    return next;
  }

  async dispatch(op) {
    const current = this.getState();
    const packet = {
      type: op.type,
      requestId: foundry.utils.randomID(),
      senderId: game.user.id,
      timestamp: Date.now(),
      revision: current.revision,
      tabId: op.tabId ?? current.activeTabId,
      payload: op.payload ?? {}
    };

    const allowPlayerWrite = game.settings.get(MODULE_ID, "allowPlayerEdits");
    const activeGM = game.users.activeGM;

    if (game.user.isGM || (!activeGM && allowPlayerWrite)) {
      await this._commitAsAuthority(packet);
      return;
    }

    if (!activeGM) {
      ui.notifications.warn(game.i18n.localize("INV_INCRIVEL.NoGM"));
      return;
    }

    game.socket.emit(SOCKET_CHANNEL, packet);
  }

  async _commitAsAuthority(packet) {
    if (this._rememberRequest(packet.requestId)) return;
    const current = this.getState();
    const nextState = this.applyOperation(current, packet);
    await game.settings.set(MODULE_ID, "state", nextState);

    await this._maybePostChatReceipt(packet, nextState);

    game.socket.emit(SOCKET_CHANNEL, {
      type: "sync:state",
      requestId: packet.requestId,
      senderId: game.user.id,
      timestamp: Date.now(),
      revision: nextState.revision,
      payload: { state: nextState }
    });

    this.onStateChange?.(nextState);
  }

  async handleSocket(packet) {
    if (!packet?.type) return;

    if (packet.type === "sync:state") {
      if (this._rememberRequest(`state-${packet.revision}-${packet.requestId}`)) return;
      this.onStateChange?.(packet.payload?.state);
      return;
    }

    if (packet.type === "sync:request" && game.user.isGM) {
      const state = this.getState();
      game.socket.emit(SOCKET_CHANNEL, {
        type: "sync:state",
        requestId: foundry.utils.randomID(),
        senderId: game.user.id,
        timestamp: Date.now(),
        revision: state.revision,
        payload: { state }
      });
      return;
    }

    if (game.user.isGM) {
      await this._commitAsAuthority(packet);
    }
  }

  async _maybePostChatReceipt(packet, state) {
    const mode = game.settings.get(MODULE_ID, "chatVerbosity");
    if (mode === "none") return;

    const transferOps = new Set(["item:add", "item:move", "coin:delta"]);
    if (mode === "transfers" && !transferOps.has(packet.type)) return;

    const lastLog = state.logs[0];
    if (!lastLog) return;

    await ChatMessage.create({
      content: `<div class="inv-chat-card"><strong>Inventário Incrível</strong><br/>${foundry.utils.escapeHTML(lastLog.text)}</div>`,
      speaker: ChatMessage.getSpeaker({ alias: "Inventário Incrível" }),
      flags: {
        [MODULE_ID]: {
          type: packet.type,
          tabId: packet.tabId,
          requestId: packet.requestId
        }
      }
    });
  }
}