import { BUILTIN_THEMES, COIN_ARCHETYPES, MODULE_ID } from "./sync.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class InventarioIncrivelApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(syncManager, options = {}) {
    super(options);
    this.sync = syncManager;
  }

  static DEFAULT_OPTIONS = {
    id: "inventario-incrivel-window",
    classes: ["inv-incrivel-app"],
    tag: "div",
    window: {
      title: "Inventário Incrível",
      icon: "fa-solid fa-boxes-stacked",
      resizable: true
    },
    position: {
      width: 900,
      height: 620
    }
  };

  static PARTS = {
    main: {
      template: `modules/${MODULE_ID}/templates/inventory.hbs`
    }
  };

  async _prepareContext() {
    const state = this.sync.getState();
    const activeTab = state.tabs.find((t) => t.id === state.activeTabId) ?? state.tabs[0];
    const tabItems = state.items
      .filter((i) => i.tabId === activeTab.id)
      .map((item) => ({
        ...item,
        tags: (item.tags || []).map((tagId) => state.tags.find((t) => t.id === tagId)).filter(Boolean)
      }));

    const totalWeight = tabItems.reduce((sum, i) => sum + (Number(i.weight) || 0) * (Number(i.qty) || 1), 0);
    const isUnlimited = activeTab.weightMode === "unlimited";
    const maxWeight = Number(activeTab.maxWeight) || 1;
    const weightPct = isUnlimited ? 0 : Math.min(100, Math.round((totalWeight / maxWeight) * 100));

    const allThemes = { ...BUILTIN_THEMES, ...(state.customThemes || {}) };
    const themes = Object.values(allThemes).map((t) => ({
      id: t.id,
      name: t.name,
      selected: t.id === state.activeThemeId
    }));

    return {
      state,
      activeTab,
      tabItems,
      totalWeight: Number(totalWeight.toFixed(2)),
      isUnlimited,
      isOverweight: !isUnlimited && totalWeight > maxWeight,
      weightPct,
      themes
    };
  }

  _applyThemeVars(state) {
    const allThemes = { ...BUILTIN_THEMES, ...(state.customThemes || {}) };
    const theme = allThemes[state.activeThemeId] ?? BUILTIN_THEMES.neutral;
    const root = this.element;
    if (!root) return;
    for (const [key, value] of Object.entries(theme.vars || {})) {
      root.style.setProperty(key, value);
    }
  }

  _onRender(context, options) {
    super._onRender(context, options);
    this._applyThemeVars(context.state);

    const el = this.element;
    el.querySelector('[data-action="selectTheme"]')?.addEventListener("change", (ev) => {
      this.sync.dispatch({ type: "theme:select", payload: { themeId: ev.target.value } });
    });

    el.querySelectorAll(".inv-move-select").forEach((sel) => {
      sel.addEventListener("change", (ev) => {
        this.sync.dispatch({
          type: "item:move",
          payload: { itemId: ev.target.dataset.itemId, toTabId: ev.target.value }
        });
      });
    });

    el.querySelectorAll("[data-action]").forEach((btn) => {
      const action = btn.dataset.action;
      if (action === "selectTheme") return;
      btn.addEventListener("click", () => this._handleAction(action, btn.dataset));
    });

    const dropzone = el.querySelector(".inv-dropzone");
    dropzone?.addEventListener("dragover", (ev) => {
      ev.preventDefault();
      dropzone.classList.add("is-dragover");
    });
    dropzone?.addEventListener("dragleave", () => dropzone.classList.remove("is-dragover"));
    dropzone?.addEventListener("drop", async (ev) => {
      ev.preventDefault();
      dropzone.classList.remove("is-dragover");
      const raw = ev.dataTransfer?.getData("text/plain");
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data.type !== "Item" || !data.uuid) return;
      const doc = await fromUuid(data.uuid);
      if (!doc) return;
      const weight =
        Number(doc.system?.weight?.value ?? doc.system?.weight ?? doc.system?.peso ?? 0) || 0;
      await this.sync.dispatch({
        type: "item:add",
        payload: {
          name: doc.name,
          img: doc.img,
          uuid: doc.uuid,
          qty: 1,
          weight
        }
      });
    });
  }

  async _handleAction(action, dataset) {
    const el = this.element;
    switch (action) {
      case "selectTab":
        return this.sync.dispatch({ type: "tab:select", tabId: dataset.tabId });
      case "addTab": {
        const content = `
          <form class="flexcol" style="gap:8px;">
            <label>Nome da aba <input type="text" name="name" value="Carroça / Base" required /></label>
            <label>Modo de carga
              <select name="weightMode">
                <option value="weighted">Por peso</option>
                <option value="unlimited">Sem limite (Bag of Holding)</option>
              </select>
            </label>
            <label>Limite de peso <input type="number" name="maxWeight" value="60" min="0" /></label>
          </form>`;
        new Dialog({
          title: "Nova Aba de Inventário",
          content,
          buttons: {
            ok: {
              label: "Criar",
              callback: (html) => {
                const form = html[0].querySelector("form");
                this.sync.dispatch({
                  type: "tab:add",
                  payload: {
                    name: form.name.value,
                    weightMode: form.weightMode.value,
                    maxWeight: form.maxWeight.value
                  }
                });
              }
            }
          }
        }).render(true);
        return;
      }
      case "toggleWeightMode":
        return this.sync.dispatch({ type: "tab:toggleWeight", tabId: dataset.tabId });
      case "addItem": {
        const name = el.querySelector('input[name="itemName"]')?.value;
        const qty = el.querySelector('input[name="itemQty"]')?.value;
        const weight = el.querySelector('input[name="itemWeight"]')?.value;
        if (!name?.trim()) return;
        await this.sync.dispatch({ type: "item:add", payload: { name, qty, weight } });
        el.querySelector('input[name="itemName"]').value = "";
        return;
      }
      case "qtyDelta":
        return this.sync.dispatch({
          type: "item:qty",
          payload: { itemId: dataset.itemId, delta: Number(dataset.delta) }
        });
      case "addTag": {
        const name = el.querySelector('input[name="newTagName"]')?.value;
        const color = el.querySelector('input[name="newTagColor"]')?.value;
        if (!name?.trim()) return;
        await this.sync.dispatch({ type: "tag:add", payload: { name, color } });
        el.querySelector('input[name="newTagName"]').value = "";
        return;
      }
      case "coinDelta":
        return this.sync.dispatch({
          type: "coin:delta",
          payload: { coinId: dataset.coinId, delta: Number(dataset.delta) }
        });
      case "openCoinModal": {
        const optionsHtml = Object.entries(COIN_ARCHETYPES)
          .map(([k, v]) => `<option value="${k}">${v.label}</option>`)
          .join("");
        const content = `
          <form class="flexcol" style="gap:8px;">
            <label>Arquétipo <select name="archetype">${optionsHtml}</select></label>
            <p class="hint" data-role="hint">${COIN_ARCHETYPES.neutral.hint}</p>
            <label>Nome <input type="text" name="name" value="Crédito" /></label>
            <label>Símbolo <input type="text" name="symbol" value="CR" /></label>
            <label>Quantidade <input type="number" name="amount" value="0" /></label>
            <label>Valor unitário <input type="number" name="value" value="1" step="0.1" /></label>
            <label>Referência / Nota <input type="text" name="note" value="" /></label>
          </form>`;
        const dlg = new Dialog({
          title: "Cadastrar Moeda",
          content,
          buttons: {
            save: {
              label: "Salvar",
              callback: (html) => {
                const f = html[0].querySelector("form");
                this.sync.dispatch({
                  type: "coin:add",
                  payload: {
                    archetype: f.archetype.value,
                    name: f.name.value,
                    symbol: f.symbol.value,
                    amount: f.amount.value,
                    value: f.value.value,
                    note: f.note.value
                  }
                });
              }
            }
          }
        });
        dlg.render(true);
        return;
      }
      case "openThemeModal": {
        const content = `
          <form class="flexcol" style="gap:8px;">
            <label>Nome do tema <input type="text" name="name" value="Sinal Branco / Arca" /></label>
            <label>Fundo <input type="color" name="bg" value="#0f1419" /></label>
            <label>Superfície <input type="color" name="surface" value="#182028" /></label>
            <label>Destaque <input type="color" name="accent" value="#38bdf8" /></label>
          </form>`;
        new Dialog({
          title: "Criar Tema Customizado",
          content,
          buttons: {
            save: {
              label: "Salvar Tema",
              callback: (html) => {
                const f = html[0].querySelector("form");
                this.sync.dispatch({
                  type: "theme:save",
                  payload: {
                    name: f.name.value,
                    vars: {
                      "--inv-bg": f.bg.value,
                      "--inv-surface": f.surface.value,
                      "--inv-surface-2": f.surface.value,
                      "--inv-accent": f.accent.value
                    }
                  }
                });
              }
            }
          }
        }).render(true);
        return;
      }
      case "exportJson": {
        const data = JSON.stringify(this.sync.getState(), null, 2);
        foundry.utils.saveDataToFile(data, "application/json", "inventario-incrivel.json");
        return;
      }
      case "importJson": {
        const content = `<form><textarea name="json" rows="12" style="width:100%;"></textarea></form>`;
        new Dialog({
          title: "Importar JSON",
          content,
          buttons: {
            ok: {
              label: "Importar",
              callback: (html) => {
                const raw = html[0].querySelector("textarea").value;
                const parsed = JSON.parse(raw);
                this.sync.dispatch({ type: "state:import", payload: { state: parsed } });
              }
            }
          }
        }).render(true);
        return;
      }
      case "clearLog":
        return this.sync.dispatch({ type: "log:clear" });
    }
  }
}