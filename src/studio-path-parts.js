import {parseVectorPath,serializeVectorPath} from './vector-path.js';
export function pathSubpaths(d){const parts=[];for(const c of parseVectorPath(d)){if(c.type==='M')parts.push([c]);else parts.at(-1).push(c);}return parts;}
export function pathPartIndex(d,commandIndex){let index=-1;const cmds=parseVectorPath(d);for(let i=0;i<=commandIndex&&i<cmds.length;i++)if(cmds[i].type==='M')index++;return index;}
export function styledPathParts(l){if(l.type!=='path'||!l.pathStyles)return [l];return pathSubpaths(l.d).map((commands,i)=>{const {pathStyles,...base}=l;delete base.startCap;delete base.endCap;return {...base,...pathStyles[i],d:serializeVectorPath(commands)};});}
