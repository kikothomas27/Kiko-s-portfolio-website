import {randomBytes,pbkdf2Sync} from 'node:crypto';
import {readFileSync} from 'node:fs';
// Pipe a password from a password manager; no password is written to the repository.
const password=readFileSync(0,'utf8').trim();
if(password.length<14)throw Error('Use at least 14 characters.');
const salt=randomBytes(16).toString('hex');
console.log(`100000:${salt}:${pbkdf2Sync(password,salt,100000,32,'sha256').toString('hex')}`);
