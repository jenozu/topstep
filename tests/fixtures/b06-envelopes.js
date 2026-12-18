/* B06 synthetic producer-envelope fixtures. Reusable by B07 safety tests.
 * Wraps the shared P04 `publication()` fixture in a signed envelope. The signing key is an
 * ephemeral in-process ECDSA P-256 key generated per call to `producer()`; nothing is persisted,
 * no transport is opened. All values are synthetic (namespace/data_source 'synthetic'). */
'use strict';
const {generateKeyPairSync,sign,verify,randomBytes}=require('node:crypto');
const {signedBytes}=require('../../p04/publication-envelope');
const {publication,clone}=require('./p04-fixtures');

const PRODUCER={issuer:'synthetic-assistant',key_id:'synthetic-key-1',instance_id:'instance:synthetic:1',audience:'extension:synthetic'};

function producer(identity=PRODUCER){
  const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'P-256'});
  const signEnv=env=>({...env,signature:sign('sha256',signedBytes(env),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64')});
  const verifier=(bytes,sig,keyId)=>keyId===identity.key_id&&verify('sha256',bytes,{key:publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(sig,'base64'));
  /* Current envelope around a P04 publication. `over` patches header fields before signing. */
  function current(pub,{nonce,event=1,over={}}={}){
    const p=clone(pub);
    // Contract v2: each publication carries its own publishedAt; rev0 is published when issued.
    if(p.meta.publishedAt===undefined)p.meta.publishedAt=Math.max(p.meta.issuedAt,p.meta.analysisAt);
    return signEnv({schema_version:2,purpose:'current_contextual_projection',...identity,publication_event_seq:event,request_nonce:nonce,
      context_current:true,reason:'current',readiness:p.meta.revision===0&&!p.payload.lines.some(l=>['support','resistance','liquidity'].includes(l.category))?'context_ready_analysis_pending':'full_analysis_ready',meta:p.meta,response:p.response,payload:p.payload,states:p.states,
      unavailable:p.unavailable,unsupported_zones:p.unsupported_zones,signature:undefined,...over});
  }
  function noncurrent({nonce,event,reason='invalidated',at,expiresAt}){
    return signEnv({schema_version:2,purpose:'current_contextual_projection',...identity,publication_event_seq:event,request_nonce:nonce,
      context_current:false,reason,response:{at,expiresAt},signature:undefined});
  }
  return {identity,current,noncurrent,verify:verifier,resign:signEnv};
}
const nonceFactory=()=>()=>randomBytes(24).toString('base64url');
module.exports={PRODUCER,producer,nonceFactory,publication};
