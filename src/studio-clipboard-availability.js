// A validated artwork probe, not a check for arbitrary clipboard data.
// Ignore stale asynchronous probes after focus changes or workspace closure.
export function createClipboardAvailability(probe,onChange){
 let generation=0,available=false;
 function publish(next){if(next!==available){available=next;onChange(next);}return next;}
 return {async refresh(){const ticket=++generation;let info=null;try{info=await probe();}catch{}if(ticket!==generation)return false;return publish(Number.isFinite(info?.width)&&info.width>0&&Number.isFinite(info?.height)&&info.height>0);},invalidate(){generation++;publish(false);}};
}
