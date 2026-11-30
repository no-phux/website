// The local fabric the native light lab drives: hosts and sessions, how a poll
// folds into them, the requests that change them, and which views stay on
// screen while one leaves. The Effect UI fabric (src/ui/islands/vgpu) holds
// the state; these are its pure parts and its I/O.
import { sceneFetch } from "./transport";
import { reserveFabricOrder } from "./fabric-layout";

export type FabricHost={id:string;name:string;pid?:number|undefined;workerId?:string|undefined;engine?:"browser"|"native"|undefined;logical?:boolean|undefined;local:boolean;status?:string|undefined;parentHostId?:string|null|undefined};
export type FabricSession={id:string;hostId:string;name:string;kind:string;pid?:number|undefined;workerId?:string|undefined;engine?:"browser"|"native"|undefined;ticks:number;paused:boolean;connected:boolean;metrics:{readonly [key:string]:unknown};lastCommand?:string|undefined;recentlines?:readonly string[]|undefined;parentSessionId?:string|null|undefined};
export type FabricState={hosts:readonly FabricHost[];sessions:readonly FabricSession[]};
export type FabricRead=FabricState&{revision?:string;eventCursor?:number};
export const emptyFabric:FabricState={hosts:[],sessions:[]};

/** Folds a read into the state; a compact read may leave out lines it sent before. */
export function ingestFabric(previous:FabricState,next:FabricRead):FabricState{
  return {hosts:next.hosts,sessions:next.sessions.map(session=>{const recentlines=session.recentlines||previous.sessions.find(s=>s.id===session.id)?.recentlines;return recentlines?{...session,recentlines}:session;})};
}
/** A failed read: every host is unknown and every session disconnected, until the next one. */
export function fabricUnreachable(state:FabricState):FabricState{
  return {hosts:state.hosts.map(h=>({...h,status:"unknown"})),sessions:state.sessions.map(n=>({...n,connected:false}))};
}
export async function readFabric(cursor:{after:number;revision:string},signal?:AbortSignal):Promise<FabricRead|null>{
  const query=new URLSearchParams({compact:"1",after:String(cursor.after),revision:cursor.revision});
  const response=await sceneFetch(`/__scene/fabric?${query}`,signal?{signal}:{});
  if(!response.ok)throw Error("Fabric unavailable");
  return response.status===204?null:await response.json();
}

export type FabricRequest={path:string;body:unknown;method?:string};
async function mutate({path,body,method="POST"}:FabricRequest){
  const response=await sceneFetch(`/__scene/fabric/${path}`,{method,headers:{"content-type":"application/json"},body:JSON.stringify(body)});
  const result=await response.json();if(!response.ok)throw Error(result.error||"The process could not start.");return result;
}
/** Runs the requests in order, then reads the whole fabric again. */
export async function actOnFabric(requests:readonly FabricRequest[]):Promise<FabricRead|null>{
  for(const request of requests)await mutate(request);
  const response=await sceneFetch("/__scene/fabric?compact=1");
  return response.ok?await response.json():null;
}
export const fabricRequests={
  addSession:(state:FabricState,hostId="studio",parentSessionId?:string):FabricRequest[]=>[{path:"session",body:{hostId,parentSessionId,kind:state.sessions.filter(s=>s.id!=="scene").length%2?"signals":"compute"}}],
  addHost:(state:FabricState,parentHostId=state.hosts.at(-1)?.id||"studio"):FabricRequest[]=>[{path:"host",body:{parentHostId}}],
  command:(sessionId:string,action:string):FabricRequest[]=>[{path:"command",body:{sessionId,action}}],
  removeSession:(sessionId:string):FabricRequest[]=>[{path:"session",body:{sessionId},method:"DELETE"}],
  removeHost:(hostId:string):FabricRequest[]=>[{path:"host",body:{hostId},method:"DELETE"}],
  activate:():FabricRequest[]=>[{path:"session",body:{hostId:"studio",kind:"compute"}},{path:"session",body:{hostId:"studio",kind:"signals"}},{path:"host",body:{parentHostId:"studio"}}],
};

/** Views that left recently, kept briefly so their teardown can finish on screen. */
export type Presence<T>={painted:readonly T[];departing:readonly T[]};
export const emptyPresence=<T>():Presence<T>=>({painted:[],departing:[]});
/**
 * The next presence for `current`: items that just left join `departing`
 * (`left` names them, to expire after their teardown), items that came back
 * leave it, and the painted order keeps every slot stable.
 */
export function advancePresence<T extends {id:string}>(previous:Presence<T>,current:T[]):{presence:Presence<T>;left:string[]}{
  const ids=new Set(current.map(item=>item.id));
  const shown=previous.painted.filter(item=>!previous.departing.some(d=>d.id===item.id));
  const removed=shown.filter(item=>!ids.has(item.id));
  const departing=[...previous.departing.filter(item=>!ids.has(item.id)&&!removed.some(r=>r.id===item.id)),...removed];
  const lingering=[...departing,...current.filter(item=>!departing.some(d=>d.id===item.id))];
  return {presence:{painted:reserveFabricOrder(previous.painted,current,lingering),departing},left:removed.map(item=>item.id)};
}
export function expirePresence<T extends {id:string}>(presence:Presence<T>,id:string,current:T[]):Presence<T>{
  if(!presence.departing.some(item=>item.id===id))return presence;
  const departing=presence.departing.filter(item=>item.id!==id);
  return {departing,painted:presence.painted.filter(item=>item.id!==id||current.some(c=>c.id===id))};
}

/** The session and its ancestors within the fabric, root first. */
export function family(id:string,sessions:FabricSession[]):string[]{
  const parent=sessions.find(s=>s.id===id)?.parentSessionId;
  return parent&&parent!=="scene"?[...family(parent,sessions),id]:[id];
}
/** Shows a session with its ancestors, at most five views, dropping leaves that nothing shown needs. */
export function revealFamily(current:readonly string[],id:string,all:FabricSession[]):string[]{
  const required=new Set(family(id,all));
  if(required.size>5)return [...current];
  const next=[...current,...required].filter((key,i,keys)=>keys.indexOf(key)===i);
  while(next.length>5){
    const removable=next.findIndex(key=>!required.has(key)&&!all.some(s=>s.parentSessionId===key&&next.includes(s.id)));
    if(removable<0)break;
    next.splice(removable,1);
  }
  return next;
}
