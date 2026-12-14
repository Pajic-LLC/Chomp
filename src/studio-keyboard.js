// Text editing keeps its own undo and clipboard behavior. Range controls and
// button focus must not swallow document-level keyboard shortcuts.
export function isTextEditingTarget(el){if(!el)return false;if(el.isContentEditable||el.closest?.('[contenteditable="true"],[role="textbox"]'))return true;const tag=el.tagName;if(tag==='TEXTAREA')return !el.readOnly&&!el.disabled;return tag==='INPUT'&&!el.readOnly&&!el.disabled&&['text','number','search','email','url','tel','password'].includes(el.type);}
export function historyShortcut(e){if(e.isComposing||e.altKey||!(e.ctrlKey||e.metaKey))return null;const key=String(e.key).toLowerCase(),code=e.code;return key==='z'||code==='KeyZ'?e.shiftKey?'redo':'undo':key==='y'||code==='KeyY'?'redo':null;}
export function shouldClearOutsideSelection({tool,mode,button=0,panning=false,busy=false,interactive=false}){return ['select','wand'].includes(tool)&&mode==='replace'&&button===0&&!panning&&!busy&&!interactive;}

export function localEditingShortcut(e){if(e.isComposing)return true;if(!(e.ctrlKey||e.metaKey))return true;return ['a','c','x','v','z','y','b','i','u','arrowleft','arrowright','arrowup','arrowdown','backspace','delete','home','end'].includes(String(e.key).toLowerCase());}
export function controlOwnsKey(el,e){if(!el)return false;if(isTextEditingTarget(el))return localEditingShortcut(e);if(e.ctrlKey||e.metaKey||e.altKey)return false;const tag=el.tagName,key=e.key;if(tag==='SELECT')return key!=='Escape'&&key!=='Tab';if(tag==='INPUT'&&el.type==='range')return ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(key);if(tag==='BUTTON'||tag==='SUMMARY'||tag==='INPUT'&&['checkbox','radio','color','button'].includes(el.type))return [' ','Enter'].includes(key);return false;}
export function mouseReturnsCanvasFocus(el){return !!el?.matches?.('button:not([role=tab]):not([role=menuitem]):not([role=menuitemcheckbox]):not([role=menuitemradio]),input[type=range],input[type=checkbox],input[type=radio]')&&!el.closest?.('[role=menu],.studio-shape-picker,.studio-selection-picker,.studio-family-picker,.studio-document-tab,[data-panel-drag-surface]')&&!el.closest?.('[data-panel-toggle]');}

// These shortcuts are document properties, not brush opacity or zoom.
// Recognize the shifted key values and physical US/numpad equivalents.
export function layerAppearanceShortcut(e){if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return null;const key=String(e.key),code=e.code;if(!e.shiftKey&&/^[0-9]$/.test(key))return {kind:'opacity',value:key==='0'?1:Number(key)/10};if(e.shiftKey){if(key==='+'||key==='='||code==='Equal'||code==='NumpadAdd')return {kind:'blend',step:1};if(key==='-'||key==='_'||code==='Minus'||code==='NumpadSubtract')return {kind:'blend',step:-1};}return null;}
export function cycleLayerBlend(current,modes,step){if(!modes.length)return current;const i=modes.indexOf(current||'source-over'),start=i<0?0:i;return modes[(start+step+modes.length)%modes.length];}

// A tool inspector exists only when the tool has controls in the current state.
export function toolHasProperties(tool,{pathEditable=false}={}){if(tool==='nodes')return pathEditable;return !['hand','eyedropper','crop'].includes(tool);}
