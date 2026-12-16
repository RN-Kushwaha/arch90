import {randomBytes,scryptSync} from 'node:crypto';
import {createInterface} from 'node:readline';
import {Writable} from 'node:stream';
if(!process.stdin.isTTY){console.error('Run this command in an interactive terminal.');process.exit(1)}
const output=new Writable({write(chunk,encoding,callback){callback()}});
const rl=createInterface({input:process.stdin,output,terminal:true});
process.stdout.write('Choose an Arch90 password (input hidden): ');
rl.question('',password=>{rl.close();process.stdout.write('\n');if(password.length<12){console.error('Use at least 12 characters.');process.exitCode=1;return}const salt=randomBytes(16).toString('hex');console.log('Add this line to .env.local and restart Arch90:');console.log('ARCH90_PASSWORD_HASH='+salt+':'+scryptSync(password,salt,64).toString('hex'));});
