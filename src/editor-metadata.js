import {defaultMetadataDraft} from './metadata-form.js';
import {limits} from './project-metadata.js';
import {mountMetadataWorkspace} from './metadata-workspace.js';
import {readCameraMetadata} from './camera-metadata.js';
import {parseSidecar} from './metadata-import.js';
export function mountArtworkMetadata({api,onVisibilityChange=()=>{}}){
 const ui=mountMetadataWorkspace({title:'Image metadata',description:'Inspect a source image and save a separate metadata copy. The original stays unchanged.',primary:'Save XMP',limits,actions:[{id:'pick',label:'Choose image…'},{id:'import',label:'Import XMP…'},{id:'jpeg',label:'Save JPEG copy…'}],onClose:onVisibilityChange});let source=null,record={},busy=false;
 function state(){ui.setState({ready:!!source,working:busy});ui.dialog.querySelector('[data-primary]').disabled=busy||!source||!api?.editorMetadataSaveSidecar;ui.setActionEnabled('pick',!busy&&!!api?.editorMetadataPick);ui.setActionEnabled('import',!!source&&!busy&&!!api?.editorMetadataOpenSidecar);ui.setActionEnabled('jpeg',source?.format==='jpg'&&!busy&&!!api?.editorMetadataSaveEmbedded);}
 async function run(fn){if(busy)return;busy=true;state();try{await fn();}catch(e){ui.status(e.message,true);}finally{busy=false;state();}}
 ui.onAction('pick',()=>run(async()=>{const next=await api.editorMetadataPick();if(!next)return;source=null;record={};ui.load({},{});const bytes=await api.editorMetadataRead(next.id);record=readCameraMetadata(bytes);source=next;ui.load(defaultMetadataDraft(record),record,next.name);ui.status('Original unchanged.');}));
 ui.onAction('import',()=>run(async()=>{const xml=await api.editorMetadataOpenSidecar(source.id);if(xml!==null){ui.patch(parseSidecar(xml));ui.status('Imported XMP metadata.');}}));
 ui.onAction('jpeg',()=>run(async()=>{const result=await api.editorMetadataSaveEmbedded({id:source.id,fields:ui.values()});if(result)ui.status('Saved '+result.filename+' · Original unchanged.');}));
 ui.onPrimary(()=>run(async()=>{if(!api?.editorMetadataSaveSidecar)throw Error('Use the desktop app to save metadata.');const result=await api.editorMetadataSaveSidecar({id:source.id,fields:ui.values()});if(result)ui.status('Saved '+result.filename+' · Original unchanged.');}));
 ui.load({},{});ui.setName('Choose an image');state();return {open(){state();ui.open();onVisibilityChange();},close:ui.close};
}
