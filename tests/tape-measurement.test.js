const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
function app(html){
  const js=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(m=>m.includes('function camSolve'));
  assert.ok(js);
  new vm.Script(js);
  const section=(a,b)=>{const i=js.indexOf(a),j=js.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return js.slice(i,j)};
  const code=[
    "const D2R=Math.PI/180,R2D=180/Math.PI;",
    "const f1=x=>x.toFixed(1),f2=x=>x.toFixed(2),f4=x=>x.toFixed(4);",
    section('const REACH=', 'function inv'),section('function inv(', '\n}\n')+'\n}',
    js.split('\n').find(l=>l.startsWith('const lenSig=')),
    "const calibrated=()=>true;",
    section('const bSigma=', 'function finish()'),
    "({camSolve,solve})"
  ].join('\n');
  return vm.runInNewContext(code);
}
const rad=Math.PI/180;
// Independent forward model: solve for the ray angle from a camera mounted on a rotating 9 cm arm.
function aim(z,d,h,wrist=true){
  let a=-88,b=88;
  for(let i=0;i<75;i++){
    const e=(a+b)/2,p=e*rad;
    const x=wrist?0.09*(Math.cos(Math.PI/4+p)-Math.SQRT1_2):0;
    const y=wrist?0.09*(Math.sin(Math.PI/4+p)-Math.SQRT1_2):0;
    if(h+y+(d-x)*Math.tan(p)<z)a=e;else b=e;
  }
  return (a+b)/2;
}
const args=process.argv.slice(2);
const next=app(fs.readFileSync(args[0]??'index.html','utf8'));
const old=args[1]?app(fs.readFileSync(args[1],'utf8')):null;
function cam(impl,{H,d,h,guess=NaN,bias=0,wrist=true}){
  const dep=aim(0,d,h,wrist)+bias,top=aim(H,d,h,wrist)+bias;
  return impl.camSolve('dist',{d,h0:guess},{dep:{v:-dep,sd:0.04},top:{v:top,sd:0.05}});
}
const cases=[
  {name:'door, wrong height',H:2.04,d:2.5,h:1.23,guess:1.9},
  {name:'tall wall, wrong height',H:8,d:4,h:0.85,guess:1.7},
  {name:'level base',H:3,d:8,h:0,guess:1.5},
  {name:'raised base',H:2,d:7,h:-0.7,guess:1.5},
  {name:'negative top angle',H:0.8,d:6,h:1.6,guess:1.5},
  {name:'distant target',H:25,d:35,h:1.52,guess:1.5},
  {name:'no entered height',H:2.04,d:2.5,h:1.23}
];
for(const c of cases){
  const x=cam(next,c);
  assert.ok(x.ok,c.name+': '+x.msg);
  assert.ok(Math.abs(x.H-c.H)<1e-8,c.name+': '+x.H);
  assert.ok(x.err>=x.errA&&x.errA>0,c.name);
  const prior=old&&cam(old,c);
  console.log(c.name+' | truth '+c.H.toFixed(4)+' m | new '+x.H.toFixed(4)+' m'+(old?' | old '+(prior.ok?prior.H.toFixed(4)+' m':'rejected'):''));
}
const s={H:8,d:4,h:0.85};
assert.equal(cam(next,{...s,guess:0.8}).H,cam(next,{...s,guess:2.2}).H);
const biased={...s,bias:0.4},noWrist={...s,wrist:false};
assert.ok(Math.abs(cam(next,biased).H-s.H)<0.14);
assert.ok(Math.abs(cam(next,noWrist).H-s.H)<0.2);
const invalid=next.camSolve('dist',{d:4},{dep:{v:0,sd:0.05},top:{v:-20,sd:0.05}});
assert.equal(invalid.ok,false);
const manual=next.solve('dist',{d:10,ang:{dep:-45,top:Math.atan(1.5)/rad},sig:{}});
assert.equal(manual.ok,true);assert.ok(Math.abs(manual.H-5)<1e-8);
const base=next.solve('base',{h0:1.5,ang:{dep:45,top:45},sig:{}});
assert.equal(base.ok,true);assert.ok(Math.abs(base.H-3)<1e-8);
console.log('13 input, geometry, and compatibility checks passed. Synthetic only.');
