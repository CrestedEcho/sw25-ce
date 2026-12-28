import test from "node:test";
import assert from "node:assert/strict";
import {postStatblockResult} from "../module/rules/sb-result.mjs";
test("fixed result is selected number only, dice detail GM-whisper with chosen total public",async()=>{
 let messages=[],rolls=0,mode="publicroll";
 globalThis.game={user:{id:"gm",isGM:true},users:[{id:"gm",isGM:true}],settings:{get:()=>mode}};
 globalThis.ChatMessage={getSpeaker:()=>({}),create:async d=>{messages.push(d);return d;}};
 globalThis.Roll=class {constructor(formula){this.formula=formula;}async evaluate(){rolls++;this.total=17;return this;}};
 await postStatblockResult({}, {label:"Damage",formula:"2d6 + 12",fixed:19,mode:"fixed"});assert.equal(rolls,0);assert.match(messages[0].content,/19/);assert.doesNotMatch(JSON.stringify(messages[0]),/2d6|12/);
 await postStatblockResult({}, {label:"Damage",formula:"2d6 + 12",fixed:19,mode:"dice"});assert.equal(rolls,1);
 assert.deepEqual(messages[1].whisper,["gm"]);assert.equal(messages[1].rolls[0].formula,"2d6 + 12");
 assert.deepEqual(messages[2].whisper,[]);assert.match(messages[2].content,/17/);assert.equal(messages[2].rolls,undefined);
 mode="gmroll";await postStatblockResult({}, {label:"Accuracy",formula:"2d6 + 12",fixed:19,mode:"dice"});
 assert.equal(rolls,2);assert.equal(messages.length,4);assert.deepEqual(messages[3].whisper,["gm"]);
});
