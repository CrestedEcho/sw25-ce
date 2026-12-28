/** Stun consumes itself on the first Evasion check, irrespective of body
 * section. It is NOT a natural 2 and cannot award fumble XP. */
export function activeStun(actor) {
  return Array.from(actor?.effects??[]).find(e=>!e.disabled&&!e.isSuppressed&&!e.duration?.expired&&Array.from(e.statuses??[]).includes("stun"))??null;
}
export const stunnedEvasionResult=()=>({dice:[],natural:null,total:0,forcedFailure:"Stunned"});
