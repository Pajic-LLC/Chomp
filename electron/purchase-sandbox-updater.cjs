'use strict';
// Evaluation builds must never download or install the retail update channel.
function createSandboxUpdater({initialChannel,send}){
 let state={status:'unavailable',mode:'unavailable',channel:initialChannel,availableVersion:null,progress:0,products:[],error:null};
 const snapshot=()=>({...state});
 const setChannel=channel=>{state={...state,channel};send(snapshot());return snapshot();};
 const unsupported=()=>{throw Error('Updates are disabled in this isolated purchase evaluation build.');};
 return {getState:snapshot,check:async()=>snapshot(),download:unsupported,install:unsupported,start:()=>{},dispose:()=>{},setChannel,downloadSplit:unsupported,openSplitProduct:unsupported,skipSplit:unsupported,setProductTrack:unsupported};
}
module.exports={createSandboxUpdater};
