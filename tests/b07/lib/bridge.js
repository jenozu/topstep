'use strict';
/* Producer bridge client: B06-A SyntheticProducer in a child process, reached only through stdio pipes. */
const {spawn}=require('node:child_process'),path=require('node:path'),readline=require('node:readline');
const BRIDGE=path.join(__dirname,'..','producer_bridge.py');
const PRODUCER_DIR=process.env.B07_PRODUCER_DIR||'C:\\Users\\andel\\Projects\\Trading\\coord-wt\\int-b06a\\preparation\\b06_a';
const PYTHON=process.env.B07_PYTHON||'python';
class Bridge{
  constructor(){
    this.child=spawn(PYTHON,['-I',BRIDGE,PRODUCER_DIR],{stdio:['pipe','pipe','pipe'],env:{PATH:process.env.PATH,SYSTEMROOT:process.env.SYSTEMROOT,PYTHONDONTWRITEBYTECODE:'1'}});
    this.waiting=new Map();this.next=1;this.stderr='';this.log=[];
    this.child.stderr.on('data',d=>{this.stderr+=d;});
    readline.createInterface({input:this.child.stdout}).on('line',l=>{
      let m;try{m=JSON.parse(l);}catch(e){return;}
      const w=this.waiting.get(m.id);if(w){this.waiting.delete(m.id);w(m);}
    });
    this.child.on('exit',()=>{for(const [,w] of this.waiting)w({ok:false,error:'BRIDGE_EXITED',type:'Exit'});this.waiting.clear();});
  }
  call(cmd,args){
    const id=this.next++;
    return new Promise(res=>{this.waiting.set(id,res);this.child.stdin.write(JSON.stringify({id,cmd,args})+'\n');}).then(m=>{
      this.log.push({cmd,ok:m.ok,error:m.error});return m;});
  }
  async ok(cmd,args){const m=await this.call(cmd,args);if(!m.ok)throw Error('BRIDGE_'+cmd+': '+m.error);return m;}
  close(){try{this.child.stdin.end();}catch(_){}}
}
module.exports={Bridge,PRODUCER_DIR,PYTHON};
