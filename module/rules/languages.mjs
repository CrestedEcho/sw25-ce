/** Names of languages attested in SW2.5's race starting-language entries and creature language fields.
 * See Sword World knowledge base race entries (CR I, AR, BR etc.) and 2.5 monster records.
 * English names are document names, not translated UI keys: Polyglot and actor preparation use
 * exact item.name values. Existing/custom names are never normalized or migrated.
 * Creature-specific languages are included so a table can grant them when appropriate. This is
 * a name picker, not a rules grant: it doesn't infer fluency, eligibility, literacy or race choices.
 */
export const SW25_LANGUAGES = Object.freeze([
  "Trade Common", "Regional Dialect", "Regional Dialect (Dorden)",
  "Ancient Celestial", "Arcana", "Androscorpion", "Aviary", "Barbaric", "Basilisk",
  "Centaurian", "Daemonic", "Dragonic", "Drakish", "Dwarven", "Elvish", "Formica",
  "Giantish", "Gilman", "Grassrunner", "Lizardman", "Lykant", "Lycanthrope",
  "Magitech", "Merman", "Miakisian", "Minotaur", "Nosferatu", "Ogre", "Sea Animal",
  "Shadow", "Soleilian", "Sylvan", "Vargian", "Vulcan", "Youma"
]);

/** Build suggestions including any language items visible to the user in the world and actor.
 * Existing spellings are retained; only exact duplicate strings collapse in the picker.
 */
export function languageOptions(...collections) {
  const options = new Set(SW25_LANGUAGES);
  for (const items of collections) {
    for (const item of items ?? []) {
      if (item?.type !== "language" || typeof item.name !== "string" || !item.name.trim()) continue;
      options.add(item.name);
    }
  }
  return [...options].sort((a, b) => a.localeCompare(b, "en"));
}

/** Plan a new embedded native language Item; never rewrite/grant/recalculate unrelated data. */
export function languageCreation({ name, conversation = false, reading = false } = {}, items = []) {
  const entered = typeof name === "string" ? name.trim() : "";
  if (!entered) return { reason: "missingName" };
  if (!conversation && !reading) return { reason: "missingProficiency" };
  const match = items.find((item) => item?.type === "language" &&
    typeof item.name === "string" && item.name.trim().toLocaleLowerCase() === entered.toLocaleLowerCase());
  if (match) return { reason: "alreadyKnown" };
  return { data: { type: "language", name: entered, system: { conversation: Boolean(conversation), reading: Boolean(reading) } } };
}
