/** Editor-only keys intentionally never enter the strict API payload. */
export type HeroSlide = {photo:string;alt:string};
export type EditorHeroSlide = HeroSlide & {editorKey:number};
export function patchEditorHero(slides:EditorHeroSlide[],key:number,patch:Partial<HeroSlide>){
  return slides.map(slide=>slide.editorKey===key?{...slide,...patch}:slide);
}
export function serializeEditorHeroes(slides:EditorHeroSlide[]):HeroSlide[]{
  return slides.map(({photo,alt})=>({photo,alt}));
}
