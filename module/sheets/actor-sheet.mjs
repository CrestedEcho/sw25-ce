import { handleBackgroundDrop } from "../rules/background.mjs";

import { fairyContractModel, fairyEligibility, fairyTamerLevel } from "../rules/fairy-contract.mjs";
import { bindFairyContractUI } from "./fairy-contract-ui.mjs";
import { handleCompanionDrop, renderCompanionSection } from "./companion-ui.mjs";
import { decorateMagicClassHeaders } from "./magic-class-headers.mjs";
import { renderPriestDeityCard } from "./priest-deity.mjs";
import { dispatchItemEffects, applyItemEffectCopies, itemEffectTemplates, currentEffectClock, sourceForItem } from "../rules/item-effect-transfer.mjs";
import { nonCombatFeats } from "../rules/noncombat.mjs";
import {
  onManageActiveEffect,
  prepareActiveEffectCategories,
} from "../helpers/effects.mjs";
import { powerRoll } from "../helpers/powerroll.mjs";
import { openPowerTableDialog } from "../rules/power-table-ui.mjs";
import { mpCost, hpCost } from "../helpers/mpcost.mjs";
import { lootRoll, lootRollBonus, rollPlainLoot } from "../helpers/lootroll.mjs";
import { growthCheck } from "../helpers/growthcheck.mjs";
import { actionRoll } from "../helpers/actionroll.mjs";
import { targetRollDialog } from "../helpers/dialogs.mjs";
import { isSelfCheckRoll } from "../rules/self-check.mjs";
import { resolveTargetTokens, resolveTargetTokensOrWarn } from "../helpers/target-chips.mjs";
import { SW25 } from "../helpers/config.mjs";
import { Util } from "../helpers/utils.mjs";
import { DamageSupporter } from "../helpers/damagesupport.mjs";
import { prepareCe7Context, bindCe7Listeners, handleCe7Drop } from "../ce7/equipcard.mjs";
import { stackPlan } from "../ce7/item-stack.mjs";
import { afterWeaponDamage, annotateAttackCard } from "../rules/combat-ui.mjs";
import { spellCostOptions } from "../rules/spell-ui.mjs";
import { castSpellFlow, postSpellDescription } from "../rules/spell-flow.mjs";
import { postAttackCard, rollWeaponDamage, attackWithWeapon } from "../rules/attack-flow.mjs";
import { weaponRoute } from "../rules/weapon-route.mjs";
import { weaponCardRow, pcWeaponBattle } from "../rules/weapon-battle.mjs";
import { rowData as spellRowData } from "../rules/spell-card.mjs";
import { spellTypeOf, SPELL_TYPES } from "../rules/spell-school.mjs";
import * as RE from "../rules/engine.mjs";
import * as RACE from "../rules/race.mjs";
import { buildClassCard } from "../rules/class-card.mjs";
import { classGivesCheck } from "../rules/class-pick.mjs";
import { skillCheckModel, initiativeModel, bindSkillCheckListeners } from "./skill-check-ui.mjs";
import { bindRestListeners } from "./rest-ui.mjs";
import { addLanguage } from "./language-ui.mjs";
import { deathCheckState, rollDeathCheck } from "../rules/death-check.mjs";
import { sessionContext, bindSessionListeners } from "./session-ui.mjs";
import { gripSwapUpdate } from "../rules/weapon-grip.mjs";
import { prepareCompactContext, bindCompactListeners, decorateSheetFeedback } from "./compact-ui.mjs";
import { SHEET_SCROLL_SELECTORS, captureScroll, restoreScroll, hasScroll } from "./scroll-keep.mjs";

/** Convert embedded Documents to source data before Foundry deep-merges sheet options. */
function plainRenderOptions(value, seen = new WeakMap()) {
  if (!value || typeof value !== "object") return value;
  if (typeof value.toObject === "function" && typeof value.documentName === "string") {
    return plainRenderOptions(value.toObject(), seen);
  }
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) return value;
  if (seen.has(value)) return seen.get(value);
  const copy = Array.isArray(value) ? [] : {};
  seen.set(value, copy);
  for (const [key, child] of Object.entries(value)) copy[key] = plainRenderOptions(child, seen);
  return copy;
}

/**
 * Extend the basic ActorSheet with some very simple modifications
 * @extends {ActorSheet}
 */
export class SW25ActorSheet extends foundry.appv1.sheets.ActorSheet {
  /** @override */
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["sw25", "sheet", "actor"],
      dragDrop: [{ dragSelector: "li.item, .ce7-drag", dropSelector: null }],
      width: 840,
      height: 860,
      // Core V1 saves/restores these before/after replacing the window content.
      scrollY: [...SHEET_SCROLL_SELECTORS],
      tabs: [
        {
          navSelector: ".sheet-tabs",
          contentSelector: ".sheet-body",
          initial: "combat",
        },
      ],
    });
  }

  /** @override */
  get compactLayout() {
    return this.actor?.type === "character" && !this.actor.system?.toFellow &&
      game.user?.getFlag("sw25-ce", "compactPlayerSheet") !== false;
  }

  get equipCardOpen() {
    return game.user?.getFlag("sw25-ce", "equipCardOpen") ?? !this.compactLayout;
  }

  get favoritesOpen() {
    return this.compactLayout && (game.user?.getFlag("sw25-ce", "compactFavoritesOpen") ?? false);
  }

  get template() {
    if (this.compactLayout) return "systems/sw25-ce/templates/actor/actor-character-compact.hbs";
    return `systems/sw25-ce/templates/actor/actor-${this.actor.type}-sheet.hbs`;
  }

  /* -------------------------------------------- */

  /** @override */
  /** @override - v14 debug wrapper so failures are not swallowed */
  constructor(...args) {
    super(...args);
    // ce.4: per-type initial tab (character uses the v2 layout)
    if (this.actor?.type === "npc" && this._tabs?.[0]) this._tabs[0].active = "description";
    if (this.actor?.type === "character" && this.actor.system?.toFellow && this._tabs?.[0])
      this._tabs[0].active = "fellowAction";
    this._sw25Adv = {};
    // Compact player sheet fits an ordinary game window. Keep the legacy card opt-in.
    if (this.compactLayout) {
      this.position.width = 960 + (this.favoritesOpen ? 245 : 0);
      this.position.height = 780;
    }
    if (this.actor?.type === "character" && !this.actor.system?.toFellow && this.equipCardOpen)
      this.position.width = Math.max(this.position.width ?? 0, this.compactLayout ? 1280 + (this.favoritesOpen ? 245 : 0) : 1180);
  }

  /** ce.7: Equipment Card header toggle */
  _getHeaderButtons() {
    const buttons = super._getHeaderButtons();
    if (this.actor?.type === "character") buttons.unshift({
      label: game.i18n.localize("SW25.PowerTable.Open"),
      class: "sw-power-table", icon: "fas fa-table",
      onclick: () => openPowerTableDialog({actor:this.actor}),
    });
    if (this.actor?.type === "character" && !this.actor.system?.toFellow) {
      buttons.unshift({
        label: this.compactLayout ? "Classic layout" : "Compact layout",
        class: "sw-compact-toggle",
        icon: "fas fa-table-columns",
        onclick: async () => {
          const compact = !this.compactLayout;
          await game.user.setFlag("sw25-ce", "compactPlayerSheet", compact);
          if (!compact && this._tabs?.[0]?.active === "skills") this._tabs[0].active = "classes";
          this.setPosition({width: compact ? ((this.equipCardOpen ? 1280 : 960) + (this.favoritesOpen ? 245 : 0)) : (this.equipCardOpen ? 1180 : 840), height: compact ? 780 : 860});
          this.render(false);
        },
      });
      if (this.compactLayout) buttons.unshift({
        label: "Favorites Card",
        class: "sw-favoritescard-toggle",
        icon: this.favoritesOpen ? "fas fa-star" : "far fa-star",
        onclick: async () => {
          const open = !this.favoritesOpen;
          await game.user.setFlag("sw25-ce", "compactFavoritesOpen", open);
          const current = this.position.width ?? 960;
          this.setPosition({width: Math.max(720, current + (open ? 245 : -245))});
          this.render(false);
        },
      });
      buttons.unshift({
        label: game.i18n.localize("SW25.EquipCard.Toggle"),
        class: "sw-equipcard-toggle",
        icon: "fas fa-id-card",
        onclick: async () => {
          const open = !this.equipCardOpen;
          await game.user.setFlag("sw25-ce", "equipCardOpen", open);
          if (open && (this.position.width ?? 0) < (this.compactLayout ? 1280 + (this.favoritesOpen ? 245 : 0) : 1100)) this.setPosition({ width: (this.position.width ?? 840) + 340 });
          this.render(false);
        },
      });
    }
    return buttons;
  }

  /** ce.7: hide the docked card when the window is too narrow */
  _sw25EqcNarrow() {
    const el = this.element?.[0];
    if (!el) return;
    el.classList.toggle("eqc-narrow", (this.position.width ?? el.offsetWidth) < 960);
  }

  setPosition(pos = {}) {
    const r = super.setPosition(pos);
    this._sw25EqcNarrow?.();
    return r;
  }

  async getData(options) {
    try {
      const context = await this._sw25GetData(options);
      context.sw25Theme = game.settings.get("sw25-ce", "sheetTheme") ?? "parchment";
      context.sw25Adv = this._sw25Adv ?? {};
      await prepareCe7Context(this, context);
      if (this.compactLayout) {
        if (context.equipCard) context.equipCard.open = this.equipCardOpen;
        prepareCompactContext(this, context);
      }
      if (this.actor.type === "character") this._sheetFeedbackContext = context;
      return context;
    } catch (err) {
      console.error(`sw25-ce | ${this.constructor.name}.getData failed`, err);
      ui.notifications?.error(`SW2.5: sheet data failed: ${err.message}`);
      throw err;
    }
  }

  /** @override */
  async _render(force, options) {
    try {
      // Foundry's V1 renderer deep-merges application options. A live
      // TokenDocument nested in those options has a read-only _id, so the
      // merge can fail. Preserve document data while leaving this.actor
      // (including synthetic token actors) untouched.
      if (this.options) this.options = plainRenderOptions(this.options);
      const renderOptions = options ? plainRenderOptions(options) : options;
      // Keep every scroll region where it was (field edits re-render the whole sheet).
      const scrollSnap = captureScroll(this.element?.[0]);
      const r = await super._render(force, renderOptions);
      // Mount on the actual replaced sheet, not only a generic render hook.
      const root = this.element?.[0];
      if (this.actor.type === "character" && root) {
        decorateMagicClassHeaders(this.actor, root);
        renderCompanionSection(this, root);
        await renderPriestDeityCard(this, root);
      }
      this._sw25RestoreScroll(scrollSnap);
      globalThis.sw25ApplyTheme?.(this.element?.[0] ?? this.element);
      this._sw25BindDrop(this.element?.[0]);
      this._sw25EqcNarrow();
      return r;
    } catch (err) {
      console.error(`sw25-ce | ${this.constructor.name} render failed`, err);
      ui.notifications?.error(`SW2.5: sheet render failed: ${err.message}`);
      throw err;
    }
  }

  /**
   * Put the scroll regions back after a re-render. Restored once right away and again after
   * the browser has laid out the new content (images, fonts and the Equipment Card can change
   * the height after the first pass, which would clamp an early scrollTop).
   */
  _sw25RestoreScroll(snap) {
    if (!hasScroll(snap)) return;
    const apply = () => restoreScroll(this.element?.[0], snap);
    apply();
    const raf = globalThis.requestAnimationFrame ?? ((fn) => setTimeout(fn, 16));
    raf(() => { apply(); raf(apply); });
  }

  async _sw25GetData(options) {
    // Retrieve the data structure from the base sheet. You can inspect or log
    // the context variable to see the structure, but some key properties for
    // sheets are the actor object, the data object, whether or not it's
    // editable, the items array, and the effects array.
    const context = super.getData();

    // Use a safe clone of the actor data for further operations.
    const actorData = context.data;

    // Add the actor's data to context.data for easier access, as well as flags.
    context.system = actorData.system;
    context.flags = actorData.flags;
    context.isOwner = this.actor.isOwner;

    context.config = CONFIG.SW25;

    // Prepare character data and items.
    if (actorData.type == "character") {
      this._prepareItems(context);
      this._prepareCharacterData(context);
    }

    // Prepare NPC data and items.
    if (actorData.type == "npc") {
      this._prepareItems(context);
      this._prepareNpcData(context);
    }

    // Prepare Monster data and items.
    if (actorData.type == "monster") {
      this._prepareItems(context);
      this._prepareMonsterData(context);
    }

    // Add roll data for TinyMCE editors.
    context.rollData = context.actor.getRollData();

    // ce.21 F1: race appearance text, enriched for the race card (links, inline roll buttons).
    for (const f of ["appearance", "description"]) if (context.raceInfo?.[f]) {
      const TE = foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
      try { context.raceInfo[f] = await TE.enrichHTML(context.raceInfo[f], { secrets: this.actor.isOwner, rollData: context.rollData }); } catch { /* keep raw */ }
    }

    // Prepare active effects
    context.effects = prepareActiveEffectCategories(
      // A generator that returns all effects stored on the actor
      // as well as any items
      this.actor.allApplicableEffects()
    );

    const colorSetting = actorData.system.color
    ? {
        main: {
          bg: Util.hexToRgb(actorData.system.color.main.bg),
          text: Util.hexToRgb(actorData.system.color.main.text)
        },
        sub: {
          bg: Util.hexToRgb(actorData.system.color.sub.bg),
          text: Util.hexToRgb(actorData.system.color.sub.text)
        }
      }
    : {
        main: {
          bg: {r:239, g:230, b:216},
          text: {r:0, g:0, b:0},
        },
        sub: {
          bg: {r:247, g:243, b:232},
          text: {r:0, g:0, b:0},
        }
      }
    context.colorSetting = colorSetting;

    return context;
  }

  /**
   * Organize and classify Items for Character sheets.
   *
   * @param {Object} actorData The actor to prepare.
   *
   * @return {undefined}
   */
  _prepareCharacterData(context) {
    // Handle ability scores.
    for (let [k, v] of Object.entries(context.system.abilities)) {
      v.label = game.i18n.localize(CONFIG.SW25.abilities[k]) ?? k;
    }
  }

  _prepareNpcData(context) {}

  _prepareMonsterData(context) {}

  /**
   * Organize and classify Items for Character sheets.
   *
   * @param {Object} actorData The actor to prepare.
   *
   * @return {undefined}
   */
  _prepareItems(context) {
    // Initialize containers.
    const skills = [];
    const checks = [];
    const battlechecks = [];
    const resources = [];
    const weapons = [];
    const battleweapons = [];
    const armors = [];
    const battlearmors = [];
    const accessories = [];
    const battleaccessories = [];
    const gear = [];
    const combatabilities = [];
    const enhancearts = [];
    const magicalsongs = [];
    const ridingtricks = [];
    const alchemytechs = [];
    const phaseareas = [];
    const tactics = [];
    const infusion = [];
    const barbarousskill = [];
    const essenceweave = [];
    const otherfeature = [];
    const raceabilities = [];
    const languages = [];
    const spells = [];
    const sorcerer = [];
    const conjurer = [];
    const wizard = [];
    const priest = [];
    const magitech = [];
    const fairy = [];
    const druid = [];
    const daemon = [];
    const abyssal = [];
    const bibliomancer = [];
    const otherSpells = []; // F7: spells with no known school still show on the Magic tab
    const monsterabilities = [];
    const actions = [];
    const actionsf17 = [];
    const actionsf16 = [];
    const actionsf38 = [];
    const actionsf35 = [];
    const actionsf59 = [];
    const actionsf54 = [];
    const actionsf610 = [];
    const actionsf63 = [];
    const actionsd18 = [];
    const actionsd28 = [];
    const actionsd49 = [];
    const actionsd610 = [];
    const notes = [];
    const materials = {
      red: { b: [], a: [], s: [], ss: [] },
      green: { b: [], a: [], s: [], ss: [] },
      black: { b: [], a: [], s: [], ss: [] },
      white: { b: [], a: [], s: [], ss: [] },
      gold: { b: [], a: [], s: [], ss: [] },
    };
    const lifelines = [];
    const tacspowers = [];
    const magitechrs = [];
    const abyssexs = [];
    const otherfeatureresources = [];
    let materialshow = {
      all: false,
      red: false,
      green: false,
      black: false,
      white: false,
      gold: false,
    };
    let contentItem = {
      vitRes: null,
      mndRes: null,
      monRes: null,
      monAtk: null,
    };
    const bookmarks = [];

    // Iterate through items, allocating to containers
    for (let i of context.items) {
      i.img = i.img || Item.DEFAULT_ICON;
      // Append to skill.
      if (i.type === "skill") {
        skills.push(i);
      }
      // Append to check & battlecheck.
      if (i.type === "check") {
        checks.push(i);
        if (i.system.showbtcheck === true) {
          battlechecks.push(i);
        }
        if (i.name === game.i18n.localize("SW25.Config.ResVit")){
          contentItem.vitRes = i;
        } else if (i.name === game.i18n.localize("SW25.Config.ResMnd")){
          contentItem.mndRes = i;
        }
      }
      // Append to resource.
      if (i.type === "resource") {
        if (
          i.system?.resource?.type == null ||
          i.system?.resource?.type == "none" ||
          !i.system?.resource?.isNotBattle
        ) {
          resources.push(i);
        }

        if (i.system?.resource?.type == "note") {
          notes.push(i);
        } else if (i.system?.resource?.type == "material") {
          let materialtype = i.system?.resource?.materialtype;
          let materialrank = i.system?.resource?.materialrank;
          materials[materialtype][materialrank].push(i);
          materialshow.all = true;
          materialshow[materialtype] = true;
        } else if (i.system?.resource?.type == "lifeline") {
          lifelines.push(i);
        } else if (i.system?.resource?.type == "tacspower") {
          tacspowers.push(i);
        } else if (i.system?.resource?.type == "magitech") {
          magitechrs.push(i);
        } else if (i.system?.resource?.type == "abyssex") {
          abyssexs.push(i);
        } else if (i.system?.resource?.type == "otherfeature") {
          otherfeatureresources.push(i);
        }
      }
      // Append to weapon.
      else if (i.type === "weapon") {
        weapons.push(i);
        if (i.system.equip === true) {
          battleweapons.push(i);
        }
      }
      // Append to armor.
      else if (i.type === "armor") {
        armors.push(i);
        if (i.system.equip === true) {
          battlearmors.push(i);
        }
      }
      // Append to accessory.
      else if (i.type === "accessory") {
        accessories.push(i);
        if (i.system.equip === true) {
          battleaccessories.push(i);
        }
      }
      // Append to gear.
      else if (i.type === "item" || i.type === "consumable") {
        gear.push(i);
      }

      // Append to combatability.
      else if (i.type === "combatability") {
        combatabilities.push(i);
      }

      // Append to enhancearts.
      else if (i.type === "enhancearts") {
        enhancearts.push(i);
      }

      // Append to magicalsong.
      else if (i.type === "magicalsong") {
        magicalsongs.push(i);
      }

      // Append to ridingtrick.
      else if (i.type === "ridingtrick") {
        ridingtricks.push(i);
      }

      // Append to alchemytech.
      else if (i.type === "alchemytech") {
        alchemytechs.push(i);
      }

      // Append to phasearea.
      else if (i.type === "phasearea") {
        phaseareas.push(i);
      }

      // Append to tactics.
      else if (i.type === "tactics") {
        tactics.push(i);
      }

      // Append to infusion.
      else if (i.type === "infusion") {
        infusion.push(i);
      }

      // Append to barbarousskill.
      else if (i.type === "barbarousskill") {
        barbarousskill.push(i);
      }

      // Append to essenceweave.
      else if (i.type === "essenceweave") {
        essenceweave.push(i);
      }

      // Append to otherfeeature.
      else if (i.type === "otherfeature") {
        otherfeature.push(i);
      }

      // Append to raceability.
      else if (i.type === "raceability") {
        raceabilities.push(i);
      }

      // Append to languages.
      else if (i.type === "language") {
        languages.push(i);
      }

      // Append to spells.
      else if (i.type === "spell") {
        spells.push(i);
        const spellType = spellTypeOf(i); // compendium spells carry only flags.school
        if (spellType === "sorcerer") {
          sorcerer.push(i);
        }
        if (spellType === "conjurer") {
          conjurer.push(i);
        }
        if (spellType === "wizard") {
          wizard.push(i);
        }
        if (spellType === "priest") {
          priest.push(i);
        }
        if (spellType === "magitech") {
          magitech.push(i);
        }
        if (spellType === "fairy") {
          fairy.push(i);
        }
        if (spellType === "druid") {
          druid.push(i);
        }
        if (spellType === "daemon") {
          daemon.push(i);
        }
        if (spellType === "abyssal") {
          abyssal.push(i);
        }        
        if (spellType === "bibliomancer") {
          bibliomancer.push(i);
        }
        if (!SPELL_TYPES.includes(spellType)) otherSpells.push(i);
      }

      // Append to monsterability.
      else if (i.type === "monsterability") {
        monsterabilities.push(i);
        if (i.name === game.i18n.localize("SW25.Config.MonRes")) {
          contentItem.monRes = i;
        }
        if (
          contentItem.monAtk == null &&
          i.system.label1 == game.i18n.localize("SW25.Config.MonHit") &&
          i.system.label2 == game.i18n.localize("SW25.Config.MonDmg") &&
          i.system.label3 == game.i18n.localize("SW25.Config.MonDge") 
        ) {
          contentItem.monAtk = i;
        }
      }

      // Append to action.
      else if (i.type === "action") {
        actions.push(i);
        if (i.system.actiondice == "f1") {
          if (i.system.actionresult == "7") {
            actionsf17.push(i);
          }
          if (i.system.actionresult == "6") {
            actionsf16.push(i);
          }
        }
        if (i.system.actiondice == "f3") {
          if (i.system.actionresult == "8") {
            actionsf38.push(i);
          }
          if (i.system.actionresult == "5") {
            actionsf35.push(i);
          }
        }
        if (i.system.actiondice == "f5") {
          if (i.system.actionresult == "9") {
            actionsf59.push(i);
          }
          if (i.system.actionresult == "4") {
            actionsf54.push(i);
          }
        }
        if (i.system.actiondice == "f6") {
          if (i.system.actionresult == "10") {
            actionsf610.push(i);
          }
          if (i.system.actionresult == "3") {
            actionsf63.push(i);
          }
        }
        if (i.system.actiondice == "d1") {
          if (i.system.actionresult == "8") {
            actionsd18.push(i);
          }
        }
        if (i.system.actiondice == "d2") {
          if (i.system.actionresult == "8") {
            actionsd28.push(i);
          }
        }
        if (i.system.actiondice == "d4") {
          if (i.system.actionresult == "9") {
            actionsd49.push(i);
          }
        }
        if (i.system.actiondice == "d6") {
          if (i.system.actionresult == "10") {
            actionsd610.push(i);
          }
        }
      }

      // Append to bookmarks.
      if (i.system.bookmark) {
        bookmarks.push(i);
      }

    }

    let eashow = true;
    if (enhancearts.length == 0) {
      eashow = false;
    } else eashow = true;

    let msshow = true;
    if (magicalsongs.length == 0) {
      msshow = false;
    } else msshow = true;

    let rtshow = true;
    if (ridingtricks.length == 0) {
      rtshow = false;
    } else rtshow = true;

    let atshow = true;
    if (alchemytechs.length == 0) {
      atshow = false;
    } else atshow = true;

    let pashow = true;
    if (phaseareas.length == 0) {
      pashow = false;
    } else pashow = true;

    let tcshow = true;
    if (tactics.length == 0) {
      tcshow = false;
    } else tcshow = true;

    let ifshow = true;
    if (infusion.length == 0) {
      ifshow = false;
    } else ifshow = true;

    let bsshow = true;
    if (barbarousskill.length == 0) {
      bsshow = false;
    } else bsshow = true;

    let ewshow = true;
    if (essenceweave.length == 0) {
      ewshow = false;
    } else ewshow = true;

    // ce.21: a section the character's classes let them pick from stays visible even while empty (drop target).
    const allowed = RE.allowedAbilityTypes(this.actor.items);
    eashow ||= allowed.has("enhancearts"); msshow ||= allowed.has("magicalsong"); rtshow ||= allowed.has("ridingtrick");
    atshow ||= allowed.has("alchemytech"); pashow ||= allowed.has("phasearea"); tcshow ||= allowed.has("tactics");
    ifshow ||= allowed.has("infusion"); bsshow ||= allowed.has("barbarousskill"); ewshow ||= allowed.has("essenceweave");

    let ofshow = true;
    if (otherfeature.length == 0) {
      ofshow = false;
    } else ofshow = true;

    let scshow = true;
    if (sorcerer.length == 0) {
      scshow = false;
    } else scshow = true;

    let cnshow = true;
    if (conjurer.length == 0) {
      cnshow = false;
    } else cnshow = true;

    let wzshow = true;
    if (wizard.length == 0) {
      wzshow = false;
    } else wzshow = true;

    let prshow = true;
    if (priest.length == 0) {
      prshow = false;
    } else prshow = true;

    let mtshow = true;
    if (magitech.length == 0) {
      mtshow = false;
    } else mtshow = true;

    let frshow = true;
    if (fairy.length == 0 && !fairyTamerLevel(this.actor)) {
      frshow = false;
    } else frshow = true;

    let drshow = true;
    if (druid.length == 0) {
      drshow = false;
    } else drshow = true;

    let dmshow = true;
    if (daemon.length == 0) {
      dmshow = false;
    } else dmshow = true;

    let abshow = true;
    if (abyssal.length == 0) {
      abshow = false;
    } else abshow = true;

    let bmshow = true;
    if (bibliomancer.length == 0) {
      bmshow = false;
    } else bmshow = true;

    const typeOrder = CONFIG.SW25.itemTypeList.map(e => e.type);

    const sortedBookmarks = bookmarks.sort((a, b) => {
      const ai = typeOrder.indexOf(a.type);
      const bi = typeOrder.indexOf(b.type);

      const aOrder = ai === -1 ? Infinity : ai;
      const bOrder = bi === -1 ? Infinity : bi;

      if (aOrder !== bOrder) return aOrder - bOrder;
      return a.name.localeCompare(b.name, "ja");
    });

    
    // Assign and return
    context.skills = skills;
    const dodgeSelection = context.system?.dodgeskill ?? "";
    context.dodgeSkills = skills.filter(i=>Number(i.system?.skilllevel)>0 && classGivesCheck(i,"evasion"))
      .map(i=>({name:i.name,label:i.name}));
    // Keep existing unsupported values visible, rather than silently replacing a legacy/homebrew choice.
    if (dodgeSelection && dodgeSelection !== "-" && !context.dodgeSkills.some(i=>i.name===dodgeSelection))
      context.dodgeSkills.push({name:dodgeSelection,label:`${dodgeSelection} (legacy/homebrew)`});
    context.checks = checks;
    // sw25-ce: Classes card (Classes & Feats tab): die-button cells with breakdown tooltips.
    context.classCard = buildClassCard({ system: context.system, skills, checks, localize: (k) => game.i18n.localize(k) });
    context.battlechecks = battlechecks;
    context.resources = resources;
    context.weapons = weapons;
    context.battleweapons = battleweapons;
    // sw25-ce: Combat-tab Weapons list cards (all weapons; equipped first, unequipped dimmed)
    context.weaponCards = [...weapons].sort((a, b) => Number(!!b.system.equip) - Number(!!a.system.equip))
      .map((w) => weaponCardRow(w, w.system._battle ?? pcWeaponBattle(w.system, this.actor.system), { description: w.system.description ?? "", dedicated: !!w.system.dedicated,
        gripLabel: (u) => (u && game.i18n.has?.(`SW25.Item.Weapon.${u}`) ? game.i18n.localize(`SW25.Item.Weapon.${u}`) : String(u ?? "")) }));
    context.armors = armors;
    context.battlearmors = battlearmors;
    context.accessories = accessories;
    context.battleaccessories = battleaccessories;
    context.gear = gear;
    context.combatabilities = combatabilities;
    context.nonCombatFeats = nonCombatFeats(combatabilities);
    context.enhancearts = enhancearts;
    context.eashow = eashow;
    context.magicalsongs = magicalsongs;
    context.msshow = msshow;
    context.ridingtricks = ridingtricks;
    context.rtshow = rtshow;
    context.alchemytechs = alchemytechs;
    context.atshow = atshow;
    context.phaseareas = phaseareas;
    context.pashow = pashow;
    context.tactics = tactics;
    context.tcshow = tcshow;
    context.infusion = infusion;
    context.ifshow = ifshow;
    context.barbarousskill = barbarousskill;
    context.bsshow = bsshow;
    context.essenceweave = essenceweave;
    context.ewshow = ewshow;
    context.otherfeature = otherfeature;
    context.ofshow = ofshow;
    context.raceabilities = raceabilities;
    context.languages = languages;
    context.spells = spells;
    context.sorcerer = sorcerer;
    context.scshow = scshow;
    context.conjurer = conjurer;
    context.cnshow = cnshow;
    context.wizard = wizard;
    context.wzshow = wzshow;
    context.priest = priest;
    context.prshow = prshow;
    context.magitech = magitech;
    context.mtshow = mtshow;
    context.fairy = fairy;
    context.fairyContract = fairyContractModel(this.actor,{worldTime:game.time?.worldTime??null});
    context.fairyRows = fairy.map(item => ({item, row:spellRowData(item), gate:fairyEligibility(this.actor,item), canOverride:game.user?.isGM===true}));
    context.frshow = frshow;
    context.druid = druid;
    context.drshow = drshow;
    context.daemon = daemon;
    context.dmshow = dmshow;
    context.abyssal = abyssal;
    context.abshow = abshow;
    context.bibliomancer = bibliomancer;
    context.otherSpells = otherSpells;
    // ce.21 F1: race item (text notes) and creation dice (players roll them; never auto-rolled).
    const raceItem = this.actor.items.find((i) => i.type === "race");
    const backgroundItem=this.actor.items.find(i=>i.type==="background");
    context.backgroundInfo=backgroundItem?{id:backgroundItem.id,name:backgroundItem.system.title||backgroundItem.name,img:backgroundItem.img,source:backgroundItem.system.source,referenceOnly:backgroundItem.flags?.["sw25-ce"]?.backgroundReferenceOnly===true}:null;
    context.deathCheck = deathCheckState(this.actor);
    context.raceInfo = raceItem ? { id: raceItem.id, name: raceItem.name, img: raceItem.img, languages: raceItem.system.languages ?? "", restricted: raceItem.system.restricted ?? "",
      portraits: RACE.racePortraits(raceItem.system), appearance: String(raceItem.system.appearance ?? "").trim(), description: String(raceItem.system.description ?? "").trim() } : null;   // enriched in getData
    if (context.raceInfo) context.raceInfo.hasAppearance = !!(context.raceInfo.appearance || context.raceInfo.portraits.length);
    context.raceDice = RACE.ABIL_KEYS.some((k) => RACE.diceFormula(this.actor.system.abilities?.[k]?.dice));
    context.bmshow = bmshow;
    context.monsterabilities = monsterabilities;
    context.actions = actions;
    context.actionsf17 = actionsf17;
    context.actionsf16 = actionsf16;
    context.actionsf38 = actionsf38;
    context.actionsf35 = actionsf35;
    context.actionsf59 = actionsf59;
    context.actionsf54 = actionsf54;
    context.actionsf610 = actionsf610;
    context.actionsf63 = actionsf63;
    context.actionsd18 = actionsd18;
    context.actionsd28 = actionsd28;
    context.actionsd49 = actionsd49;
    context.actionsd610 = actionsd610;
    context.notes = notes;
    context.materials = materials;
    context.lifelines = lifelines;
    context.tacspowers = tacspowers;
    context.magitechrs = magitechrs;
    context.abyssexs = abyssexs;
    context.otherfeatureresources = otherfeatureresources;
    context.noteshow = notes.length > 0;
    context.materialshow = materialshow;
    context.lifelineshow = lifelines.length > 0;
    context.tacspowershow = tacspowers.length > 0;
    context.magitechrshow = magitechrs.length > 0;
    context.abyssexshow = abyssexs.length > 0;
    context.otherfeaturershow = otherfeatureresources.length > 0;
    context.contentItem = contentItem;
    context.bookmarks = sortedBookmarks;
    // ce.23: Skill Checks (Classes tab) + Initiative button. Check items stay reachable in the "Custom" list.
    if (this.actor.type === "character") {
      try { context.skillChecks = skillCheckModel(this.actor); } catch (e) { console.warn("sw25 | skill checks", e); context.skillChecks = null; }
      try { context.initiativeInfo = initiativeModel(this.actor); } catch (e) { console.warn("sw25 | initiative", e); context.initiativeInfo = null; }
      context.checkItems = checks;
      context.lootRollBonus = lootRollBonus(this.actor.system);
      // ce.25: modifier "why" notes, Session Notes tab
      context.modWhy = this.actor.flags?.["sw25-ce"]?.modWhy ?? {};
      try { context.sessions = sessionContext(this); } catch (e) { console.warn("sw25 | sessions", e); context.sessions = null; }
    }
  }

  /* -------------------------------------------- */

  /** @override */
  activateListeners(html) {
    RACE.hideMissingPortraits(html);
    super.activateListeners(html);
    bindCe7Listeners(this, html);
    if (this.compactLayout) bindCompactListeners(this, html);
    if (this.actor.type === "character") decorateSheetFeedback(this, html);

    // ce.4: remember open/closed state of collapsible "Advanced" sections across re-renders
    html.find("details[data-sw25-adv]").on("toggle", (ev) => {
      this._sw25Adv[ev.currentTarget.dataset.sw25Adv] = ev.currentTarget.open;
    });

    // Render the item sheet for viewing/editing prior to the editable check.
    html.on("click", ".item-edit", (ev) => {
      const li = $(ev.currentTarget).parents(".item");
      const item = this.actor.items.get(li.data("itemId"));
      item.sheet.render(true);
    });

    // Open item details
    html.find(".item-label:not(.skill-open)").click(this._showItemDetails.bind(this));

    // Classes & Feats tab: clicking a class (skill item) row or its name opens the skill item sheet,
    // like other item rows. Rollable cells, inputs, controls and the expanded details keep their own behaviour.
    // Shift+click on the name still toggles the inline details.
    html.on("click", ".sw25-class-row", (ev) => {
      if (ev.target.closest(".rollable, .powerrollable, input, select, textarea, a, .item-controls, .item-description, .small-checkitem")) return;
      const row = ev.currentTarget;
      if (ev.shiftKey && ev.target.closest(".skill-open")) { ev.preventDefault(); return this._showItemDetails({ preventDefault() {}, currentTarget: row.querySelector(".skill-open") }); }
      ev.preventDefault();
      this.actor.items.get(row.dataset.itemId)?.sheet.render(true);
    });
    html.find(".spelllist-label").click(this._showSpellList.bind(this));
    html.find(".spell-label").click(this._showSpellDetails.bind(this));
    // Spell rows: name -> description in chat (no MP), Cast -> cast window. Toggle shows the description inline.
    html.on("click", ".sw25-spell-name", (ev) => { ev.preventDefault(); const it = this.actor.items.get(ev.currentTarget.closest("[data-item-id]")?.dataset.itemId); if (it) postSpellDescription(this.actor, it); });
    html.on("click", ".sw25-spell-cast", (ev) => { ev.preventDefault(); const it = this.actor.items.get(ev.currentTarget.closest("[data-item-id]")?.dataset.itemId); if (it) castSpellFlow(this.actor, it); });
    // Weapons list cards: Roll Accuracy -> attack card, Roll Damage -> damage card, for THIS weapon (by item id).
    html.on("click", ".sw25-wpn-acc, .sw25-wpn-dmg", (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const it = this.actor.items.get(ev.currentTarget.closest("[data-item-id]")?.dataset.itemId);
      if (it) attackWithWeapon(this.actor, it, ev.currentTarget.classList.contains("sw25-wpn-dmg") ? "damage" : "attack");
    });
    html.on("click", ".sw25-spell-more", (ev) => { ev.preventDefault(); $(ev.currentTarget).closest(".spell").find(".spell-description").slideToggle(); });
    html.find(".action-label").click(this._showActionDetails.bind(this));

    // -------------------------------------------------------------
    // Everything below here is only needed if the sheet is editable
    if (!this.isEditable) return;
    // ce.23: Skill Checks rows, situational ± and the Initiative button (click only; never auto-rolls)
    bindSkillCheckListeners(this, html);
    // ce.25: Sleep 3h / 6h, Soulscars +/-, Session Notes tab, 1H/2H stance switch, quick-feat "more" link
    if (this.actor.type === "character") {
      bindRestListeners(this, html);
      html.on("click", ".sw25-plain-loot", (ev) => { ev.preventDefault(); return rollPlainLoot(this.actor); });
      html.on("click", ".sw-death-check", (ev) => { ev.preventDefault(); rollDeathCheck(this.actor); });
      bindSessionListeners(this, html);
      html.on("click", ".sw-stance-opt", (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        const it = this.actor.items.get(ev.currentTarget.closest("[data-item-id]")?.dataset.itemId);
        const up = it ? gripSwapUpdate(it._source?.system ?? it.system, ev.currentTarget.dataset.usage) : null;
        if (up) it.update(up);
      });
      html.on("click", ".sw-goto-tab", (ev) => { ev.preventDefault(); ev.stopPropagation(); this._tabs?.[0]?.activate?.(ev.currentTarget.dataset.tab); });
    }

    // ce.21 F1: creation rolls are always player-initiated; each posts to chat and fills its A-F score.
    html.on("click", ".sw-abroll", (ev) => { ev.preventDefault(); ev.stopPropagation(); RACE.rollAbilityScore(this.actor, ev.currentTarget.dataset.ab); });
    html.on("click", ".sw-abroll-all", (ev) => { ev.preventDefault(); ev.stopPropagation(); RACE.rollAllScores(this.actor); });

    // Add Inventory Item
    html.on("click", ".item-create", this._onItemCreate.bind(this));

    // Delete Inventory Item
    html.on("click", ".item-delete", (ev) => {
      const li = $(ev.currentTarget).parents(".item");
      const item = this.actor.items.get(li.data("itemId"));
      item.delete();
      li.slideUp(200, () => this.render(false));
    });

    // Active Effect management
    html.on("click", ".effect-control", (ev) => {
      const row = ev.currentTarget.closest("li");
      const document =
        row.dataset.parentId === this.actor.id
          ? this.actor
          : this.actor.items.get(row.dataset.parentId);
      onManageActiveEffect(ev, document);
    });

    // exec Item Macro.
    html.on("click", ".execitemmacro", this._onItemMacro.bind(this));
    
    // Rollable abilities.
    html.on("click", ".rollable", this._onRoll.bind(this));

    // Rollable abilities for Power Roll.
    html.on("click", ".powerrollable", this._onPowerRoll.bind(this));

    // Roll request
    html.on("click", ".rollreq", this._onRollRequest.bind(this));

    // Apply effect.
    html.on("click", ".applyeffect", this._onApplyEffect.bind(this));

    // Mp cost.
    html.on("click", ".mpcost", this._onMpCost.bind(this));

    // Hp cost.
    html.on("click", ".hpcost", this._onHpCost.bind(this));

    // Resource cost.
    html.on("click", ".resourcecost", this._onResourceCost.bind(this));

    // Loot roll.
    html.on("click", ".lootrollable", this._onLootRoll.bind(this));

    // use Phasearea.
    html.on("click", ".usephasearea", this._onUsePhasearea.bind(this));

    // Lifeline add.
    html.on("click", ".lifelineadd", this._onLifelineAdd.bind(this));

    // Lifeline reset.
    html.on("click", ".lifelinereset", this._onLifelineReset.bind(this));

    // Material card cost.
    html.on("click", ".materialcardcost", this._onMaterialcardCost.bind(this));

    // Notes get.
    html.on("click", ".notesget", this._onNotesGet.bind(this));

    // Notes cost.
    html.on("click", ".notescost", this._onNotesCost.bind(this));

    // Notes add cost.
    html.on("click", ".notesaddget", this._onNotesAddGet.bind(this));

    // Notes reset.
    html.on("click", ".notesreset", this._onNotesReset.bind(this));

    // Tacspower get.
    html.on("click", ".tacspowerget", this._onTacspowerGet.bind(this));

    // Tacspower cost.
    html.on("click", ".tacspowercost", this._onTacspowerCost.bind(this));

    // Tacspower reset.
    html.on("click", ".tacspowerreset", this._onTacspowerReset.bind(this));

    // Popularity roll.
    html.on("click", ".popularityrollable", this._onPopularityRoll.bind(this));

    // Preemptive roll.
    html.on("click", ".preemptiverollable", this._onPreEmptiveRoll.bind(this));

    // Change Permission.
    html.on("click", ".changepermission", this._onChangePermission.bind(this));

    // Change Permission.
    html.on("click", ".changebookmark", this._onChangeBookmark.bind(this));

    // bookmark-scroll
    const outer = html.find("#bookmark-outer")[0];
    const inner = html.find("#bookmark-inner")[0];
    let currentOffset = 0;
    const scrollAmount = 116;

    html.find(".scroll-button.left").on("click", () => {
      currentOffset = Math.min(currentOffset + scrollAmount, 0); // 左限界
      inner.style.transform = `translateX(${currentOffset}px)`;
    });

    html.find(".scroll-button.right").on("click", () => {
      const maxOffset = -(inner.scrollWidth - outer.clientWidth);
      currentOffset = Math.max(currentOffset - scrollAmount, maxOffset); // 右限界
      inner.style.transform = `translateX(${currentOffset}px)`;
    });

    // Drag events for macros.
    if (this.actor.isOwner) {
      let handler = (ev) => this._onDragStart(ev);
      // ce.15: feat rows/slots and belt items are divs, so they need the explicit hook too.
      html.find("li.item, .ce7-drag").each((i, li) => {
        if (li.classList.contains("inventory-header")) return;
        li.setAttribute("draggable", true);
        li.addEventListener("dragstart", handler, false);
      });
    }

    // Change Input Area
    html.on("change", ".qt-change", this._changeQuantity.bind(this));
    html.on("change", ".sl-change", this._changeSkillLevel.bind(this));
    html.on("change", ".sc-change", this._changeSkillMod.bind(this));
    html.on("change", ".cm-change", this._changeCheckMod.bind(this));
    html.on("change", ".cm1-change", this._changeCheckMod1.bind(this));
    html.on("change", ".cm2-change", this._changeCheckMod2.bind(this));
    html.on("change", ".cm3-change", this._changeCheckMod3.bind(this));
    html.on("change", ".pm-change", this._changePowerMod.bind(this));
    html.on("change", ".eq-change", this._changeEquip.bind(this));
    html.on("change", ".rd-change", this._changeReading.bind(this));
    html.on("change", ".cv-change", this._changeConversation.bind(this));

    // Change Button
    html.find(".adjustment-button").click(this._onAdjustmentButton.bind(this));
    html.find(".quantity-button").click(this._onQuantityButton.bind(this));
    html.find(".changesl-button").click(this._onSkilllevelButton.bind(this));
    html.find(".checkmod-button").click(this._onCheckmodButton.bind(this));
    html.find(".roll-ability-check").click(this._onGrowthCheck.bind(this));
    html.find(".roll-actiontable").click(this._onActionTable.bind(this));

    // Drag action item to table
    html.find(`.actiontable`).on("drop", this._onActionTableDrag.bind(this));

    // The active contract changes only through an explicit sunrise renewal.
    bindFairyContractUI(this, html);

    const dropArea = html.find(".bookmark-drop-area");
    if (dropArea.length > 0) {
      dropArea.on("drop", this._onBookmarkDrop.bind(this));
    }
  }

  /**
   * Handle creating a new Owned Item for the actor using initial data defined in the HTML dataset
   * @param {Event} event   The originating click event
   * @private
   */
  async _onItemCreate(event) {
    event.preventDefault();
    const header = event.currentTarget;
    // Get the type of item to create.
    const type = header.dataset.type;
    // Languages need a name and a mode of proficiency rather than a placeholder.
    if (type === "language" && this.actor.type === "character") return addLanguage(this.actor);
    // Grab any data associated with this control.
    const data = foundry.utils.duplicate(header.dataset);
    // Initialize a default name.
    const name = game.i18n.format("DOCUMENT.New", {
      type: game.i18n.localize(`TYPES.Item.${type}`),
    });
    // Prepare the item object.
    const itemData = {
      name: name,
      type: type,
      system: data,
    };
    // Remove the type from the dataset since it's in the itemData.type prop.
    delete itemData.system["type"];

    // Finally, create the item!
    return await Item.create(itemData, { parent: this.actor });
  }

  /**
   * Handle clickable rolls.
   * @param {Event} event   The originating click event
   * @private
   */
  async _onItemMacro(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const itemId =
      dataset.itemid ??
      event.currentTarget.closest("[data-item-id]")?.dataset.itemId ??
      null;
      
    // Handle item macro.
    const item = this.actor.items.get(itemId);
    if (!item) return;
    item.executeMacro(event);
  }

  /**
   * Handle clickable rolls.
   * @param {Event} event   The originating click event
   * @private
   */
  /** Weapons list buttons (not the tiles, not the item image): route a character's weapon to the attack flow. */
  _sw25WeaponRoute(event, kind) {
    const ds = event.currentTarget?.dataset ?? {};
    if (event.shiftKey || ds.needweapon !== undefined || ds.rollType) return null;
    const id = event.currentTarget?.closest?.("[data-item-id]")?.dataset?.itemId;
    const item = id ? this.actor.items.get(id) : null;
    const route = weaponRoute(this.actor, item, kind);
    if (!route) return null;
    event.preventDefault();
    return attackWithWeapon(this.actor, item, route);
  }
  async _onRoll(event) {
    if (event.currentTarget?.dataset?.needweapon !== undefined && !this.actor.system.itemname) {
      ui.notifications.warn(game.i18n.localize("SW25.V2.NeedWeapon"));
      return;
    }
    // sw25-ce: Accuracy tile posts the attack card (Accuracy / Evasion / Damage). Shift-click = old direct roll.
    if (event.currentTarget?.dataset?.needweapon !== undefined && !event.shiftKey) { event.preventDefault(); return postAttackCard(this.actor); }
    // sw25-ce: Weapons list Check button -> attack card for that weapon. Shift-click = old direct roll.
    { const r = this._sw25WeaponRoute(event, "check"); if (r) return r; }
    const element = event.currentTarget;
    const dataset = element.dataset;
    // Willpower / Fortitude / Evasion: roll for this sheet's actor, no target picker.
    if (isSelfCheckRoll({ dataset })) return void (await this._onRollExec(event));
    const targetTokens = new Set(resolveTargetTokens());
    if (dataset.apply == "-" || !dataset.apply || targetTokens.size === 0) {
      await this._onRollExec(event);
      return;
    } else {
      let label = dataset.label ? `${dataset.label}` : "";
      const targetRoll = await targetRollDialog(targetTokens, label);
      if (targetRoll == "cancel") {
        return;
      } else if (targetRoll == "once") {
        await this._onRollExec(event, targetTokens);
        return;
      } else if (targetRoll == "individual") {
        let chatMessageId = [];
        for (const [index, token] of Array.from(targetTokens).entries()) {
          const targetToken = new Set([token]);
          await this._onRollExec(event, targetToken).then((result) => {
            chatMessageId.push(result.chatMessageId);
          });
        }

        // rendar apply all message
        const speaker = ChatMessage.getSpeaker({ actor: this.actor });
        const checktype = dataset.checktype ? dataset.checktype.split(",") : "";
        let chatData = {
          speaker: speaker,
          flavor: `${label} - <b>${game.i18n.localize("SW25.Applyall")}</b>`,
        };
        chatData.flags = {
          sw25: {
            targetMessage: chatMessageId,
          },
        };
        chatData.content = await foundry.applications.handlebars.renderTemplate(
          "systems/sw25-ce/templates/roll/roll-applyall.hbs",
          {
            apply: dataset.apply,
            checktype: checktype,
          }
        );

        ChatMessage.create(chatData);
        return;
      }
    }

    await this._onRollExec(event);
  }
  async _onRollExec(event, targetTokens) {
    try {
      const needweapon = event.currentTarget?.dataset?.needweapon !== undefined;
      const res = await this._sw25OnRollExec(event, targetTokens);
      if (needweapon) await annotateAttackCard(this.actor, res?.chatMessageId, "hit");
      return res;
    }
    catch (err) { console.error("sw25-ce | roll failed", err); ui.notifications.error(`SW2.5: roll failed: ${err.message}`); }
  }
  async _sw25OnRollExec(event, targetTokens) {
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const itemId =
      dataset.itemid ??
      event.currentTarget.closest("[data-item-id]")?.dataset.itemId ??
      null;
      
    // Handle item rolls.
    if (dataset.rollType) {
      if (dataset.rollType == "item") {
        const itemId = element.closest(".item, [data-item-id]")?.dataset.itemId;
        const item = this.actor.items.get(itemId);
        if (item) return item.roll();
      }
    }

    // Handle rolls that supply the formula directly.
    if (dataset.roll) {
      const rollData = this.actor.getRollData();
      const checktype = dataset.checktype ? dataset.checktype.split(",") : "";

      let roll = new Roll(dataset.roll, rollData);
      await roll.evaluate();

      let label = dataset.label ? `${dataset.label}` : "";
      const selfCheck = isSelfCheckRoll({ dataset, label });
      if (selfCheck) targetTokens = undefined; // own check: no target line

      let chatresuse;
      if (dataset.resuse) {
        const resuseid = dataset.resuse;
        const resusequantity = dataset.resusequantity;
        const resuseitem = this.actor.items.get(resuseid);
        const resuseitemquantity = resuseitem.system.quantity;
        const remainingquantity = resuseitemquantity - resusequantity;
        const min = resuseitem.system.qmin;

        if (resuseitem) {
          if (resuseitemquantity < resusequantity) {
            ui.notifications.warn(
              game.i18n.localize("SW25.Item.Noresquantitiywarn") +
                resuseitem.name
            );
            return;
          }
          if (remainingquantity < min) {
            ui.notifications.warn(
              game.i18n.localize("SW25.Item.Noresquantitiywarn") +
                resuseitem.name
            );
            return;
          }
          resuseitem.update({ "system.quantity": remainingquantity });
          chatresuse = `<div style="text-align: right;">${resuseitem.name}: ${resuseitemquantity} >>> ${remainingquantity}</div>`;
        }
      }

      let chatData = {
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        flavor: label,
        rollMode: globalThis.sw25RollMode(),
        rolls: [roll],
      };

      let chatCritical = null;
      let chatFumble = null;
      if (roll.terms[0].total == 12) chatCritical = 1;
      if (roll.terms[0].total == 2) chatFumble = 1;

      let chatapply = dataset.apply;
      let chatspell = dataset.spell;

      // when selected target
      let target = null;
      let targetName = null;
      if (targetTokens?.size) {
        const targetArray = Array.from(targetTokens);
        target = targetArray.map((target) => target.id);
        let targetNames = targetArray.map((target) => target.document.name);
        targetName = ``;
        for (let i = 0; i < targetNames.length; i++) {
          if (i != 0) targetName = targetName + `<br>`;
          targetName = targetName + `>>> ${targetNames[i]}`;
        }
        targetName = targetName + ``;
      }

      let resistData = null;
      if (dataset.resist && dataset.resistresult != "none") {
        resistData = {
          name: dataset.resist,
          result: dataset.resistresult,
        };
      }

      const item = itemId ? this.actor.items.get(itemId) : null;
      const elements = item ? item.system.elements : null;
      const damage = this.actor ? this.actor.system.attributes.damage : null;
      const classType = this.actor ? this.actor.system.classType : null;
      const isWeapon = DamageSupporter.getWeaponAttributes(item);
      const tags = DamageSupporter.createChatTag(elements, damage, classType, isWeapon);
      
      chatData.flags = {
        sw25: {
          total: roll.total,
          orgtotal: roll.total,
          formula: roll.formula,
          rolls: roll,
          tooltip: await roll.getTooltip(),
          apply: chatapply,
          spell: chatspell,
          checktype: checktype,
          target,
          targetName: targetName,
          selfCheck,
          resist: resistData,
          elements: elements,
          damage: damage,
          tags: tags,
        },
      };

      chatData.content = await foundry.applications.handlebars.renderTemplate(
        "systems/sw25-ce/templates/roll/roll-check.hbs",
        {
          formula: roll.formula,
          tooltip: await roll.getTooltip(),
          critical: chatCritical,
          fumble: chatFumble,
          total: roll.total,
          apply: chatapply,
          spell: chatspell,
          checktype: checktype,
          resusetext: chatresuse,
          targetName: targetName,
          selfCheck,
          resist: resistData,
          tags: tags,
        }
      );

      let chatMessageId;
      await ChatMessage.create(chatData).then((chatMessage) => {
        chatMessageId = chatMessage.id;
      });

      return { roll, chatMessageId };
    }
  }

  /**
   * Handle clickable power rolls.
   * @param {Event} event   The originating click event
   * @private
   */
  async _onPowerRoll(event) {
    if (event.currentTarget?.dataset?.needweapon !== undefined && !this.actor.system.itemname) {
      ui.notifications.warn(game.i18n.localize("SW25.V2.NeedWeapon"));
      return;
    }
    // sw25-ce: Damage tile posts the new damage card (breakdown + Apply). Shift-click = old card.
    if (event.currentTarget?.dataset?.needweapon !== undefined && !event.shiftKey) { event.preventDefault(); return rollWeaponDamage(this.actor); }
    // sw25-ce: Weapons list Power button -> damage card for that weapon. Shift-click = old card.
    { const r = this._sw25WeaponRoute(event, "power"); if (r) return r; }
    const element = event.currentTarget;
    const dataset = element.dataset;
    const targetTokens = new Set(resolveTargetTokens());
    if (dataset.apply == "-" || !dataset.apply || targetTokens.size === 0) {
      await this._onPowerRollExec(event);
      return;
    } else {
      let label = dataset.label ? `${dataset.label}` : "";
      const targetRoll = await targetRollDialog(targetTokens, label);
      if (targetRoll == "cancel") {
        return;
      } else if (targetRoll == "once") {
        await this._onPowerRollExec(event, targetTokens);
        return;
      } else if (targetRoll == "individual") {
        let chatMessageId = [];
        for (const [index, token] of Array.from(targetTokens).entries()) {
          const targetToken = new Set([token]);
          await this._onPowerRollExec(event, targetToken).then((result) => {
            chatMessageId.push(result.chatMessageId);
          });
        }

        // rendar apply all message
        const speaker = ChatMessage.getSpeaker({ actor: this.actor });
        const powertype = dataset.powertype ? dataset.powertype.split(",") : "";
        let chatData = {
          speaker: speaker,
          flavor: `${label} - <b>${game.i18n.localize("SW25.Applyall")}</b>`,
        };
        chatData.flags = {
          sw25: {
            targetMessage: chatMessageId,
          },
        };
        chatData.content = await foundry.applications.handlebars.renderTemplate(
          "systems/sw25-ce/templates/roll/roll-applyall.hbs",
          {
            apply: dataset.apply,
            powertype: powertype,
          }
        );

        ChatMessage.create(chatData);
        return;
      }
    }

    await this._onPowerRollExec(event);
  }
  async _onPowerRollExec(event, targetTokens) {
    try {
      const res = await this._sw25OnPowerRollExec(event, targetTokens);
      if (event.currentTarget?.dataset?.needweapon !== undefined) {
        await annotateAttackCard(this.actor, res?.chatMessageId, "damage");
        await afterWeaponDamage(this.actor);
      }
      return res;
    }
    catch (err) { console.error("sw25-ce | power roll failed", err); ui.notifications.error(`SW2.5: damage roll failed: ${err.message}`); }
  }
  async _sw25OnPowerRollExec(event, targetTokens) {
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const itemId =
      dataset.itemid ??
      event.currentTarget.closest("[data-item-id]")?.dataset.itemId ??
      null;
    const formula = dataset.roll;
    const powertype = dataset.powertype ? dataset.powertype.split(",") : "";
    const powertable = dataset.pt.split(",");
    //const powertable = dataset.pt.split(",").map(Number);
    let roll = await powerRoll(formula, powertable);

    const chatLabel = `${dataset.label}`;
    let cValueFormula = "@" + (roll.critThreshold ?? roll.cValue);
    let halfFormula = "";
    let lethalTechFormula = "";
    let criticalRayFormula = "";
    let pharmToolFormula = "";
    let powupFormula = "";
    if (roll.cValue == 100 && !roll.critThreshold) cValueFormula = "@13";
    if (roll.halfPow == 1) halfFormula = "h+" + roll.halfPowMod;
    else if (roll.halfPowMod && roll.halfPowMod != 0)
      halfFormula = "+" + roll.halfPowMod;
    if (roll.lethalTech != 0) lethalTechFormula = "#" + roll.lethalTech;
    if (roll.criticalRay > 0) criticalRayFormula = "$+" + roll.criticalRay;
    else if (roll.criticalRay != 0) criticalRayFormula = "$" + roll.criticalRay;
    if (roll.pharmTool != 0) pharmToolFormula = "tf" + roll.pharmTool;
    if (roll.powup != 0) powupFormula = "r" + roll.powup;

    let chatFormula =
      "k" +
      roll.power +
      cValueFormula +
      "+" +
      roll.powMod +
      lethalTechFormula +
      criticalRayFormula +
      pharmToolFormula +
      powupFormula +
      halfFormula;

    let chatPower = roll.power;
    let chatLethalTech = null;
    let chatCriticalRay = null;
    let chatPharmTool = null;
    let chatPowup = null;
    let chatResult = roll.eachPowerResult;
    let chatMod = roll.powMod;
    let chatModTotal = roll.powMod;
    if (roll.halfPow == 0 && roll.halfPowMod && roll.halfPowMod != 0)
      chatModTotal += roll.halfPowMod;
    let chatHalf = null;
    let chatResults = roll.rawPowerResult;
    let chatTotal = roll.powerResult;
    let chatExtraRoll = null;
    let chatFumble = null;
    if (roll.halfPow == 1) chatHalf = roll.halfPowMod;
    if (roll.lethalTech != 0) chatLethalTech = roll.lethalTech;
    if (roll.criticalRay != 0) chatCriticalRay = roll.criticalRay;
    if (roll.pharmTool != 0) chatPharmTool = roll.pharmTool;
    if (roll.powup != 0) chatPowup = roll.powup;
    if (roll.rollCount > 0) chatExtraRoll = roll.rollCount;
    if (roll.fumble == 1) chatFumble = roll.fumble;

    let chatData = {
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      flavor: chatLabel,
      rollMode: globalThis.sw25RollMode(),
      rolls: [roll.fakeResult],
    };

    let showhalf = true;
    let shownoc = true;
    if (roll.halfPow == 1) {
      showhalf = false;
      shownoc = false;
    }
    if (roll.cValue == 100 || chatExtraRoll == null) shownoc = false;
    let chatapply = dataset.apply;

    // when selected target
    let target = null;
    let targetName = null;
    if (targetTokens?.size) {
      const targetArray = Array.from(targetTokens);
      target = targetArray.map((target) => target.id);
      let targetNames = targetArray.map((target) => target.document.name);
      targetName = ``;
      for (let i = 0; i < targetNames.length; i++) {
        if (i != 0) targetName = targetName + `<br>`;
        targetName = targetName + `>>> ${targetNames[i]}`;
      }
      targetName = targetName + ``;
    }

    const item = itemId ? this.actor.items.get(itemId) : null;
    const elements = item ? item.system.elements : null;
    const damage = this.actor ? this.actor.system.attributes.damage : null;
    const classType = this.actor ? this.actor.system.classType : null;
    const isWeapon = DamageSupporter.getWeaponAttributes(item);
    const tags = DamageSupporter.createChatTag(elements, damage, classType, isWeapon);

    chatData.flags = {
      sw25: {
        formula: chatFormula,
        tooltip: await roll.fakeResult.getTooltip(),
        power: chatPower,
          powerRolls: roll.powerRolls,
        lethalTech: chatLethalTech,
        criticalRay: chatCriticalRay,
        pharmTool: chatPharmTool,
        powup: chatPowup,
        result: chatResult,
        mod: chatMod,
        modTotal: chatModTotal,
        half: chatHalf,
        results: chatResults,
        total: chatTotal,
        extraRoll: chatExtraRoll,
        fumble: chatFumble,
        orghalf: roll.halfPowMod,
        orgtotal: chatTotal,
        orgextraRoll: chatExtraRoll,
        showhalf: showhalf,
        shownoc: shownoc,
        apply: chatapply,
        powertype: powertype,
        target,
        targetName: targetName,
        elements: elements,
        damage: damage,
        tags: tags,
      },
    };
    
    chatData.content = await foundry.applications.handlebars.renderTemplate(
      "systems/sw25-ce/templates/roll/roll-power.hbs",
      {
        formula: chatFormula,
        tooltip: await roll.fakeResult.getTooltip(),
        power: chatPower,
          powerRolls: roll.powerRolls,
        lethalTech: chatLethalTech,
        criticalRay: chatCriticalRay,
        pharmTool: chatPharmTool,
        powup: chatPowup,
        result: chatResult,
        mod: chatModTotal,
        half: chatHalf,
        results: chatResults,
        total: chatTotal,
        extraRoll: chatExtraRoll,
        fumble: chatFumble,
        showhalf: showhalf,
        shownoc: shownoc,
        apply: chatapply,
        powertype: powertype,
        targetName: targetName,
        tags: tags,
      }
    );

    let chatMessageId;
    await ChatMessage.create(chatData).then((chatMessage) => {
      chatMessageId = chatMessage.id;
    });

    return { roll, chatMessageId };
  }

  async _onApplyEffect(event) {
    event.preventDefault();
    const item = this.actor.items.get($(event.currentTarget).parents(".item")[0]?.dataset.itemId);
    if (!item) return;
    const tokens=item.system.selfbuff?[]:resolveTargetTokensOrWarn();
    if(!item.system.selfbuff&&!tokens.length)return;
    const {actors,templates}=await dispatchItemEffects(item,this.actor,tokens);
    if(!actors.length||!templates.length)return;
    const esc=foundry.utils.escapeHTML;
    const content=await foundry.applications.handlebars.renderTemplate("systems/sw25-ce/templates/roll/effect-apply.hbs",{
      targetActorName:actors.map(a=>">>> "+esc(a.name)+"<br>").join(""),
      transferEffectName:templates.map(e=>esc(e.name)+"<br>").join("")
    });
    // Keep self-buffs from clearing unrelated targets. Targeted apply retains the legacy deselect behavior.
    if(!item.system.selfbuff)game.user.targets.forEach(t=>t.setTarget(false));
    return ChatMessage.create({speaker:ChatMessage.getSpeaker({actor:this.actor}),flavor:game.i18n.localize("SW25.Effectslong"),content});
  }

  async _onMpCost(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const selectedTokens = await Util.getControlledActor(this.actor);

    if (selectedTokens.length === 0) {
      ui.notifications.warn(game.i18n.localize("SW25.Noselectwarn"));
      return;
    } else if (selectedTokens.length > 1) {
      ui.notifications.warn(game.i18n.localize("SW25.Multiselectwarn"));
      return;
    }
    const token = selectedTokens[0];
    const cost = dataset.cost;
    const name = dataset.label;
    const type = dataset.type;
    const id = dataset.id;
    const meta = 1;

    if (id === token.actor.id && (type === "summon" || type === "return")){
      ui.notifications.warn(game.i18n.localize("SW25.SummonMpwarn"));
      return;
    }
    
    if (type === "spell") return castSpellFlow(token.actor, token.actor.items.get(id) ?? this.actor.items.get(id));
    mpCost(token, cost, name, type, meta);
  }

  async _onHpCost(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const selectedTokens = await Util.getControlledActor(this.actor);

    if (selectedTokens.length === 0) {
      ui.notifications.warn(game.i18n.localize("SW25.Noselectwarn"));
      return;
    } else if (selectedTokens.length > 1) {
      ui.notifications.warn(game.i18n.localize("SW25.Multiselectwarn"));
      return;
    }
    const token = selectedTokens[0];
    const cost = dataset.cost;
    const max = dataset.max;
    const name = dataset.label;
    const type = dataset.type;
    hpCost(token, cost, max, name, type);
  }

  async _onResourceCost(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const speaker = ChatMessage.getSpeaker({ actor: this.actor });

    if (dataset.resuse) {
      const resuseid = dataset.resuse;
      const resusequantity = dataset.resusequantity;
      const resuseitem = this.actor.items.get(resuseid);
      const resuseitemquantity = resuseitem.system.quantity;
      const remainingquantity = resuseitemquantity - resusequantity;
      const min = resuseitem.system.qmin;

      if (resuseitem) {
        if (resuseitemquantity < resusequantity) {
          ui.notifications.warn(
            game.i18n.localize("SW25.Item.Noresquantitiywarn") + resuseitem.name
          );
          return;
        }
        if (remainingquantity < min) {
          ui.notifications.warn(
            game.i18n.localize("SW25.Item.Noresquantitiywarn") + resuseitem.name
          );
          return;
        }
        resuseitem.update({ "system.quantity": remainingquantity });

        let chatData = {
          speaker: speaker,
        };

        chatData.content = `<div style="text-align: right;">${resuseitem.name}: ${resuseitemquantity} >>> ${remainingquantity}</div>`;

        ChatMessage.create(chatData);
      }
    }
  }

  async _onLootRoll(event) {
    event.preventDefault();
    lootRoll(this.actor);
  }

  async _onRollRequest(event) {
    event.preventDefault();

    const dataset = event.currentTarget.dataset;
    const checkName = dataset.label;
    const inputName = "";
    const refAbility = "";
    const modifier = "";
    let targetValue = dataset.value;
    const method = "check";
    const speaker = ChatMessage.getSpeaker({ actor: this.actor });

    if( checkName == game.i18n.localize("SW25.Monster.Return") ){
      targetValue = Number(targetValue) + 1;
    }

    const message = dataset.label+game.i18n.localize("SW25.Check")
    
    let chatData = {
      speaker: speaker,
      flavor: checkName,
    };
    chatData.flags = {
      sw25: {
        checkName: checkName,
        inputName: inputName,
        refAbility: refAbility,
        modifier: modifier,
        targetValue: targetValue,
        method: method,
      },
    };
    chatData.content = await foundry.applications.handlebars.renderTemplate(
      "systems/sw25-ce/templates/roll/rollreq-card.hbs",
      {
        checkName: checkName,
        message: message,
        difficulty: game.i18n.localize("SW25.Difficulty"),
        targetValue: targetValue,
        mod: modifier,
      }
    );

    ChatMessage.create(chatData);
  }

  async _onPopularityRoll(event) {
    event.preventDefault();

    const actorId = this.actor.id;
    const actor = game.actors.get(actorId);

    let checkName = game.settings.get(game.system.id, "effectMKnowPC");
    let inputName = "";
    let refAbility = "";
    let modifier = "";
    let targetValue = 0;
    let method = "check";

    let isView = false;
    if (CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER <= actor.ownership.default) {
      isView = true;
    } else {
      await actor.update({"ownership.default": CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED});
    }

    let monsterName = isView
      ? this.actor.name
      : this.actor.system.udname
      ? this.actor.system.udname
      : game.i18n.localize("SW25.Monster.Unidentifiedmon");

    let typeName;
    const classType = this.actor.system.classType;
    const type = this.actor.system.type;

    if (!classType || classType === "Other") {
      typeName = type;
    } else {
      typeName = game.i18n.localize(`SW25.Actor.Class.${classType}`);
    }
    monsterName += `(${typeName})`;
    targetValue = this.actor.system.popularity;
    targetValue += !isNaN(Number(this.actor.system.weakpoint))
      ? "/" + this.actor.system.weakpoint
      : "";

    let message = `${game.i18n.localize(
      "SW25.Monster.Popularity"
    )}/${game.i18n.localize("SW25.Monster.Weakpoint")}`;

    const speaker = isView
      ? ChatMessage.getSpeaker({ actor: this.actor })
      : ChatMessage.getSpeaker({ alias: "Gamemaster" });

    let chatData = {
      speaker: speaker,
      flavor: checkName,
    };
    chatData.flags = {
      sw25: {
        checkName: checkName,
        inputName: inputName,
        refAbility: refAbility,
        modifier: modifier,
        targetValue: targetValue,
        method: method,
      },
    };
    chatData.content = await foundry.applications.handlebars.renderTemplate(
      "systems/sw25-ce/templates/roll/rollreq-card.hbs",
      {
        checkName: checkName,
        message: message,
        difficulty: `@UUID[Actor.${actorId}](${typeName})`,
        targetValue: targetValue,
        mod: modifier,
      }
    );

    ChatMessage.create(chatData);
  }

  async _onPreEmptiveRoll(event) {
    event.preventDefault();

    const actorId = this.actor.id;
    const actor = game.actors.get(actorId);

    let checkName = game.settings.get(game.system.id, "effectInitPC");
    let inputName = "";
    let refAbility = "";
    let modifier = "";
    let targetValue = 0;
    let method = "check";

    let isView = false;
    if (CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER <= actor.ownership.default) {
      isView = true;
    } else {
      await actor.update({"ownership.default": CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED});
    }

    let monsterName = isView
      ? this.actor.name
      : this.actor.system.udname
      ? this.actor.system.udname
      : game.i18n.localize("SW25.Monster.Unidentifiedmon");

    let typeName;
    const classType = this.actor.system.classType;
    const type = this.actor.system.type;

    if (!classType || classType === "Other") {
      typeName = type;
    } else {
      typeName = game.i18n.localize(`SW25.Actor.Class.${classType}`);
    }
    monsterName += `(${typeName})`;

    targetValue = this.actor.system.preemptive;
    let message = game.i18n.localize("SW25.Monster.Preemptive");

    const speaker = isView
      ? ChatMessage.getSpeaker({ actor: this.actor })
      : ChatMessage.getSpeaker({ alias: "Gamemaster" });

    let chatData = {
      speaker: speaker,
      flavor: checkName,
    };
    chatData.flags = {
      sw25: {
        checkName: checkName,
        inputName: inputName,
        refAbility: refAbility,
        modifier: modifier,
        targetValue: targetValue,
        method: method,
      },
    };
    chatData.content = await foundry.applications.handlebars.renderTemplate(
      "systems/sw25-ce/templates/roll/rollreq-card.hbs",
      {
        checkName: checkName,
        message: message,
        difficulty: `@UUID[Actor.${actorId}](${typeName})`,
        targetValue: targetValue,
        mod: modifier,
      }
    );

    ChatMessage.create(chatData);
  }

  async _onChangePermission(event) {
    event.preventDefault();

    const actorId = this.actor.id;
    const actor = game.actors.get(actorId);
    if (
      CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER > this.actor.ownership.default
    ) {
      await actor.update({
        "ownership.default": CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER,
      });
    }

    const speaker = ChatMessage.getSpeaker({ actor: this.actor });

    let chatData = {
      speaker: speaker,
      flavor: game.i18n.localize("SW25.RevealMonsterData"),
    };
    chatData.flags = {};
    chatData.content = `@UUID[Actor.${this.actor.id}]`;

    ChatMessage.create(chatData);
  }

  async _showItemDetails(event) {
    event.preventDefault();
    const toggler = $(event.currentTarget);
    const item = toggler.parents(".item");
    const description = item.find(".item-description");

    toggler.toggleClass("open", false);
    description.slideToggle();
  }

  async _showSpellList(event) {
    event.preventDefault();
    const toggler = $(event.currentTarget);
    const item = toggler.parents(".item");
    const description = item.find(".spelllist-description");

    toggler.toggleClass("open", false);
    description.slideToggle();
  }

  async _showSpellDetails(event) {
    event.preventDefault();
    const toggler = $(event.currentTarget);
    const item = toggler.parents(".spell");
    const description = item.find(".spell-description");

    toggler.toggleClass("open", false);
    description.slideToggle();
  }

  async _showActionDetails(event) {
    event.preventDefault();
    const toggler = $(event.currentTarget);
    const item = toggler.parents(".action");
    const description = item.find(".action-description");

    toggler.toggleClass("open", false);
    description.slideToggle();
  }

  async _onAdjustmentButton(event) {
    event.preventDefault();
    const action = event.currentTarget.dataset.action;
    const input = event.currentTarget.parentElement.querySelector("input");

    if (action === "decrease")
      isNaN(input.valueAsNumber) || !input.valueAsNumber
        ? (input.valueAsNumber = -1)
        : (input.valueAsNumber -= 1);
    else if (action === "increase")
      isNaN(input.valueAsNumber) || !input.valueAsNumber
        ? (input.valueAsNumber = 1)
        : (input.valueAsNumber += 1);

    this.submit();
  }

  async _onQuantityButton(event) {
    event.preventDefault();
    const action = event.currentTarget.dataset.action;
    const input = event.currentTarget.closest("li").querySelector("input.qt-change");
    const property = event.currentTarget.dataset.property;
    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );

    let quantity = parseInt(input.value);
    if (isNaN(quantity)) quantity = 0;
    if (action === "decrease") quantity -= 1;
    else if (action === "increase") quantity += 1;

    // Check limit
    if (item.type == "resource") {
      if (item.system.qmax || item.system.qmax == 0) {
        if (item.system.qmax && quantity > item.system.qmax) {
          quantity = item.system.qmax;
          ui.notifications.warn(
            `"${item.name}"${game.i18n.localize("SW25.isAlreadyMax")}`
          );
        }
      }
      if (item.system.qmin || item.system.qmin == 0) {
        if (item.system.qmin && quantity < item.system.qmin) {
          quantity = item.system.qmin;
          ui.notifications.warn(
            `"${item.name}"${game.i18n.localize("SW25.isAlreadyMin")}`
          );
        }
      }
    }

    input.value = quantity;

    if (item) {
      const data = {};
      data[property] = quantity;
      await item.update(data);
      this._updateQuantity(item, quantity);
    }

    this.submit();
  }

  async _changeQuantity(event) {
    event.preventDefault();

    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );
    let newQuantity = Number(event.currentTarget.value);
    await this._updateQuantity(item, newQuantity);
  }

  async _updateQuantity(item, quantity) {
    await item.update({ "system.quantity": quantity });
  }

  async _onSkilllevelButton(event) {
    event.preventDefault();
    const action = event.currentTarget.dataset.action;
    const input = event.currentTarget.closest("li").querySelector("input.sl-change");
    const property = event.currentTarget.dataset.property;
    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );

    let skilllevel = parseInt(input.value);
    if (isNaN(skilllevel)) skilllevel = 0;
    if (action === "decrease") skilllevel -= 1;
    else if (action === "increase") skilllevel += 1;

    input.value = skilllevel;

    if (item) {
      const data = {};
      data[property] = skilllevel;
      await item.update(data);
      this._updateSkilllevel(item, skilllevel);
    }

    this.submit();
  }

  async _changeSkillLevel(event) {
    event.preventDefault();

    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );
    let newSkillLevel = Number(event.currentTarget.value);
    item.update({ "system.skilllevel": newSkillLevel });
  }

  async _updateSkilllevel(item, skilllevel) {
    await item.update({ "system.skilllevel": skilllevel });
  }

  async _changeSkillMod(event) {
    event.preventDefault();

    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );
    let newSkillMod = Number(event.currentTarget.value);
    if (newSkillMod == 0) newSkillMod = null;
    item.update({ "system.skillmod": newSkillMod });
  }
  async _onCheckmodButton(event) {
    event.preventDefault();
    const action = event.currentTarget.dataset.action;
    const input = event.currentTarget.closest("li").querySelector("input.cm-change");
    const property = event.currentTarget.dataset.property;
    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );

    let checkmod = parseInt(input.value);
    if (isNaN(checkmod)) checkmod = 0;
    if (action === "decrease") checkmod -= 1;
    else if (action === "increase") checkmod += 1;

    input.value = checkmod;

    if (item) {
      const data = {};
      data[property] = checkmod;
      await item.update(data);
      this._updateCheckmod(item, checkmod);
    }

    this.submit();
  }

  async _changeCheckMod(event) {
    event.preventDefault();

    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );
    let newCheckMod = Number(event.currentTarget.value);
    if (newCheckMod == 0) newCheckMod = null;
    item.update({ "system.checkmod": newCheckMod });
  }
  async _updateCheckmod(item, checkmod) {
    await item.update({ "system.checkmod": checkmod });
  }

  async _changeCheckMod1(event) {
    event.preventDefault();

    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );
    let newCheckMod = Number(event.currentTarget.value);
    if (newCheckMod == 0) newCheckMod = null;
    item.update({ "system.checkmod1": newCheckMod });
  }

  async _updateCheckmod(item, checkmod) {
    await item.update({ "system.checkmod1": checkmod });
  }

  async _changeCheckMod2(event) {
    event.preventDefault();

    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );
    let newCheckMod = Number(event.currentTarget.value);
    if (newCheckMod == 0) newCheckMod = null;
    item.update({ "system.checkmod2": newCheckMod });
  }
  
  async _updateCheckmod(item, checkmod) {
    await item.update({ "system.checkmod2": checkmod });
  }

  async _changeCheckMod3(event) {
    event.preventDefault();

    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );
    let newCheckMod = Number(event.currentTarget.value);
    if (newCheckMod == 0) newCheckMod = null;
    item.update({ "system.checkmod3": newCheckMod });
  }

  async _updateCheckmod(item, checkmod) {
    await item.update({ "system.checkmod3": checkmod });
  }

  async _changePowerMod(event) {
    event.preventDefault();

    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );
    let newPowerMod = Number(event.currentTarget.value);
    if (newPowerMod == 0) newPowerMod = null;
    item.update({ "system.powermod": newPowerMod });
  }

  async _updatePowermod(item, powermod) {
    await item.update({ "system.powermod": powermod });
  }

  async _changeEquip(event) {
    event.preventDefault();

    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );
    let newEquip = event.currentTarget.checked;
    item.update({ "system.equip": newEquip });
  }

  async _updateEquip(item, equip) {
    await item.update({ "system.equip": equip });
  }

  async _changeReading(event) {
    event.preventDefault();

    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );
    let newReading = event.currentTarget.checked;
    item.update({ "system.reading": newReading });
  }

  async _updateReading(item, reading) {
    await item.update({ "system.reading": reading });
  }

  async _changeConversation(event) {
    event.preventDefault();

    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );
    let newConversation = event.currentTarget.checked;
    item.update({ "system.conversation": newConversation });
  }

  async _updateConversation(item, conversation) {
    await item.update({ "system.conversation": conversation });
  }

  async _onGrowthCheck(event) {
    event.preventDefault();
    event.stopPropagation();
    try {
      await growthCheck(this.actor);
    } catch (err) {
      console.error("sw25-ce | growth check failed", err);
      ui.notifications?.error(`SW2.5: growth check failed: ${err.message}`);
    }
  }

  async _onActionTable(event) {
    event.preventDefault();
    const element = event.currentTarget;
    actionRoll(element, this.actor);
  }

  async _onActionTableDrag(event) {
    event.preventDefault();
    const dataset = event.currentTarget.dataset;
    const data = JSON.parse(
      event.originalEvent.dataTransfer.getData("text/plain")
    );
    const item = await fromUuid(data.uuid);
    if (!item) return;
    if (item.type != "action") return;

    // set item data
    let updatedData = {};
    switch (dataset.area) {
      case "f17":
        updatedData = { "system.actiondice": "f1", "system.actionresult": "7" };
        break;
      case "f16":
        updatedData = { "system.actiondice": "f1", "system.actionresult": "6" };
        break;
      case "f38":
        updatedData = { "system.actiondice": "f3", "system.actionresult": "8" };
        break;
      case "f35":
        updatedData = { "system.actiondice": "f3", "system.actionresult": "5" };
        break;
      case "f59":
        updatedData = { "system.actiondice": "f5", "system.actionresult": "9" };
        break;
      case "f54":
        updatedData = { "system.actiondice": "f5", "system.actionresult": "4" };
        break;
      case "f610":
        updatedData = {
          "system.actiondice": "f6",
          "system.actionresult": "10",
        };
        break;
      case "f63":
        updatedData = { "system.actiondice": "f6", "system.actionresult": "3" };
        break;
      case "d18":
        updatedData = { "system.actiondice": "d1", "system.actionresult": "8" };
        break;
      case "d28":
        updatedData = { "system.actiondice": "d2", "system.actionresult": "8" };
        break;
      case "d49":
        updatedData = { "system.actiondice": "d4", "system.actionresult": "9" };
        break;
      case "d610":
        updatedData = {
          "system.actiondice": "d6",
          "system.actionresult": "10",
        };
        break;
      default:
        updatedData = {
          "system.actiondice": null,
          "system.actionresult": null,
        };
        break;
    }

    // update item data
    const ownedItem = this.actor.items.get(item.id);
    if (ownedItem) {
      await ownedItem.update(updatedData);
    } else {
      event.stopPropagation();
      const newItem = item.toObject();
      const createdItem = await this.actor.createEmbeddedDocuments("Item", [
        newItem,
      ]);
      await createdItem[0].update(updatedData);
    }
  }

  async _selectApplyTarget(event, item, targetEffects, orgActor, orgId) {
    const tokens = canvas.tokens.placeables;

    if (tokens.length === 0) {
      return ui.notifications.warn(game.i18n.localize("SW25.NotTokenwarn"));
    }

    const categories = {
      friendly: [],
      neutral: [],
      hostile: [],
    };

    tokens.forEach((token) => {
      switch (token.document.disposition) {
        case 1:
          categories.friendly.push(token);
          break;
        case 0:
          categories.neutral.push(token);
          break;
        case -1:
          categories.hostile.push(token);
          break;
      }
    });

    for (const key in categories) {
      categories[key].sort((a, b) => a.name.localeCompare(b.name));
    }

    const createCategoryBox = (category, title, categoryId) => {
      let box = `<fieldset class="target-select">
        <legend id="${categoryId}-toggle" style="cursor: pointer;">
          <span class="selectable">${title}</span>
        </legend>`;
      category.forEach((token) => {
        box += `
          <div>
            <input type="checkbox" id="token-${token.id}" name="${categoryId}" value="${token.id}" />
            <label for="token-${token.id}" style="font-weight: normal;">${token.name}</label>
          </div>`;
      });
      box += `</fieldset>`;
      return box;
    };

    const content = `
      <div style="width: 100%;">
        ${createCategoryBox(
          categories.friendly,
          game.i18n.localize("SW25.Disposition.Friendly"),
          "friendly"
        )}
        ${createCategoryBox(
          categories.neutral,
          game.i18n.localize("SW25.Disposition.Neutral"),
          "neutral"
        )}
        ${createCategoryBox(
          categories.hostile,
          game.i18n.localize("SW25.Disposition.Hostile"),
          "hostile"
        )}
      </div>`;

    const dialog = new foundry.appv1.api.Dialog({
      title: game.i18n.localize("SW25.TargetSelect") + `(${item.name})`,
      content: content,
      buttons: {
        process: {
          label: game.i18n.localize("SW25.Item.EffectB"),
          callback: (html) => {
            const selectedIds = html
              .find('input[type="checkbox"]:checked')
              .map((_, el) => el.value)
              .get();

            if (selectedIds.length === 0) {
              return ui.notifications.warn(
                game.i18n.localize("SW25.Notargetwarn")
              );
            }

            const selectedTokens = canvas.tokens.placeables.filter((token) =>
              selectedIds.includes(token.id)
            );
            const targetTokenId = Array.from(
              selectedTokens,
              (target) => target.id
            );

            const source={...sourceForItem(item),actorName:orgActor,actorUuid:item.actor?.uuid??("Actor."+orgId)};
            const templates=targetEffects?Array.from(targetEffects).map(e=>e?.toObject?.()??e):itemEffectTemplates(item);
            if(game.user.isGM){
              return applyItemEffectCopies(selectedTokens.map(t=>t.actor),templates,{...source,...currentEffectClock()});
            }
            game.socket.emit("system.sw25-ce", {method:"applyEffect",targetTokens:targetTokenId,targetEffects:templates,orgActor,orgId,sourceItemUuid:source.itemUuid,sourceActorUuid:source.actorUuid});

          },
        },
        cancel: {
          label: game.i18n.localize("SW25.Item.Spell.Cancel"),
        },
      },
      default: "cancel",
    });

    dialog.render(true);

    Hooks.once("renderDialog", (app, html) => {
      const addToggleHandler = (categoryId) => {
        const toggle = html.find(`#${categoryId}-toggle`);
        const checkboxes = html.find(`input[name="${categoryId}"]`);

        toggle.on("click", () => {
          const allChecked = checkboxes.toArray().every((cb) => cb.checked);
          checkboxes.prop("checked", !allChecked).trigger("change");
        });

        checkboxes.on("change", (event) => {
          const checkbox = $(event.currentTarget);
          const label = checkbox.next("label");
          label.css("font-weight", checkbox.is(":checked") ? "bold" : "normal");
        });
      };

      addToggleHandler("friendly");
      addToggleHandler("neutral");
      addToggleHandler("hostile");

      html[0].style.width = "500px";
    });
  }

  async _onUsePhasearea(event) {
    event.preventDefault();
    const selectedTokens = await Util.getControlledActor(this.actor);
    if (selectedTokens.length === 0) {
      ui.notifications.warn(game.i18n.localize("SW25.Noselectwarn"));
      return;
    } else if (selectedTokens.length > 1) {
      ui.notifications.warn(game.i18n.localize("SW25.Multiselectwarn"));
      return;
    }

    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );
    let cost = item.system.mincost ? item.system.mincost : 0;

    if (item.system.maxcost && item.system.mincost != item.system.maxcost) {
      this._inputUsePhaseareaCost(item);
    } else {
      this._applyPhasearea(item, cost);
    }
  }

  async _applyPhasearea(item, cost) {
    const selectedTokens = await Util.getControlledActor(this.actor);

    if (selectedTokens.length === 0) {
      ui.notifications.warn(game.i18n.localize("SW25.Noselectwarn"));
      return;
    } else if (selectedTokens.length > 1) {
      ui.notifications.warn(game.i18n.localize("SW25.Multiselectwarn"));
      return;
    }

    const orgActor = this.actor.name;
    const orgId = this.actor._id;
    const name =
      item.name +
      game.i18n.localize("SW25.Use") +
      " " +
      cost +
      game.i18n.localize("SW25.Item.Phasearea.Point");
    let effects = [
      {
        name: name,
        img: item.img,
        origin: "Item." + item._id,
        disabled: false,
        changes: [],
        description: item.system.description,
        transfer: false,
        statuses: [],
        flags: {
          sw25: {
            sourceName: orgActor,
            sourceId: `Actor.${orgId}`,
          },
        },
        tint: null,
      },
    ];

    let lifeline = "";
    if (item.system.type == "ten") {
      lifeline = "Ten";
    } else if (item.system.type == "chi") {
      lifeline = "Chi";
    } else if (item.system.type == "jin") {
      lifeline = "Jin";
    }

    let resource = this.actor.items.find(
      (i) =>
        i.type === "resource" &&
        i.system?.resource?.type === "lifeline" &&
        i.system?.resource?.lifelinetype === item.system.type
    );

    if (!resource) {
      ui.notifications.warn(
        game.i18n.localize("SW25.NotResource") +
          ":" +
          game.i18n.localize(`SW25.Item.Phasearea.${lifeline}`)
      );
    } else {
      let oldVal = resource.system.quantity ? resource.system.quantity : 0;
      let newVal = oldVal - cost;

      await resource.update({ "system.quantity": newVal });
    }

    // Apply
    if (game.user.isGM) {
      selectedTokens[0].actor.createEmbeddedDocuments("ActiveEffect", effects);
    } else {
      const targetTokenId = Array.from(selectedTokens, (target) => target.id);
      game.socket.emit("system.sw25-ce", {
        method: "applyEffect",
        targetTokens: targetTokenId,
        targetEffects: effects,
        orgActor: orgActor,
        orgId: orgId,
      });
    }

    // Chat message
    const speaker = ChatMessage.getSpeaker({ actor: this.actor });
    let label = game.i18n.localize("SW25.Effectslong");
    let chatActorName = ">>> " + selectedTokens[0].actor.name + "<br>";
    let chatEffectName =
      effects[0].name +
      "(" +
      game.i18n.localize(`SW25.Item.Phasearea.${lifeline}`) +
      ")<br>";

    let chatData = {
      speaker: speaker,
      flavor: label,
    };
    chatData.content = await foundry.applications.handlebars.renderTemplate(
      "systems/sw25-ce/templates/roll/effect-apply.hbs",
      {
        targetActorName: chatActorName,
        transferEffectName: chatEffectName,
      }
    );

    ChatMessage.create(chatData);
  }

  async _inputUsePhaseareaCost(item) {
    const title = game.i18n.localize("SW25.InputPhaseareaPoint");
    new foundry.appv1.api.Dialog({
      title: `${title} (${item.name})`,
      content: `
        <form>
          <div class="form-group">
            <label for="number">${title} (${item.system.mincost}-${item.system.maxcost})</label>
          </div>
          <div class="form-group">
            <input id="number" name="number" type="number" value="0" />
          </div>
        </form>
      `,
      buttons: {
        ok: {
          label: game.i18n.localize("SW25.Use"),
          callback: (html) => {
            const cost = parseInt(html.find("#number").val());
            if (isNaN(cost)) {
              ui.notifications.error(
                game.i18n.localize("SW25.Item.Spell.Cancel")
              );
              return;
            }
            this._applyPhasearea(item, cost);
          },
        },
        cancel: {
          label: game.i18n.localize("SW25.Item.Spell.Cancel"),
        },
      },
      default: "ok",
    }).render(true);
  }

  async _onMaterialcardCost(event) {
    event.preventDefault();
    const selectedTokens = await Util.getControlledActor(this.actor);

    if (selectedTokens.length === 0) {
      ui.notifications.warn(game.i18n.localize("SW25.Noselectwarn"));
      return;
    } else if (selectedTokens.length > 1) {
      ui.notifications.warn(game.i18n.localize("SW25.Multiselectwarn"));
      return;
    }

    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );

    const useRank = event.target.textContent.trim().toLowerCase();
    let update = {};
    const cards = [
      { color: "red", mark: "fa-paw" },
      { color: "green", mark: "fa-leaf" },
      { color: "black", mark: "fa-gem" },
      { color: "white", mark: "fa-heart" },
      { color: "gold", mark: "fa-sun" },
    ];
    let name = `${item.name}(${event.target.textContent.trim()})`;
    let materialcards = [];

    for (let card of cards) {
      if (!isNaN(item.system[card.color]) && item.system[card.color] <= 0) {
        continue;
      }

      let resource = this.actor.items.find(
        (i) =>
          i.type === "resource" &&
          i.system?.resource?.type === "material" &&
          i.system?.resource?.materialtype === card.color &&
          i.system?.resource?.materialrank === useRank
      );

      let name =
        game.i18n.localize(`SW25.Item.Alchemytech.${card.color.capitalize()}`) +
        event.target.textContent.trim();

      if (!resource) {
        materialcards.push({
          key: item.system[card.color],
          name: name,
          color: card.color,
          cost: item.system[card.color],
          resource: false,
          oldVal: null,
          newVal: null,
        });
      } else {
        let oldVal = resource.system.quantity ? resource.system.quantity : 0;
        let newVal = oldVal - item.system[card.color];

        await resource.update({ "system.quantity": newVal });

        materialcards.push({
          key: item.system[card.color],
          name: name,
          color: card.color,
          mark: card.mark,
          cost: item.system[card.color],
          resource: true,
          oldVal: oldVal,
          newVal: newVal,
        });
      }
    }

    // alchemitech effective change.
    if ((item.system.effectvalue?.type && item.system.effectvalue.type !== "-")
        && item.effects) {
      const changeValue = item.system.effectvalue[useRank];
      if (changeValue) {
        const updates = [];

        if (item.system.effectvalue.type === "diceformula") {
          await item.update({ "system.customformula": String(changeValue) });
        } else {
          for (let effect of item.effects) {
            const updateData = { _id: effect.id };

            if (item.system.effectvalue.type === "time") {
              updateData.duration = { rounds: Number(changeValue) };
            } else if (item.system.effectvalue.type === "value") {
              updateData.changes = effect.changes.map((c) => ({
                ...c,
                value: Number(changeValue),
              }));
            }

            updates.push(updateData);
          }
          await item.updateEmbeddedDocuments("ActiveEffect", updates);
        }
      }
    }

    this.actor.update(update);

    // Chat message
    const speaker = ChatMessage.getSpeaker({ actor: this.actor });
    let label =
      game.i18n.localize("SW25.Item.Alchemytech.MaterialCard") +
      game.i18n.localize("SW25.Cost");

    let chatData = {
      speaker: speaker,
      flavor: label,
    };
    chatData.content = await foundry.applications.handlebars.renderTemplate(
      "systems/sw25-ce/templates/roll/card-apply.hbs",
      {
        name: name,
        materialcards: materialcards,
      }
    );

    ChatMessage.create(chatData);
  }

  async _onNotesGet(event) {
    event.preventDefault();
    const selectedTokens = await Util.getControlledActor(this.actor);

    if (selectedTokens.length === 0) {
      ui.notifications.warn(game.i18n.localize("SW25.Noselectwarn"));
      return;
    } else if (selectedTokens.length > 1) {
      ui.notifications.warn(game.i18n.localize("SW25.Multiselectwarn"));
      return;
    }

    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );

    if (item.system.upget) {
      let resourceType = {
        type: "note",
        notetype: "up",
      };
      await this._updateResource(resourceType, item.system.upget);
    }
    if (item.system.downget) {
      let resourceType = {
        type: "note",
        notetype: "down",
      };
      await this._updateResource(resourceType, item.system.downget);
    }
    if (item.system.charmget) {
      let resourceType = {
        type: "note",
        notetype: "charm",
      };
      await this._updateResource(resourceType, item.system.charmget);
    }
  }

  async _onNotesCost(event) {
    event.preventDefault();
    const selectedTokens = await Util.getControlledActor(this.actor);

    if (selectedTokens.length === 0) {
      ui.notifications.warn(game.i18n.localize("SW25.Noselectwarn"));
      return;
    } else if (selectedTokens.length > 1) {
      ui.notifications.warn(game.i18n.localize("SW25.Multiselectwarn"));
      return;
    }

    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );

    if (item.system.upcost) {
      let resourceType = {
        type: "note",
        notetype: "up",
      };
      await this._updateResource(resourceType, item.system.upcost, -1);
    }
    if (item.system.downcost) {
      let resourceType = {
        type: "note",
        notetype: "down",
      };
      await this._updateResource(resourceType, item.system.downcost, -1);
    }
    if (item.system.charmcost) {
      let resourceType = {
        type: "note",
        notetype: "charm",
      };
      await this._updateResource(resourceType, item.system.charmcost, -1);
    }
  }

  async _onNotesAddGet(event) {
    event.preventDefault();
    const selectedTokens = await Util.getControlledActor(this.actor);

    if (selectedTokens.length === 0) {
      ui.notifications.warn(game.i18n.localize("SW25.Noselectwarn"));
      return;
    } else if (selectedTokens.length > 1) {
      ui.notifications.warn(game.i18n.localize("SW25.Multiselectwarn"));
      return;
    }

    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );

    if (item.system.upadd) {
      let resourceType = {
        type: "note",
        notetype: "up",
      };
      await this._updateResource(resourceType, item.system.upadd);
    }
    if (item.system.downadd) {
      let resourceType = {
        type: "note",
        notetype: "down",
      };
      await this._updateResource(resourceType, item.system.downadd);
    }
    if (item.system.charmadd) {
      let resourceType = {
        type: "note",
        notetype: "charm",
      };
      await this._updateResource(resourceType, item.system.charmadd);
    }
  }

  async _onTacspowerGet(event) {
    event.preventDefault();
    const selectedTokens = await Util.getControlledActor(this.actor);

    if (selectedTokens.length === 0) {
      ui.notifications.warn(game.i18n.localize("SW25.Noselectwarn"));
      return;
    } else if (selectedTokens.length > 1) {
      ui.notifications.warn(game.i18n.localize("SW25.Multiselectwarn"));
      return;
    }

    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );

    if (item.system.get) {
      let resourceType = {
        type: "tacspower",
      };
      await this._updateResource(resourceType, item.system.get);
    }
  }

  async _onTacspowerCost(event) {
    event.preventDefault();
    const selectedTokens = await Util.getControlledActor(this.actor);

    if (selectedTokens.length === 0) {
      ui.notifications.warn(game.i18n.localize("SW25.Noselectwarn"));
      return;
    } else if (selectedTokens.length > 1) {
      ui.notifications.warn(game.i18n.localize("SW25.Multiselectwarn"));
      return;
    }

    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );

    if (item.system.cost) {
      let resourceType = {
        type: "tacspower",
      };
      await this._updateResource(resourceType, item.system.cost, -1);
    }
  }

  async _onNotesReset(event) {
    event.preventDefault();

    await this._updateAllResource({type: "note"}, null);
  }

  async _onLifelineReset(event) {
    event.preventDefault();

    await this._updateAllResource({type: "lifeline"}, null);
  }

  async _onLifelineAdd(event) {
    event.preventDefault();

    await this._updateAllResource({type: "lifeline"}, 1);
  }

  async _onTacspowerReset(event) {
    event.preventDefault();

    await this._updateAllResource({type: "tacspower"}, null);
  }

  async _updateResource(resourceType, modifyValue, multiple = 1) {
    const result = isNaN(Number(modifyValue))
      ? 0
      : Number(modifyValue) * multiple;

    let resource = this.actor.items.find((i) => {
      if (i.type !== "resource") return false;

      const res = i.system?.resource;
      return (
        res &&
        Object.entries(resourceType).every(([key, value]) => res[key] === value)
      );
    });

    if (resource) {
      let oldVal = resource.system.quantity ? resource.system.quantity : 0;
      let newVal = oldVal + Number(result);

      await resource.update({ "system.quantity": newVal });
    } else {
      ui.notifications.warn(game.i18n.localize("SW25.NotResource"));
      return;
    }
  }
  
  async _updateAllResource(resourceType, modifyValue, multiple = 1) {
    const result = isNaN(Number(modifyValue))
      ? 0
      : Number(modifyValue) * multiple;

    const resources = this.actor.items.filter((i) => {
      if (i.type !== "resource") return false;

      const res = i.system?.resource;
      return (
        res &&
        Object.entries(resourceType).every(([key, value]) => res[key] === value)
      );
    });

    if (resources.length === 0) {
      ui.notifications.warn(game.i18n.localize("SW25.NotResource"));
      return;
    }

    const updates = resources.map(resource => {
      const oldVal = Number(resource.system.quantity ?? 0);
      const newVal = modifyValue ? oldVal + Number(result) : 0;
      return {
        _id: resource.id,
        system: {
          quantity: newVal
        }
      };
    });

    await this.actor.updateEmbeddedDocuments("Item", updates);
  }

  async _onBookmarkDrop(event) {
    event.preventDefault();

    const data = JSON.parse(event.originalEvent.dataTransfer.getData("text/plain"));
    if (data.type !== "Item") return;

    const droppedItem = await fromUuid(data.uuid ?? data.data?.uuid);
    if (!droppedItem) return;

    const droppedItemId = droppedItem.id;
    const droppedItemName = droppedItem.name;

    let ownedItem = this.actor.items.get(droppedItemId);

    if (ownedItem) {
      await ownedItem.update({ "system.bookmark": true });
    } else {
      const sameNameItem = this.actor.items.find(i => i.name === droppedItemName);

      if (sameNameItem) {
        await sameNameItem.update({ "system.bookmark": true });
      } else {
        const newItemData = foundry.utils.duplicate(droppedItem.toObject());
        newItemData.system.bookmark = true;

        await this.actor.createEmbeddedDocuments("Item", [newItemData]);
      }
    }
  }

  /**
   * ce.5: one capture-phase drop handler on the whole window, so drops work anywhere on the sheet
   * (header, any tab, empty space) regardless of the V1 DragDrop selector binding.
   */
  _sw25BindDrop(el) {
    if (!el?.addEventListener || el._sw25DropBound) return;
    el._sw25DropBound = true;
    el.addEventListener("dragover", (ev) => {
      // Only allow the drop; never force dropEffect (a "copy" effect against a "move"-only drag source
      // makes the browser cancel the drop silently).
      ev.preventDefault();
    }, true);
    el.addEventListener("drop", (ev) => this._sw25HandleDrop(ev), true);
  }

  async _sw25HandleDrop(ev) {
    const log = globalThis.sw25DropLog ?? (() => {});
    const t = ev.target;
    // areas with their own drop handlers
    if (t?.closest?.(".bookmark-drop-area, .actiontable, .editor, prose-mirror")) {
      log("drop: delegated to area handler", t);
      return;
    }
    if (ev._sw25Handled) return;
    ev._sw25Handled = true;
    ev.preventDefault();
    ev.stopPropagation();
    let data;
    try {
      data = foundry.applications.ux.TextEditor.implementation.getDragEventData(ev);
    } catch (e) {
      try { data = JSON.parse(ev.dataTransfer?.getData("text/plain") || "{}"); } catch (e2) { data = {}; }
    }
    log("drop", { type: data?.type, uuid: data?.uuid, target: t?.className, editable: this.isEditable, owner: this.actor?.isOwner });
    if (t?.closest?.("[data-sw-companion-drop]")) {
      try { return await handleCompanionDrop(this, ev, data); }
      catch (err) { console.warn("sw25 | companion link drop failed", err); ui.notifications?.warn("Could not link this actor."); return; }
    }
    if (!data?.type) {
      log("drop: no drag data", ev.dataTransfer?.types);
      return;
    }
    if (!this.isEditable) {
      ui.notifications?.warn("SW2.5: you can't edit this sheet");
      return;
    }
    try {
      let result;
      switch (data.type) {
        case "Item": result = await this._onDropItem(ev, data); break;
        case "ActiveEffect": result = await this._onDropActiveEffect?.(ev, data); break;
        case "Actor": result = await this._onDropActor?.(ev, data); break;
        case "Folder": result = await this._onDropFolder?.(ev, data); break;
        default: log("drop: unsupported type", data.type);
      }
      log("drop: result", result);
      return result;
    } catch (err) {
      console.error("sw25-ce | drop failed", err, data);
      ui.notifications?.error(`SW2.5: drop failed: ${err.message}`);
    }
  }

  /** @override - de-duplicate drops handled by both core DragDrop and our fallback listener */
  async _onDrop(event) {
    if (event._sw25Handled) return;
    event._sw25Handled = true;
    event.preventDefault?.();
    return super._onDrop(event);
  }

  async _onDropItem(event, data) {
    const incoming = await Item.implementation.fromDropData(data);
    if (incoming?.type === "background") return handleBackgroundDrop(this.actor, incoming);
    const ce7 = await handleCe7Drop(this, event, data);
    if (ce7 !== null) return ce7;
    const isBookmarkDrop = event.target.closest(".bookmark-drop-area");
    if (!isBookmarkDrop) {
      // Same name/type/price/card already owned -> add to its quantity (Shift = separate item).
      const src = incoming;
      const plan = src && this.actor.isOwner && stackPlan(this.actor.items, src.toObject(), { shiftKey: event.shiftKey, sameActor: src.parent?.id === this.actor.id });
      if (plan) return this.actor.items.get(plan.id)?.update(plan.update);
      return super._onDropItem(event, data);
    }

    const droppedItem = await fromUuid(data.uuid ?? data.data?.uuid);
    if (!droppedItem) return;

    const droppedItemId = droppedItem.id;
    const droppedItemName = droppedItem.name;

    let ownedItem = this.actor.items.get(droppedItemId);

    if (ownedItem) {
      await ownedItem.update({ "system.bookmark": true });
    } else {
      const sameNameItem = this.actor.items.find(i => i.name === droppedItemName);

      if (sameNameItem) {
        await sameNameItem.update({ "system.bookmark": true });
      } else {
        const newItemData = foundry.utils.duplicate(droppedItem.toObject());
        newItemData.system.bookmark = true;

        await this.actor.createEmbeddedDocuments("Item", [newItemData]);
      }
    }

    return;
  }

  async _onChangeBookmark(event) {
    event.preventDefault();
    const changeItem = $(event.currentTarget);
    const item = this.actor.items.get(
      changeItem.parents(".item")[0].dataset.itemId
    );
    item.update({ "system.bookmark": !item.system.bookmark });
  }

}
