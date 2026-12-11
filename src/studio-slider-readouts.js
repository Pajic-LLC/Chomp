// Add readouts only where the editor has not already supplied a numeric field
// or its own value output. Existing native/DOM handlers and history stay intact.
const units={
 's-pen-smoothing':'','s-opacity':'%','s-shape-inner':'%','s-gradient-tool-opacity':'%',
 's-eraser-opacity':'%','s-eraser-hardness':'%','s-clone-opacity':'%','s-clone-hardness':'%',
 's-layer-inner':'%','s-quality':'%','s-trace-threshold':'','s-trace-smoothing':'%',
 's-trace-corners':'%','s-trace-cleanup':'%','s-warp-amount':'%','s-track-offset':'%',
 's-track-spacing':' px'
};
const matteUnits={size:' px',radius:' px',smooth:' px',feather:' px',shift:'%',contrast:'%'};
export function sliderDisplayValue(value,unit=''){const n=Number(value);return Number.isFinite(n)?String(Number(n.toFixed(4)))+unit:'—';}
export function installSliderReadouts(root=document){
 const bindings=new Map();
 function attach(input,unit){if(!input||bindings.has(input))return;const label=input.closest('label');if(!label||label.querySelector('output')||label.querySelector('input[type=number]'))return;
 const caption=Array.from(label.childNodes).filter(node=>node.nodeType===3&&node.textContent.trim());
 const title=document.createElement('span');title.className='studio-range-caption';title.textContent=caption.map(n=>n.textContent.trim()).join(' ');if(!title.textContent)return;
 for(const node of caption)node.remove();label.prepend(title);
 const out=document.createElement('output');out.className='studio-range-value';out.setAttribute('aria-hidden','true');if(input.id)out.htmlFor=input.id;label.insertBefore(out,input);label.classList.add('studio-value-range');bindings.set(input,{out,unit});
 const sync=()=>update(input,bindings.get(input));input.addEventListener('input',sync);input.addEventListener('change',sync);sync();}
 function update(input,binding){if(!binding)return;const value=sliderDisplayValue(input.value,binding.unit);if(binding.out.textContent!==value)binding.out.textContent=value;if(input.getAttribute('aria-valuetext')!==value)input.setAttribute('aria-valuetext',value);}
 for(const [id,unit] of Object.entries(units))attach(root.getElementById(id),unit);
 for(const [key,unit] of Object.entries(matteUnits))for(const input of root.querySelectorAll('input[type=range][data-'+key+']'))attach(input,unit);
 // Values also change through keyboard shortcuts, tool presets, selection
 // changes, document loading and undo. Those assignments don't always emit
 // input; cheaply reconcile the small fixed set without touching the canvas.
 function sync(){if(root.visibilityState==='hidden')return;for(const [input,binding] of bindings)if(input.isConnected)update(input,binding);}
 root.addEventListener('input',()=>queueMicrotask(sync),true);
 root.addEventListener('change',()=>queueMicrotask(sync),true);
 root.addEventListener('visibilitychange',sync);
 const timer=setInterval(sync,120);
 return {sync,dispose(){clearInterval(timer);}};
}
