/* B06 contract v2, consumer side of pairing and request authentication. Synthetic/offline only:
 * no transport and no storage; the pairing secret and request key live in memory. */
'use strict';
const {createHash,createHmac,createPublicKey,verify}=require('node:crypto');
const {canonical}=require('../publication-envelope');
const need=(ok,code)=>{if(!ok)throw Error(code);};
function ascii(value){const text=canonical(value);need(/^[\x20-\x7e]*$/.test(text),'NON_ASCII_WIRE');return Buffer.from(text,'ascii');}
const mac=(key,value)=>createHmac('sha256',key).update(ascii(value)).digest('hex');
function createPairing({offer,secret,pinnedKeyId,clientNonce}){
  const der=Buffer.from(offer.public_key,'base64');
  // The pin is obtained independently; the offer never vouches for its own key.
  need(createHash('sha256').update(der).digest('hex')===pinnedKeyId&&offer.key_id===pinnedKeyId,'PAIRING_PIN');
  need(offer.purpose==='b06-fixture-pair-v1'&&Buffer.isBuffer(secret)&&secret.length===32&&/^[A-Za-z0-9_-]{22,128}$/.test(clientNonce),'PAIRING_UNVERIFIED');
  const transcript={...offer,client_nonce:clientNonce};
  const key=createPublicKey({key:der,format:'der',type:'spki'});
  const check=(bytes,sig)=>verify('sha256',bytes,{key,dsaEncoding:'ieee-p1363'},Buffer.from(sig,'base64'));
  return Object.freeze({
    proof:mac(secret,transcript),
    accept(signed){
      const {signature,...echo}=signed;
      need(ascii(echo).equals(ascii(transcript))&&typeof signature==='string'&&check(ascii(echo),signature),'PAIRING_AUTH');
      return Object.freeze({
        authKey:Buffer.from(mac(secret,{...transcript,purpose:'b06-fixture-request-key-v1'}),'hex'),
        expected:Object.freeze({issuer:'synthetic-assistant',key_id:pinnedKeyId,instance_id:offer.instance_id,audience:offer.audience}),
        verify:(bytes,sig,keyId)=>keyId===pinnedKeyId&&check(bytes,sig)
      });
    }
  });
}
/* Port request (from createManualSync) to authenticated wire bytes. */
function requestBody({request_nonce,audience,instance_id,identity,operation,target},authKey){
  const body={purpose:'b06-fixture-request-v1',instance_id,audience,nonce:request_nonce,identity,operation,target};
  return ascii({...body,auth:mac(authKey,body)});
}
module.exports={createPairing,requestBody};
