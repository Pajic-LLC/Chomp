// Text editing keeps its own undo and clipboard behavior. Range controls and
// button focus must not swallow document-level keyboard shortcuts.
export function isTextEditingTarget(el){if(!el)return false;if(el.isContentEditable||el.closest?.('[contenteditable="true"],[role="textbox"]'))return true;const tag=el.tagName;if(tag==='TEXTAREA')return !el.readOnly&&!el.disabled;return tag==='INPUT'&&!el.readOnly&&!el.disabled&&['text','number','search','email','url','tel','password'].includes(el.type);}
export function historyShortcut(e){if(e.isComposing||e.altKey||!(e.ctrlKey||e.metaKey))return null;const key=String(e.key).toLowerCase(),code=e.code;return key==='z'||code==='KeyZ'?e.shiftKey?'redo':'undo':key==='y'||code==='KeyY'?'redo':null;}
export function shouldClearOutsideSelection({tool,mode,button=0,panning=false,busy=false,interactive=false}){return ['select','wand'].includes(tool)&&mode==='replace'&&button===0&&!panning&&!busy&&!interactive;}
