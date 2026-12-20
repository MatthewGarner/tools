// Shared by native exports and the portable writer. Keep the delimiter
// longer than any possible closing line in the authored source.
export function markdownBlock(info,source){
 let length=3;
 for(const match of source.matchAll(/^ {0,3}`+/gm))length=Math.max(length,match[0].trimStart().length+1);
 const delimiter='`'.repeat(length);
 return delimiter+info+'\n'+source+'\n'+delimiter;
}
