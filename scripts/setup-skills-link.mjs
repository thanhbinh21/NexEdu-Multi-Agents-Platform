import fs from 'node:fs';
import path from 'node:path';

const targetDir = 'C:\\Users\\iambi\\.agents\\skills';
const linkDir = 'C:\\Users\\iambi\\.claude\\skills';

try {
  if (!fs.existsSync(linkDir)) {
    fs.symlinkSync(targetDir, linkDir, 'junction');
    console.log('SUCCESS_JUNCTION_CREATED');
  } else {
    const stat = fs.lstatSync(linkDir);
    console.log('EXISTS:', stat.isSymbolicLink() ? 'SYMLINK/JUNCTION' : 'DIRECTORY');
  }
} catch (err) {
  console.error('ERROR:', err.message);
}
