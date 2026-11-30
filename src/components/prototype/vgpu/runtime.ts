// The light lab's shared scene runtime: its state, the vocabulary of forms and
// palettes, and the requests that read and change it. The Effect UI lab
// (src/ui/islands/vgpu) polls it through an engine and changes it through
// Commands; nothing here holds UI state.
import { sceneFetch } from "./transport";
import { initialSettings, type SceneSettings } from "./scene-motion";

export type IntentSource = "browser" | "phone" | "terminal";
export type IntentDecision = { id:string; text:string; shape:string; color:string; speed:number; confidence:number; model:string; latencyMs:number; commands:readonly string[]; source:IntentSource; action?:string|undefined};
export type TraceEvent = { id:string; sequence?:number|undefined; messageId:string; at:number; from:string; to:string; type:string; status:string; payload:unknown };
export type RuntimeState = { engine?:"browser"|"native"|undefined; workerId?:string|undefined; connected:boolean; ticks:number; speed:number; amplitude:number; shape:string; color:string; paused:boolean; burst:number; startedAt:number; lastCommand:string; pid:number; sceneTime?:number|undefined; serverTime?:number|undefined; jevAvailable:boolean; lastIntent?:IntentDecision|undefined; events:readonly TraceEvent[] };
export const emptyRuntime:RuntimeState={connected:false,ticks:0,speed:1,amplitude:1,shape:"torus",color:"amber",paused:false,burst:0,startedAt:0,lastCommand:"scene start",pid:0,jevAvailable:false,events:[]};
export const palettes:Record<string,[number,number,number]>={amber:[1,.45,.19],violet:[.64,.43,1],cyan:[.24,.83,.85],rose:[1,.32,.47],ice:[.66,.85,1]};
export const forms=["torus","wave","sphere","galaxy","helix","lattice"];
export const formNames:Record<string,string>={torus:"Event horizon",wave:"Liquid memory",sphere:"The deep lens",galaxy:"Radiance field",helix:"Folded light",lattice:"Glass architecture"};

/** The scene settings a live view renders from the runtime's state. */
export function liveSettings(state:RuntimeState):SceneSettings{
  return {...initialSettings,speed:state.speed,amplitude:state.amplitude,shape:Math.max(0,forms.indexOf(state.shape)),color:palettes[state.color]||palettes.amber,paused:state.paused,burst:state.burst,...(state.sceneTime===undefined?{}:{sceneTime:state.sceneTime})};
}
export function elapsed(state:RuntimeState){const seconds=state.startedAt?Math.max(0,Math.floor(((state.connected?Date.now():state.serverTime||state.startedAt)-state.startedAt)/1000)):0;return `${String(Math.floor(seconds/60)).padStart(2,"0")}:${String(seconds%60).padStart(2,"0")}`;}

/** One compact state read; `cursor` carries the event cursor between reads. */
export type RuntimeCursor = { events:number; intent:string; stream:string };
export const initialCursor:RuntimeCursor={events:0,intent:"",stream:""};
export async function readRuntime(cursor:RuntimeCursor,signal:AbortSignal){
  const query=new URLSearchParams({compact:"1",after:String(cursor.events),intent:cursor.intent,stream:cursor.stream});
  const response=await sceneFetch(`/__scene/state?${query}`,{signal});
  if(!response.ok)throw Error("Scene unavailable");
  const value=await response.json();
  const reset=cursor.stream!==value.streamId;
  const next:RuntimeCursor={events:Number(value.eventCursor)||0,intent:"lastIntent"in value?value.lastIntent?.id||"":cursor.intent,stream:value.streamId};
  return {value:value as Partial<RuntimeState>,reset,cursor:next};
}
/** Folds a read into the state, keeping the last 96 trace events. */
export function mergeRuntime(previous:RuntimeState,value:Partial<RuntimeState>,reset:boolean):RuntimeState{
  const history=new Map((reset?[]:previous.events).map(event=>[event.id,event]));
  for(const event of value.events||[])history.set(event.id,event);
  return {...previous,...value,events:[...history.values()].slice(-96)};
}
export async function postScene(path:string,body:unknown){const response=await sceneFetch(`/__scene/${path}`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});const result=await response.json();if(!response.ok)throw new Error(result.error||"The scene could not receive this request.");return result;}
export async function interpretIntent(text:string,source:IntentSource):Promise<IntentDecision>{
  const result=await postScene("intent",{text,source});const decision=result.decision||result;
  if(decision.action==="no_match")throw new Error("That thought needs a different kind of worker. Try liquid glass, a gravitational horizon, a color, or a change in motion.");
  return decision as IntentDecision;
}
