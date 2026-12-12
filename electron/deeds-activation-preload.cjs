const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('activation',{
  activate:key=>ipcRenderer.invoke('deeds-activate',key),
  signIn:()=>ipcRenderer.invoke('deeds-sign-in'),
  signInBeta:()=>ipcRenderer.invoke('deeds-beta-sign-in'),
  importDeed:()=>ipcRenderer.invoke('deeds-import'),
  deviceRequest:()=>ipcRenderer.invoke('deeds-device-request'),
  retry:()=>ipcRenderer.invoke('deeds-retry'),
  check:()=>ipcRenderer.invoke('deeds-update-check'),
  download:()=>ipcRenderer.invoke('deeds-update-download'),
  install:()=>ipcRenderer.invoke('deeds-update-install')
});