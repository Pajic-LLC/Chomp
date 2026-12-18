// Load the exact, unmodified decoder module as its own replaceable asset.
import codecURL from 'libheif-js/libheif-wasm/libheif-bundle.mjs?url&no-inline';
import {validImageSize,imageSizeError} from '../electron/image-limits.mjs';
self.onmessage=async({data:buffer})=>{
  let pictures=[];
  try{
    const {default:factory}=await import(/* @vite-ignore */ codecURL);
    const codec=await factory();
    pictures=new codec.HeifDecoder().decode(new Uint8Array(buffer)) || [];
    const picture=pictures.find(p=>p.is_primary()) || pictures[0];
    if(!picture)throw Error('No readable primary image was found in this HEIC/HEIF file.');
    const width=picture.get_width(),height=picture.get_height();
    if(!validImageSize(width,height))throw Error(imageSizeError(width,height));
    const rgba=new Uint8ClampedArray(width*height*4);
    await new Promise((ok,no)=>picture.display({width,height,data:rgba},result=>result?ok():no(Error('The HEIC/HEIF image could not be decoded.'))));
    self.postMessage({width,height,rgba:rgba.buffer},[rgba.buffer]);
  }catch(error){self.postMessage({error:error.message||'The HEIC/HEIF image could not be decoded.'});}
  finally { for(const picture of pictures)picture.free(); }
};
