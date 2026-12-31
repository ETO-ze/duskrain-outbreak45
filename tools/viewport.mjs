export const viewportUnits={
  postcssPlugin:'toy:visual-viewport',
  Once(root){
    root.walkDecls(declaration=>{
      if(!declaration.value.includes('dvh'))return;
      declaration.value=declaration.value.replace(/(-?(?:\d+|\d*\.\d+))dvh\b/g,
        'calc($1 * var(--toy-vh,1dvh))');
    });
  }
};
