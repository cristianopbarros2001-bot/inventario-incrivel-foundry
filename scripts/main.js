import { InventarioIncrivelApp } from "./app.js";
import { createDefaultState, InventorySyncManager, MODULE_ID, SOCKET_CHANNEL } from "./sync.js";

let syncManager = null;
let appInstance = null;

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "state", {
    scope: "world",
    config: false,
    type: Object,
    default: createDefaultState()
  });

  game.settings.register(MODULE_ID, "allowPlayerEdits", {
    name: "Permitir edição sem GM ativo",
    hint: "Se desativado, jogadores enviam operações ao GM ativo via socket.",
    scope: "world",
    config: true,
    type: Boolean,
    default: false
  });

  game.settings.register(MODULE_ID, "chatVerbosity", {
    name: "Recibos no Chat",
    hint: "Controla quais alterações do inventário também aparecem no chat da mesa.",
    scope: "world",
    config: true,
    type: String,
    choices: {
      none: "Desativado",
      transfers: "Apenas transferências e moedas",
      all: "Todas as alterações"
    },
    default: "transfers"
  });

  syncManager = new InventorySyncManager((nextState) => {
    if (appInstance?.rendered) {
      appInstance.render({ force: false });
    }
  });

  game.modules.get(MODULE_ID).api = {
    open: () => {
      appInstance ??= new InventarioIncrivelApp(syncManager);
      appInstance.render(true);
    },
    getState: () => syncManager.getState()
  };
});

Hooks.once("ready", () => {
  game.socket.on(SOCKET_CHANNEL, (packet) => syncManager.handleSocket(packet));
  if (!game.user.isGM) {
    game.socket.emit(SOCKET_CHANNEL, {
      type: "sync:request",
      requestId: foundry.utils.randomID(),
      senderId: game.user.id,
      timestamp: Date.now()
    });
  }
});

// Barra lateral minimizada da esquerda (Scene Controls: regras, criação, formas etc.)
Hooks.on("getSceneControlButtons", (controls) => {
  const target = Array.isArray(controls)
    ? controls.find((c) => c.name === "tokens") ?? controls[0]
    : controls?.tokens ?? Object.values(controls ?? {})[0];

  if (!target) return;

  const tool = {
    name: "inventario-incrivel",
    title: "INV_INCRIVEL.OpenBtn",
    icon: "fa-solid fa-boxes-stacked",
    button: true,
    onClick: () => game.modules.get(MODULE_ID)?.api?.open()
  };

  if (Array.isArray(target.tools)) {
    if (!target.tools.some((t) => t.name === tool.name)) target.tools.push(tool);
  } else if (target.tools && typeof target.tools === "object") {
    target.tools[tool.name] = tool;
  }
});