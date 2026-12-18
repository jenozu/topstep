'use strict';
/* B07 adapter network guard. Counts and refuses every socket, listener, HTTP, DNS and datagram attempt
 * made by this process. The only permitted channel is the stdio pipe pair of the producer bridge. */
const net=require('node:net'),http=require('node:http'),https=require('node:https'),dns=require('node:dns'),dgram=require('node:dgram'),tls=require('node:tls');
const counters={external:0,listeners:0,attempts:[]};
let installed=false;
function note(kind){counters.attempts.push(kind);if(counters.attempts.length>50)counters.attempts.shift();}
function install(){
  if(installed)return counters;installed=true;
  const deny=(kind,bucket)=>function(){counters[bucket]++;note(kind);throw Error('B07_NETWORK_GUARD:'+kind);};
  net.Socket.prototype.connect=deny('net.connect','external');
  net.connect=net.createConnection=deny('net.createConnection','external');
  net.Server.prototype.listen=deny('net.listen','listeners');
  tls.connect=deny('tls.connect','external');
  http.request=http.get=deny('http.request','external');
  https.request=https.get=deny('https.request','external');
  for(const k of ['lookup','resolve','resolve4','resolve6'])dns[k]=deny('dns.'+k,'external');
  dgram.createSocket=deny('dgram','external');
  globalThis.fetch=deny('fetch','external');
  return counters;
}
module.exports={install,counters};
