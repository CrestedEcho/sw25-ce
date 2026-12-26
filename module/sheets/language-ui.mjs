/** Add language UI for a character's Biography tab. Uses native language Items, not another
 * field or derived rules engine. The same native Speak/Read controls can adjust it later.
 */
import { languageCreation, languageOptions } from "../rules/languages.mjs";

const KEY = "SW25.Item.Language.";
const L = (key) => game.i18n.localize(KEY + key);
const lock = new WeakSet();
let dialogCount = 0;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const readableItems = () => [...(game.items ?? [])].filter((item) => item.visible !== false);

export function actorLanguageOptions(actor) {
  return languageOptions(readableItems(), actor?.items);
}

export async function addLanguage(actor) {
  if (!actor?.isOwner || lock.has(actor)) return null;
  lock.add(actor);
  try {
    const id = "sw25-lang-" + (++dialogCount);
    const options = actorLanguageOptions(actor).map((name) =>
      `<option value="${esc(name)}">${esc(name)}</option>`).join("");
    // Native dropdown (keyboard type-ahead) AND a free-text entry. The input's
    // datalist allows direct typing with suggestions and custom/regional names.
    const content = `
      <div class="form-group"><label for="${id}-preset">${esc(L("Preset"))}</label>
        <div class="form-fields"><select id="${id}-preset" name="preset">
          <option value="">${esc(L("ChoosePreset"))}</option>${options}
        </select></div>
      </div>
      <div class="form-group"><label for="${id}-name">${esc(L("CustomName"))}</label>
        <div class="form-fields"><input type="text" id="${id}-name" name="languageName"
          placeholder="${esc(L("CustomHint"))}" list="${id}-names" required autocomplete="off"/>
          <datalist id="${id}-names">${options}</datalist></div>
      </div>
      <div class="form-group"><label>${esc(L("Proficiency"))}</label><div class="form-fields">
        <label><input type="checkbox" name="conversation" checked> ${esc(L("Conversation"))}</label>
        <label><input type="checkbox" name="reading"> ${esc(L("Reading"))}</label>
      </div></div>
      <p class="hint">${esc(L("ChoiceHint"))}</p>`;

    const data = await foundry.applications.api.DialogV2.wait({
      window: { title: L("AddLanguage"), icon: "fas fa-book-open" },
      position: { width: 420 }, content, rejectClose: false,
      render: (_e, dialog) => {
        const form = dialog.element.querySelector("form") ?? dialog.element;
        const preset = form?.elements?.preset;
        const name = form?.elements?.languageName;
        if (!preset || !name) return;
        preset.addEventListener("change", () => {
          if (preset.value) name.value = preset.value;
        });
        name.addEventListener("input", () => {
          preset.value = [...preset.options].some((option) => option.value === name.value) ? name.value : "";
        });
      },
      buttons: [
        { action: "add", label: L("AddLanguage"), icon: "fas fa-plus", default: true,
          callback: (_event, button) => {
            const fields = button.form?.elements ?? {};
            return { name: fields.languageName?.value, conversation: fields.conversation?.checked, reading: fields.reading?.checked };
          } },
        { action: "cancel", label: game.i18n.localize("Cancel"), icon: "fas fa-times", callback: () => null }
      ]
    });
    if (!data || typeof data !== "object" || !actor.isOwner) return null;
    // Revalidate live items after closing the dialog. Never overwrite a current language.
    const plan = languageCreation(data, [...actor.items]);
    if (!plan.data) {
      ui.notifications.warn(L({ missingName: "MissingName", missingProficiency: "MissingProficiency", alreadyKnown: "AlreadyKnown" }[plan.reason]));
      return null;
    }
    return (await actor.createEmbeddedDocuments("Item", [plan.data]))[0] ?? null;
  } finally {
    lock.delete(actor);
  }
}
