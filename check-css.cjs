const fs = require('fs');
const css = fs.readFileSync('D:/A PROJECT/Bite Me Baby/src/index.css', 'utf8');
let depth = 0;
let inString = false;
let stringChar = '';
let inComment = false;
for (let i = 0; i < css.length; i++) {
  const c = css[i];
  const next = css[i+1];
  
  if (inComment) {
    if (c === '*' && next === '/') {
      inComment = false;
      i++;
      continue;
    }
    continue;
  }
  
  if (inString) {
    if (c === stringChar && css[i-1] !== '\\') {
      inString = false;
    }
    continue;
  }
  
  if (c === '/' && next === '*') {
    inComment = true;
    i++;
    continue;
  }
  
  if (c === '"' || c === "'") {
    inString = true;
    stringChar = c;
    continue;
  }
  
  if (c === '{') depth++;
  if (c === '}') {
    depth--;
    if (depth < 0) {
      console.log('ERROR: Unmatched closing brace at position', i);
      console.log('Context:', css.substring(Math.max(0,i-50), i+50));
      process.exit(1);
    }
  }
}
console.log('Final depth:', depth);
if (depth !== 0) {
  console.log('ERROR: Unmatched opening braces:', depth);
}