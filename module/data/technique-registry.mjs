// Canonical technique metadata synchronized from sw25-compendium.
// Exact item type + canonical slug lookup; no passive modifications to owned Items.
export const TECHNIQUE_REGISTRY = {
  "alchemytech:armorust": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 6
    },
    "targetMax": 1,
    "manual": "Apply the selected rank penalty with a floor of zero Defense; do not let Defense become negative."
  },
  "alchemytech:barkmail": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 18
    },
    "targetMax": 1,
    "rankChanges": {
      "b": [
        {
          "key": "system.attributes.efppmod",
          "value": 1
        }
      ],
      "a": [
        {
          "key": "system.attributes.efppmod",
          "value": 2
        }
      ],
      "s": [
        {
          "key": "system.attributes.efppmod",
          "value": 4
        }
      ],
      "ss": [
        {
          "key": "system.attributes.efppmod",
          "value": 8
        }
      ]
    },
    "manual": "Verify chosen action, target and resistance; if resistance shortens the effect, use the resulting duration."
  },
  "alchemytech:barrier-field": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the chosen material card rank, target eligibility, resistance and any special or conditional effect using the item description."
  },
  "alchemytech:bind-ability": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 6
    },
    "targetMax": 1,
    "manual": "Limit the penalty to eligible unique skills; do not reduce resistance or monster base checks."
  },
  "alchemytech:clay-field": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the chosen material card rank, target eligibility, resistance and any special or conditional effect using the item description."
  },
  "alchemytech:combine-materials": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 18
    },
    "manual": "Resolve the allowed rank conversion and card quantities before paying for the next evocation."
  },
  "alchemytech:critical-ray": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "targetMax": 1,
    "rankChanges": {
      "b": [{"key":"system.cr","value":1}],
      "a": [{"key":"system.cr","value":2}],
      "s": [{"key":"system.cr","value":3}],
      "ss": [{"key":"system.cr","value":6}]
    },
    "manual": "Bonus applies only to the first qualifying physical weapon Power roll within one round. The effect is consumed when that roll is made; stat blocks require manual adjudication."
  },
  "alchemytech:crush-fang": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 6
    },
    "targetMax": 1,
    "rankChanges": {
      "b": [
        {
          "key": "system.attributes.efdmod",
          "value": -1
        }
      ],
      "a": [
        {
          "key": "system.attributes.efdmod",
          "value": -2
        }
      ],
      "s": [
        {
          "key": "system.attributes.efdmod",
          "value": -4
        }
      ],
      "ss": [
        {
          "key": "system.attributes.efdmod",
          "value": -10
        }
      ]
    },
    "manual": "Verify chosen action, target and resistance; if resistance shortens the effect, use the resulting duration."
  },
  "alchemytech:deluxe-materials": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 18
    },
    "manual": "Resolve the chosen material card rank, target eligibility, resistance and any special or conditional effect using the item description."
  },
  "alchemytech:dispel-needle": {
    "version": 1,
    "target": "selected",
    "targetMax": 1,
    "manual": "Select only removable technique/song/evocation/unique-skill effects, not spell/item effects."
  },
  "alchemytech:encyclopedia": {
    "version": 1,
    "target": "selected",
    "targetMax": 1,
    "manual": "Apply only to the next eligible Monster Knowledge check and consume then."
  },
  "alchemytech:flame-field": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the chosen material card rank, target eligibility, resistance and any special or conditional effect using the item description."
  },
  "alchemytech:heal-spray": {
    "version": 1,
    "target": "selected",
    "targetMax": 1,
    "rankInstant": {
      "b": {
        "hp": 3
      },
      "a": {
        "hp": 10
      },
      "s": {
        "hp": 20
      },
      "ss": {
        "hp": 50
      }
    }
  },
  "alchemytech:initiative-boost": {
    "version": 1,
    "target": "selected",
    "targetMax": 1,
    "manual": "Apply only to the appropriate initiative check in the eligible phase."
  },
  "alchemytech:instant-weapon": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 6
    },
    "targetMax": 1,
    "manual": "Create/choose the specified temporary weapon separately; do not edit permanent owned equipment."
  },
  "alchemytech:lean-force": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 18
    },
    "targetMax": 1,
    "manual": "Apply rank-dependent bonus only to magic damage, never magical healing."
  },
  "alchemytech:mana-sprout": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "targetMax": 1,
    "manual": "Track temporary MP separately from the permanent pool, consuming temporary points and discarding leftovers when it expires."
  },
  "alchemytech:manadown": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 6
    },
    "targetMax": 1,
    "manual": "Apply rank-dependent penalty only to dealt magic damage, not generic magic power or healing."
  },
  "alchemytech:mirage-daze": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 6
    },
    "targetMax": 1,
    "rankChanges": {
      "b": [],
      "a": [
        {
          "key": "system.attributes.efhitmod",
          "value": -1
        }
      ],
      "s": [
        {
          "key": "system.attributes.efhitmod",
          "value": -2
        }
      ],
      "ss": [
        {
          "key": "system.attributes.efhitmod",
          "value": -4
        }
      ]
    },
    "manual": "Verify chosen action, target and resistance; if resistance shortens the effect, use the resulting duration."
  },
  "alchemytech:paralyze-mist": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 6
    },
    "targetMax": 1,
    "rankChanges": {
      "b": [],
      "a": [
        {
          "key": "system.attributes.efdodgemod",
          "value": -1
        }
      ],
      "s": [
        {
          "key": "system.attributes.efdodgemod",
          "value": -2
        }
      ],
      "ss": [
        {
          "key": "system.attributes.efdodgemod",
          "value": -4
        }
      ]
    },
    "manual": "Verify chosen action, target and resistance; if resistance shortens the effect, use the resulting duration."
  },
  "alchemytech:poison-needle": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 6
    },
    "targetMax": 1,
    "manual": "Track the rank-based Poison damage at the caster’s turn end; do not apply universal damage."
  },
  "alchemytech:rest-field": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the chosen material card rank, target eligibility, resistance and any special or conditional effect using the item description."
  },
  "alchemytech:slash-field": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the chosen material card rank, target eligibility, resistance and any special or conditional effect using the item description."
  },
  "alchemytech:unlock-needle": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the chosen material card rank, target eligibility, resistance and any special or conditional effect using the item description."
  },
  "alchemytech:vivid-liquid": {
    "version": 1,
    "target": "selected",
    "targetMax": 1,
    "rankInstant": {
      "b": {
        "mp": 0
      },
      "a": {
        "mp": 3
      },
      "s": {
        "mp": 10
      },
      "ss": {
        "mp": 20
      }
    }
  },
  "alchemytech:vorpal-weapon": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 18
    },
    "targetMax": 1,
    "rankChanges": {
      "b": [
        {
          "key": "system.attributes.efdmod",
          "value": 1
        }
      ],
      "a": [
        {
          "key": "system.attributes.efdmod",
          "value": 2
        }
      ],
      "s": [
        {
          "key": "system.attributes.efdmod",
          "value": 3
        }
      ],
      "ss": [
        {
          "key": "system.attributes.efdmod",
          "value": 6
        }
      ]
    },
    "manual": "Verify chosen action, target and resistance; if resistance shortens the effect, use the resulting duration."
  },
  "barbarousskill:all-seeing-evil-eye": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:breath-of-light": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:chain-of-curses-art": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:daemonic-eyes": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:daemonic-roar-art": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:erosive-poisonous-breath-art": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:evil-eye-of-destruction": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:evil-eye-of-dissipation": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:evil-eye-of-exaltation": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:evil-eye-of-manipulation": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:evil-eye-of-petrification": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:evil-eye-of-revitalization": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:evil-eye-of-revivification": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:evil-eye-of-stagnation": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:evil-eye-of-the-soul-transfer": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:evil-eye-of-unlocking": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:fire-shield-arbor": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:fire-weapon-arbor": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:poisonous-tail": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:raw-deal-art": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "barbarousskill:soul-absorption-art": {
    "version": 1,
    "target": "selected",
    "manual": "Resolve the ancestry/section, selected skill rank, activation, resistance and any unique attack or state changes from the item description."
  },
  "enhancearts:animal-shape": {
    "version": 1,
    "target": "self",
    "duration": {
      "seconds": 3600
    },
    "manual": "Handle transformation and equipment restrictions without replacing the base actor."
  },
  "enhancearts:antibody": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 3
    },
    "manual": "Apply the +4 only to Poison/Disease Fortitude or Willpower checks, never general resistance."
  },
  "enhancearts:balloon-seed-shot": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 3
    },
    "manual": "Resolve the thrown weapon attack using the specified Enhancer check once per round."
  },
  "enhancearts:bear-muscle": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 3
    },
    "changes": [
      {
        "key": "system.abilities.str.efmodify",
        "value": 2
      }
    ]
  },
  "enhancearts:beetleskin": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 3
    },
    "changes": [
      {
        "key": "system.attributes.efppmod",
        "value": 2
      }
    ]
  },
  "enhancearts:cats-eyes": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 3
    },
    "changes": [
      {
        "key": "system.attributes.efhitmod",
        "value": 1
      }
    ]
  },
  "enhancearts:centaur-legs": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.abilities.agi.efvaluemodify",
        "value": 6
      }
    ],
    "manual": "For fixed-value NPCs/monsters, verify the stated Initiative and Evasion adjustment rather than assuming raw ability scores exist."
  },
  "enhancearts:chameleon-camouflage": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 3
    },
    "manual": "Resolve concealment/range and the Hide bonus manually; do not change token visibility automatically."
  },
  "enhancearts:chic-chick": {
    "version": 1,
    "target": "self",
    "duration": {
      "seconds": 3600
    },
    "manual": "Track jump and falling modifiers; do not add flight or universal defense."
  },
  "enhancearts:daemonfinger": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.abilities.dex.efvaluemodify",
        "value": 6
      }
    ],
    "manual": "For fixed-value NPCs/monsters, verify the fixed Accuracy adjustment manually."
  },
  "enhancearts:dragon-tail": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 18
    },
    "manual": "Confirm whether the actor already has a tail and choose the appropriate tail-only modifier/weapon."
  },
  "enhancearts:fenrirs-bite": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 18
    },
    "manual": "Use the bite weapon and Enhancer attack base once per round as appropriate."
  },
  "enhancearts:fire-breath": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 3
    },
    "manual": "The activation enables a separate major-action breath attack; do not deal damage merely by activating it."
  },
  "enhancearts:gazelle-feet": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 3
    },
    "changes": [
      {
        "key": "system.attributes.efdodgemod",
        "value": 1
      }
    ]
  },
  "enhancearts:giant-arms": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.abilities.str.efvaluemodify",
        "value": 12
      }
    ],
    "manual": "For fixed-value NPCs/monsters, verify the fixed damage adjustment manually."
  },
  "enhancearts:healthy-body": {
    "version": 1,
    "target": "self",
    "manual": "Select exactly one eligible Poison, Disease or Psychic effect; exclude Curse+Psychic."
  },
  "enhancearts:jii-prophecy": {
    "version": 1,
    "target": "self",
    "duration": {
      "seconds": 3600
    },
    "manual": "Apply only the specific Danger Sense modifier and resolve foreknowledge manually."
  },
  "enhancearts:kraken-stability": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 3
    },
    "manual": "Adjudicate throw/prone immunity and ground-contact conditions."
  },
  "enhancearts:meditation": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 3
    },
    "manual": "Apply +4 only to Psychic Willpower checks."
  },
  "enhancearts:owl-sight": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 18
    },
    "manual": "Track darkvision as a temporary condition; changes in token sight are GM-controlled."
  },
  "enhancearts:rabbit-ears": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 18
    },
    "manual": "Apply the stated modifier only to the two named checks."
  },
  "enhancearts:recovery": {
    "version": 1,
    "target": "self",
    "instant": {
      "healPerClass": "Enhancer"
    },
    "oncePerRound": true
  },
  "enhancearts:scale-leggings": {
    "version": 1,
    "target": "self",
    "duration": {
      "seconds": 3600
    },
    "manual": "Apply water movement and breathing constraints as stated."
  },
  "enhancearts:sphinx-knowledge": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.abilities.int.efvaluemodify",
        "value": 6
      }
    ],
    "manual": "For fixed-value NPCs/monsters, apply the appropriate fixed-value Magic Power or other intelligence-based adjustment manually."
  },
  "enhancearts:spider-web": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 18
    },
    "manual": "Confirm the technique-specific trigger and resolve its non-numeric or conditional behavior from the item description; no general modifier is implied."
  },
  "enhancearts:strider-walk": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 18
    },
    "manual": "Resolve eligible surface movement and Full Move restriction."
  },
  "enhancearts:strong-blood": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 3
    },
    "manual": "Reduce only Fire and Water/Ice damage by 5; do not grant universal damage reduction."
  },
  "enhancearts:titans-foot": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "manual": "Confirm the technique-specific trigger and resolve its non-numeric or conditional behavior from the item description; no general modifier is implied."
  },
  "enhancearts:troll-vitals": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 3
    },
    "changes": [
      {
        "key": "system.attributes.efmppmod",
        "value": 4
      }
    ]
  },
  "enhancearts:wide-wings": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 18
    },
    "manual": "Track flight and the appropriate flying speed, not ground movement."
  },
  "essenceweave:abyss-exploration-techniques": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 60
    },
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "essenceweave:affliction-ward": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "essenceweave:binding-technique-enhancement": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "essenceweave:dark-life": {
    "version": 1,
    "target": "selected",
    "manual": "Apply the optional HP cost after seeing the specified eligible roll; do not automatically modify every resistance/evasion check."
  },
  "essenceweave:dark-magic-techniques": {
    "version": 1,
    "target": "selected",
    "manual": "Apply the optional HP cost after the eligible roll and preserve the Death Check exclusion."
  },
  "essenceweave:dual-weaving": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "essenceweave:essence-focus": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 3
    },
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "essenceweave:evil-banishing-light-bullet": {
    "version": 1,
    "target": "selected",
    "targetMax": 1,
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "essenceweave:evil-banishing-light-lance": {
    "version": 1,
    "target": "selected",
    "targetMax": 1,
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "essenceweave:heavy-throws": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "essenceweave:levitation-technique": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 6
    },
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "essenceweave:long-range-technique": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "essenceweave:mass-looting": {
    "version": 1,
    "target": "selected",
    "manual": "Handle the qualifying always-obtained low-price loot manually; the plain Loot roll does not allocate loot."
  },
  "essenceweave:mind-binding-technique-i": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "targetMax": 1,
    "changes": [
      {
        "key": "system.attributes.efdodgemod",
        "value": -1
      }
    ],
    "stackGroup": "mind-binding",
    "manual": "Check non-overlap with higher Mind Binding tiers and the separate Binding Technique Enhancement before applying."
  },
  "essenceweave:mind-binding-technique-ii": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "targetMax": 1,
    "manual": "Apply the penalty only to qualifying active opposed checks and avoid overlapping other Mind Binding tiers."
  },
  "essenceweave:mind-binding-technique-iii": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "targetMax": 1,
    "manual": "Apply the correct action-check-only penalty and avoid overlapping other Mind Binding tiers."
  },
  "essenceweave:monster-watch": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "essenceweave:pull-of-soul-tethers": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "essenceweave:soul-protection-seal": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "targetMax": 1,
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "essenceweave:soul-tethers-hands-i": {
    "version": 1,
    "target": "self",
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "essenceweave:soul-tethers-hands-ii": {
    "version": 1,
    "target": "self",
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "essenceweave:spectral-curve": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "essenceweave:spectral-protective-circle": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 3
    },
    "targetMax": 1,
    "manual": "Apply the special reduction for the creature classifications in the item description, not a universally larger modifier."
  },
  "essenceweave:spectral-throw": {
    "version": 1,
    "target": "selected",
    "targetMax": 1,
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "essenceweave:strong-throws": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "essenceweave:type-infusion-roar": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 3
    },
    "targetMax": 1,
    "manual": "Apply the weapon attack type/magical conversion only to qualifying attacks during the effect."
  },
  "essenceweave:type-infusion-tear": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 3
    },
    "targetMax": 1,
    "manual": "Apply the weapon attack type/magical conversion only to qualifying attacks during the effect."
  },
  "essenceweave:universal-manipulation": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm the target, prerequisite, rolled/capped HP cost as applicable, resistance and any attack-type or conditional effect described."
  },
  "infusion:active-combat-feats-use": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:all-out-attack": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:body-effects-continuation-i": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:body-effects-continuation-ii": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:casting-magic": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:chain-of-curses": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:core-of-holding": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:cross-strike": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:daemonic-mastery-success-value": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:daemonic-roar": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:darkvision": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:deadly-poison": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:enhanced-evil-eye-a": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:enhanced-evil-eye-s": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:enhanced-evil-eye-ss": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:enhanced-magic-sword-a": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:enhanced-magic-sword-s": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:enhanced-magic-sword-ss": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:erosive-poisonous-breath": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:evil-eye-destruction-control": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:evil-eye-free-mp": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:evil-eye-half-mp": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:evil-eye-mutation-i": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:evil-eye-mutation-ii": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:evil-eye-success-value-amplification": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:experienced-heritor": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:great-daemonic-mastery-success-value": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:heritors-eyes": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:innate-weapons-mastery-a": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:innate-weapons-mastery-s": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:innate-weapons-mastery-ss": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:magic-sword-absorption": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:magic-sword-reforged": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:magic-sword-reinforced": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:mana-release": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:meticulous-infusion-mastery": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:mobile-shooting": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:natural-aspect": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:otherworldly-behavior": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:radiant-breath": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:raw-deal": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:realm-of-the-malevolent-one": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:resilient-core-i": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:resilient-core-ii": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:resilient-core-mastery": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:scorpion-attitude-control": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:second-evil-eye": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:section-quick-reaction-i": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:section-quick-reaction-ii": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:shining-light-breath": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:soul-absorption": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:stronger-poison": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:technique-infusion": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:tenacious-infusion-i": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:tenacious-infusion-ii": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:tenacious-infusion-mastery": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:titanic-physique": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:warrior-type-classes-use": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "infusion:weakening-venom": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the Heritor ancestry, current form, prerequisite and applicable section. Apply the stated section-specific change, not a global actor modifier."
  },
  "magicalsong:ambience": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "changes": [
      {
        "key": "system.attributes.efhitmod",
        "value": -1
      }
    ],
    "manual": "Confirm range, listener eligibility and resistance; effects last only while the song is sustained."
  },
  "magicalsong:autumn-harvest": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm eligible recipients and once-per-recipient-per-day limit. Do not restore MP of excluded categories.",
    "targetMax": 1,
    "powerResult": "mp",
    "powerRate": 0,
    "critical": 13,
    "checkRequired": true
  },
  "magicalsong:ballad": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "changes": [
      {
        "key": "system.attributes.efdodgemod",
        "value": -1
      }
    ],
    "manual": "Confirm range, listener eligibility and resistance; effects last only while the song is sustained."
  },
  "magicalsong:banquet-of-flowers": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm eligible recipients and once-per-recipient-per-day limit. Do not restore MP of excluded categories.",
    "targetMax": 3,
    "powerResult": "mp",
    "powerRate": 10,
    "critical": 13,
    "checkRequired": true
  },
  "magicalsong:beasts-roar": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm recipients and resistance; apply only the proper resisted/unresisted result.",
    "targetMax": 3,
    "powerResult": "magicDamage",
    "powerRate": 20,
    "critical": 10,
    "checkRequired": true
  },
  "magicalsong:blue-moon-light": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm eligible recipients and once-per-recipient-per-day limit. Do not restore MP of excluded categories.",
    "targetMax": 5,
    "powerResult": "mp",
    "powerRate": 20,
    "critical": 13,
    "checkRequired": true
  },
  "magicalsong:break": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "changes": [
      {
        "key": "system.effect.vitres",
        "value": -1
      },
      {
        "key": "system.effect.mndres",
        "value": -1
      }
    ],
    "manual": "Confirm range, listener eligibility and resistance; effects last only while the song is sustained."
  },
  "magicalsong:breath-of-the-meadows": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm eligible living recipients; healing limits are per recipient (once per hour). Do not heal excluded creature categories.",
    "targetMax": 3,
    "powerResult": "hp",
    "powerRate": 30,
    "critical": 13,
    "checkRequired": true
  },
  "magicalsong:bright-sunshine": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm eligible living recipients; healing limits are per recipient (once per day). Do not heal excluded creature categories.",
    "targetMax": 5,
    "powerResult": "hp",
    "powerRate": 40,
    "critical": 13,
    "checkRequired": true
  },
  "magicalsong:cacophony": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "changes": [
      {
        "key": "system.attributes.efmckall",
        "value": -1
      }
    ],
    "manual": "Confirm range, listener eligibility and resistance; effects last only while the song is sustained."
  },
  "magicalsong:charming": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "manual": "Confirm hearing, eligibility, required Rhythm, resistance and ongoing performance; adjudicate the remaining effect as described on the item."
  },
  "magicalsong:chorus": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "manual": "Confirm hearing, eligibility, required Rhythm, resistance and ongoing performance; adjudicate the remaining effect as described on the item."
  },
  "magicalsong:clap": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "manual": "Confirm hearing, eligibility, required Rhythm, resistance and ongoing performance; adjudicate the remaining effect as described on the item."
  },
  "magicalsong:curiosity": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "manual": "Confirm hearing, eligibility, required Rhythm, resistance and ongoing performance; adjudicate the remaining effect as described on the item."
  },
  "magicalsong:dance": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "manual": "Check the Grappler-specific exception before applying accuracy/evasion penalties."
  },
  "magicalsong:dance-of-the-fire-dragon": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm recipients and resistance; apply only the proper resisted/unresisted result.",
    "targetMax": 5,
    "powerResult": "magicDamage",
    "powerRate": 30,
    "critical": 10,
    "checkRequired": true
  },
  "magicalsong:dare": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "manual": "Confirm hearing, eligibility, required Rhythm, resistance and ongoing performance; adjudicate the remaining effect as described on the item."
  },
  "magicalsong:early-bird": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "manual": "Compare the relevant effect success value when awakening magical sleep."
  },
  "magicalsong:elements": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "manual": "Choose the eligible damage type and apply only to that type."
  },
  "magicalsong:fall": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "manual": "Confirm hearing, eligibility, required Rhythm, resistance and ongoing performance; adjudicate the remaining effect as described on the item."
  },
  "magicalsong:lazy": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "changes": [
      {
        "key": "system.effect.allsk",
        "value": -1
      }
    ],
    "manual": "Confirm range, listener eligibility and resistance; effects last only while the song is sustained."
  },
  "magicalsong:love-song": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "manual": "Confirm hearing, eligibility, required Rhythm, resistance and ongoing performance; adjudicate the remaining effect as described on the item."
  },
  "magicalsong:lullaby": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "manual": "Resolve sleep/drowsiness conditions and duration; do not silently alter unrelated status effects."
  },
  "magicalsong:morale": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "changes": [
      {
        "key": "system.attributes.efhitmod",
        "value": 1
      }
    ],
    "manual": "Confirm range, listener eligibility and resistance; effects last only while the song is sustained."
  },
  "magicalsong:nostalgia": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "manual": "Confirm hearing, eligibility, required Rhythm, resistance and ongoing performance; adjudicate the remaining effect as described on the item."
  },
  "magicalsong:reduction": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "manual": "Apply only to spell MP costs, respecting minimum and metamagic ordering; not a global MP reduction."
  },
  "magicalsong:requiem": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "manual": "Confirm Undead eligibility; avoid an unconditional blanket penalty."
  },
  "magicalsong:resistance": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "changes": [
      {
        "key": "system.effect.vitres",
        "value": 1
      },
      {
        "key": "system.effect.mndres",
        "value": 1
      }
    ],
    "manual": "Confirm range, listener eligibility and resistance; effects last only while the song is sustained."
  },
  "magicalsong:roar-of-the-water-dragon": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm recipients and resistance; apply only the proper resisted/unresisted result.",
    "targetMax": 5,
    "powerResult": "magicDamage",
    "powerRate": 30,
    "critical": 10,
    "checkRequired": true
  },
  "magicalsong:screaming-snake-pit-symphony": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm recipients and resistance; apply only the proper resisted/unresisted result.",
    "targetMax": 3,
    "powerResult": "magicDamage",
    "powerRate": 20,
    "critical": 10,
    "checkRequired": true
  },
  "magicalsong:spring-breeze": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm recipients and resistance; apply only the proper resisted/unresisted result.",
    "targetMax": 1,
    "powerResult": "magicDamage",
    "powerRate": 10,
    "critical": 10,
    "checkRequired": true
  },
  "magicalsong:summer-vitality": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm eligible living recipients; healing limits are per recipient (once per hour). Do not heal excluded creature categories.",
    "targetMax": 1,
    "powerResult": "hp",
    "powerRate": 20,
    "critical": 13,
    "checkRequired": true
  },
  "magicalsong:summon-fish": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "manual": "Confirm hearing, eligibility, required Rhythm, resistance and ongoing performance; adjudicate the remaining effect as described on the item."
  },
  "magicalsong:summon-small-animals": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "manual": "Confirm hearing, eligibility, required Rhythm, resistance and ongoing performance; adjudicate the remaining effect as described on the item."
  },
  "magicalsong:trance": {
    "version": 1,
    "target": "selected",
    "duration": {
      "sustained": true
    },
    "changes": [
      {
        "key": "system.attributes.efmckall",
        "value": 1
      }
    ],
    "manual": "Confirm range, listener eligibility and resistance; effects last only while the song is sustained."
  },
  "magicalsong:winters-chill": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm recipients and resistance; apply only the proper resisted/unresisted result.",
    "targetMax": 1,
    "powerResult": "magicDamage",
    "powerRate": 10,
    "critical": 10,
    "checkRequired": true
  },
  "phasearea:earthly-domain-cursed-snake-eyes": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Resolve the trigger on qualifying double-one rolls in range."
  },
  "phasearea:earthly-domain-footfalls": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Verify the domain and eligible target under the Geomancer rules, then adjudicate the selected Qi expenditure and any special result."
  },
  "phasearea:earthly-domain-healing-earth": {
    "version": 1,
    "target": "selected",
    "instant": {
      "hpPerQi": 2
    },
    "daily": true,
    "manual": "Confirm the eligible target under the current domain rules before applying. Qi and the numeric result are calculated separately."
  },
  "phasearea:earthly-domain-liquidation": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Verify the domain and eligible target under the Geomancer rules, then adjudicate the selected Qi expenditure and any special result."
  },
  "phasearea:earthly-domain-mirage": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Select the permitted damage type; apply reduction only against it."
  },
  "phasearea:earthly-domain-mountain-rapture": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm the specific HP/unconscious state and resolve awakening and recovery."
  },
  "phasearea:earthly-domain-quicksand": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Choose the Qi amount and account for the tiered movement and evasion restrictions."
  },
  "phasearea:earthly-domain-sand-shield": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "qiChanges": [
      {
        "key": "system.attributes.efppmod",
        "perQi": 2
      }
    ],
    "manual": "Confirm the eligible target under the current domain rules before applying. Qi and the numeric result are calculated separately."
  },
  "phasearea:earthly-domain-shifting-energies": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Verify the domain and eligible target under the Geomancer rules, then adjudicate the selected Qi expenditure and any special result."
  },
  "phasearea:heavenly-domain-deflecting-skies": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Verify the domain and eligible target under the Geomancer rules, then adjudicate the selected Qi expenditure and any special result."
  },
  "phasearea:heavenly-domain-descending-thunder": {
    "version": 1,
    "target": "selected",
    "instant": {
      "damagePerQi": 2
    },
    "manual": "Confirm the eligible target under the current domain rules before applying. Qi and the numeric result are calculated separately."
  },
  "phasearea:heavenly-domain-guiding-winds": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Apply accuracy only to ranged attacks, not melee."
  },
  "phasearea:heavenly-domain-invisible-pavilion": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Verify the domain and eligible target under the Geomancer rules, then adjudicate the selected Qi expenditure and any special result."
  },
  "phasearea:heavenly-domain-karma": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Apply feedback damage only after the specified dealt-damage trigger."
  },
  "phasearea:heavenly-domain-mana-break": {
    "version": 1,
    "target": "selected",
    "instant": {
      "mpPerQi": -2
    },
    "manual": "Confirm the eligible target under the current domain rules before applying. Qi and the numeric result are calculated separately."
  },
  "phasearea:heavenly-domain-stigmata": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Verify the domain and eligible target under the Geomancer rules, then adjudicate the selected Qi expenditure and any special result."
  },
  "phasearea:heavenly-domain-way-of-the-north-star": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Verify the domain and eligible target under the Geomancer rules, then adjudicate the selected Qi expenditure and any special result."
  },
  "phasearea:heavenly-domain-wrath-of-tenma": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Increase only dealt magic damage (not healing) by Qi spent."
  },
  "phasearea:spirit-domain-after-image": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Verify the domain and eligible target under the Geomancer rules, then adjudicate the selected Qi expenditure and any special result."
  },
  "phasearea:spirit-domain-determination": {
    "version": 1,
    "target": "selected",
    "manual": "Choose the valid effect and compare the Qi-derived success value."
  },
  "phasearea:spirit-domain-dream-eater": {
    "version": 1,
    "target": "selected",
    "instant": {
      "damagePerQi": 2
    },
    "manual": "Confirm the eligible target under the current domain rules before applying. Qi and the numeric result are calculated separately."
  },
  "phasearea:spirit-domain-mana-siphon": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "qiChanges": [
      {
        "key": "system.effect.allmgp",
        "perQi": -1
      }
    ],
    "manual": "Use the selected Qi amount to reduce Magic Power only, not a broad skill modifier."
  },
  "phasearea:spirit-domain-mirrored-soul": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Verify the domain and eligible target under the Geomancer rules, then adjudicate the selected Qi expenditure and any special result."
  },
  "phasearea:spirit-domain-refresh": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "instant": {
      "mpPerQi": 1,
      "mpCapFraction": 0.5
    },
    "daily": true,
    "manual": "Confirm the eligible target under the current domain rules before applying. Qi and the numeric result are calculated separately."
  },
  "phasearea:spirit-domain-sundered-soul": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Apply the Qi-based penalty only to HP/MP recovery events."
  },
  "phasearea:spirit-domain-terror": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Reduce qualifying damage from this target specifically to the Geomancer."
  },
  "phasearea:spirit-domain-vanishment": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Verify the domain and eligible target under the Geomancer rules, then adjudicate the selected Qi expenditure and any special result."
  },
  "ridingtrick:attack-obstruction": {
    "version": 1,
    "target": "selected",
    "duration": {
      "condition": "mounted"
    },
    "changes": [
      {
        "key": "system.attributes.efdodgemod",
        "value": 1
      }
    ],
    "manual": "Verify each selected recipient is a mounted jockey or passenger and remove when that recipient dismounts."
  },
  "ridingtrick:balance": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:charge": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:elevated-attack": {
    "version": 1,
    "target": "self",
    "duration": {
      "condition": "mounted"
    },
    "changes": [
      {
        "key": "system.attributes.efdmod",
        "value": 1
      }
    ],
    "manual": "Verify the actor is mounted; the damage bonus applies to the jockey’s physical attacks."
  },
  "ridingtrick:enhance-mount": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:greater-elevated-attack": {
    "version": 1,
    "target": "self",
    "duration": {
      "condition": "mounted"
    },
    "changes": [
      {
        "key": "system.attributes.efdmod",
        "value": 2
      }
    ],
    "manual": "Apply the incremental +2 over both prerequisites, never the cumulative value twice."
  },
  "ridingtrick:hp-enhancement": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:improved-attack-obstruction": {
    "version": 1,
    "target": "selected",
    "duration": {
      "condition": "mounted"
    },
    "changes": [
      {
        "key": "system.attributes.efdodgemod",
        "value": 1
      }
    ],
    "manual": "Verify only the incremental +1 is applied in addition to the prerequisite, not +2 twice."
  },
  "ridingtrick:improved-elevated-attack": {
    "version": 1,
    "target": "self",
    "duration": {
      "condition": "mounted"
    },
    "changes": [
      {
        "key": "system.attributes.efdmod",
        "value": 1
      }
    ],
    "manual": "Apply the incremental +1 over the prerequisite, never the cumulative value twice."
  },
  "ridingtrick:improved-enhance-mount": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:improved-hp-enhancement": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:improved-magic-command": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:instant-magic-command": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:intimidation": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:limit-drive": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:lions-fury": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:magic-command": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:mind-to-mind": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:mounted-command": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:mounts-devotion": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:orochis-fury": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:overdrive": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:remote-command": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:riding-as-one": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:search-command": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:steady-command": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:super-charge": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:tandem": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:trample": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:unique-skill-perfect-release": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "ridingtrick:unique-skill-release": {
    "version": 1,
    "target": "selected",
    "manual": "Verify the mount, its type and affected sections/passengers. This stunt changes mount-specific mechanics; apply under the stated mounted conditions."
  },
  "tactics:careful-guard-i": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "manual": "Damage reduction excludes Poison, Disease and Curse; adjudicate per damage instance."
  },
  "tactics:careful-guard-ii": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "manual": "Damage reduction excludes Poison, Disease and Curse; adjudicate per damage instance."
  },
  "tactics:concentration-i": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "manual": "Apply only to the next qualifying single spellcasting check and consume."
  },
  "tactics:concentration-ii": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "manual": "Apply only to the next qualifying single spellcasting check and consume."
  },
  "tactics:defiant-stand-i": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Confirm the stratagem line/rank or maneuver trigger and legal recipients; adjudicate the remaining effect from the item description."
  },
  "tactics:defiant-stand-ii": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm the stratagem line/rank or maneuver trigger and legal recipients; adjudicate the remaining effect from the item description."
  },
  "tactics:defiant-stand-iii": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm the stratagem line/rank or maneuver trigger and legal recipients; adjudicate the remaining effect from the item description."
  },
  "tactics:defiant-stand-iv": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm the stratagem line/rank or maneuver trigger and legal recipients; adjudicate the remaining effect from the item description."
  },
  "tactics:defiant-stand-v-aetheric-spring": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Confirm the stratagem line/rank or maneuver trigger and legal recipients; adjudicate the remaining effect from the item description."
  },
  "tactics:defiant-stand-v-overflowing-life": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm the stratagem line/rank or maneuver trigger and legal recipients; adjudicate the remaining effect from the item description."
  },
  "tactics:efficiency-i": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "manual": "Choose damage or healing and apply only to one qualifying spell target."
  },
  "tactics:efficiency-ii": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "manual": "Choose damage or healing and apply only to one qualifying spell target."
  },
  "tactics:finding-flaws": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Apply the extra damage only against detected qualifying weak points."
  },
  "tactics:flowing-fortunes-i": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Bonus is consumed by the first Evasion check, rather than persisting for all checks in the round."
  },
  "tactics:flowing-fortunes-ii": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efdodgemod",
        "value": 1
      }
    ],
    "stackGroup": "stratagem",
    "manual": "Confirm eligible recipients and legal current stratagem/rank; do not stack conflicting stratagems."
  },
  "tactics:flowing-fortunes-iii": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efdodgemod",
        "value": 2
      }
    ],
    "stackGroup": "stratagem",
    "manual": "Confirm eligible recipients and legal current stratagem/rank; do not stack conflicting stratagems."
  },
  "tactics:flowing-fortunes-iv": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efdodgemod",
        "value": 2
      }
    ],
    "stackGroup": "stratagem",
    "manual": "Confirm eligible recipients and legal current stratagem/rank; do not stack conflicting stratagems."
  },
  "tactics:flowing-fortunes-v": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efdodgemod",
        "value": 4
      }
    ],
    "stackGroup": "stratagem",
    "manual": "Confirm eligible recipients and legal current stratagem/rank; do not stack conflicting stratagems."
  },
  "tactics:foresight-i": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efdodgemod",
        "value": 3
      }
    ]
  },
  "tactics:foresight-ii": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efdodgemod",
        "value": 5
      }
    ]
  },
  "tactics:godspeed-stance": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Apply both normal and Limited Move changes in their correct context."
  },
  "tactics:great-challenge": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Handle target choice, forced attack behavior and legal stratagem conditions manually."
  },
  "tactics:hymn-of-the-brave": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "manual": "Connect the stratagem to the selected spellsong and its legal targets."
  },
  "tactics:injury-assessment": {
    "version": 1,
    "target": "selected",
    "manual": "Trigger the bonus recovery only on eligible recovery events."
  },
  "tactics:ironclad-defense-i": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efppmod",
        "value": 1
      }
    ],
    "stackGroup": "stratagem",
    "manual": "Confirm eligible recipients and legal current stratagem/rank; do not stack conflicting stratagems."
  },
  "tactics:ironclad-defense-ii-iron-armor": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm the stratagem line/rank or maneuver trigger and legal recipients; adjudicate the remaining effect from the item description."
  },
  "tactics:ironclad-defense-ii-solid-form": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efppmod",
        "value": 2
      }
    ],
    "stackGroup": "stratagem",
    "manual": "Confirm eligible recipients and legal current stratagem/rank; do not stack conflicting stratagems."
  },
  "tactics:ironclad-defense-iii-armored-core": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm the stratagem line/rank or maneuver trigger and legal recipients; adjudicate the remaining effect from the item description."
  },
  "tactics:ironclad-defense-iii-steel-armor": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efppmod",
        "value": 3
      }
    ],
    "stackGroup": "stratagem",
    "manual": "Confirm eligible recipients and legal current stratagem/rank; do not stack conflicting stratagems."
  },
  "tactics:ironclad-defense-iv-castle-armor": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efppmod",
        "value": 3
      }
    ],
    "stackGroup": "stratagem",
    "manual": "Confirm eligible recipients and legal current stratagem/rank; do not stack conflicting stratagems."
  },
  "tactics:ironclad-defense-iv-mirror-shield": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm the stratagem line/rank or maneuver trigger and legal recipients; adjudicate the remaining effect from the item description."
  },
  "tactics:ironclad-defense-v-giant-wall": {
    "version": 1,
    "target": "selected",
    "manual": "Damage reduction excludes Poison, Disease and Curse; adjudicate per damage instance."
  },
  "tactics:ironclad-defense-v-steel-citadel": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efppmod",
        "value": 7
      }
    ],
    "stackGroup": "stratagem",
    "manual": "Confirm eligible recipients and legal current stratagem/rank; do not stack conflicting stratagems."
  },
  "tactics:resistance-i": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "manual": "Confirm the stratagem line/rank or maneuver trigger and legal recipients; adjudicate the remaining effect from the item description."
  },
  "tactics:resistance-ii": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "manual": "Confirm the stratagem line/rank or maneuver trigger and legal recipients; adjudicate the remaining effect from the item description."
  },
  "tactics:secret-revival": {
    "version": 1,
    "target": "selected",
    "manual": "Confirm the stratagem line/rank or maneuver trigger and legal recipients; adjudicate the remaining effect from the item description."
  },
  "tactics:solid-line": {
    "version": 1,
    "target": "self",
    "manual": "Confirm the requisite healing event occurred before granting Edge."
  },
  "tactics:strategic-ingenuity": {
    "version": 1,
    "target": "self",
    "manual": "Choose the alternative Tactician plus Intelligence initiative basis in the initiative roll."
  },
  "tactics:surging-offense-i": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efdmod",
        "value": 1
      }
    ],
    "stackGroup": "stratagem",
    "manual": "Confirm eligible recipients and legal current stratagem/rank; do not stack conflicting stratagems."
  },
  "tactics:surging-offense-ii-raging-flame": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efdmod",
        "value": 2
      }
    ],
    "stackGroup": "stratagem",
    "manual": "Confirm eligible recipients and legal current stratagem/rank; do not stack conflicting stratagems."
  },
  "tactics:surging-offense-ii-whirlwind": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efhitmod",
        "value": 1
      }
    ],
    "stackGroup": "stratagem",
    "manual": "Confirm eligible recipients and legal current stratagem/rank; do not stack conflicting stratagems."
  },
  "tactics:surging-offense-iii-roaring-flame": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efdmod",
        "value": 3
      }
    ],
    "stackGroup": "stratagem",
    "manual": "Confirm eligible recipients and legal current stratagem/rank; do not stack conflicting stratagems."
  },
  "tactics:surging-offense-iii-true-aim": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efhitmod",
        "value": 1
      },
      {
        "key": "system.attributes.efdmod",
        "value": 1
      }
    ],
    "stackGroup": "stratagem",
    "manual": "Confirm eligible recipients and legal current stratagem/rank; do not stack conflicting stratagems."
  },
  "tactics:surging-offense-iv-blaze": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efdmod",
        "value": 3
      }
    ],
    "stackGroup": "stratagem",
    "manual": "Confirm eligible recipients and legal current stratagem/rank; do not stack conflicting stratagems."
  },
  "tactics:surging-offense-iv-radiant-strikes": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efhitmod",
        "value": 1
      },
      {
        "key": "system.attributes.efdmod",
        "value": 1
      }
    ],
    "stackGroup": "stratagem",
    "manual": "Confirm eligible recipients and legal current stratagem/rank; do not stack conflicting stratagems."
  },
  "tactics:surging-offense-v-hellfire": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efdmod",
        "value": 6
      }
    ],
    "stackGroup": "stratagem",
    "manual": "Confirm eligible recipients and legal current stratagem/rank; do not stack conflicting stratagems."
  },
  "tactics:surging-offense-v-typhoon": {
    "version": 1,
    "target": "selected",
    "duration": {
      "rounds": 1
    },
    "changes": [
      {
        "key": "system.attributes.efhitmod",
        "value": 2
      },
      {
        "key": "system.attributes.efdmod",
        "value": 2
      }
    ],
    "stackGroup": "stratagem",
    "manual": "Confirm eligible recipients and legal current stratagem/rank; do not stack conflicting stratagems."
  },
  "tactics:sweeping-victory": {
    "version": 1,
    "target": "self",
    "manual": "Confirm the qualifying defeat occurred before granting Edge."
  },
  "tactics:unexpected-blow-i": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "manual": "Confirm the stratagem line/rank or maneuver trigger and legal recipients; adjudicate the remaining effect from the item description."
  },
  "tactics:unexpected-blow-ii": {
    "version": 1,
    "target": "self",
    "duration": {
      "rounds": 1
    },
    "manual": "Confirm the stratagem line/rank or maneuver trigger and legal recipients; adjudicate the remaining effect from the item description."
  }
};
