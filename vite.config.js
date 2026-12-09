import {defineConfig} from 'vite';
export default defineConfig({base:'./',worker:{format:'es'},build:{target:'chrome140',outDir:'dist'}});
